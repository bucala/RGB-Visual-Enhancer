//! Lighting profiles and automatic switching when a game starts or exits.
//!
//! Running processes are read through the OS API (Toolhelp32 on Windows,
//! `/proc` on Linux) — no helper programs or console windows are spawned.

use std::collections::HashSet;
use std::sync::Mutex;
use std::time::Duration;

use rgb_core::{DeviceManager, DeviceSnapshot, EffectId, ManagerEvent};
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, Runtime};
use tokio::sync::broadcast::error::RecvError;

use crate::settings::{Profile, SettingsStore};

pub const PROFILE_CHANNEL: &str = "rgb://profile";
const POLL: Duration = Duration::from_secs(3);

/// Which profile is currently applied and why.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize)]
pub struct ActiveProfile {
    pub id: Option<String>,
    /// The game executable that triggered it, for automatic switches.
    pub game: Option<String>,
}

#[derive(Default)]
pub struct ProfileState {
    pub active: Mutex<ActiveProfile>,
}

/// Apply a profile to every connected device, or only to device `only`.
pub async fn apply(
    manager: &DeviceManager,
    profile: &Profile,
    only: Option<&str>,
) -> Vec<(String, String)> {
    let mut devices = manager.devices().await;
    devices.retain(|d| only.map_or(true, |id| d.info.id == id));
    let mut failures = Vec::new();
    if let Some(color) = profile.color {
        let ids: Vec<String> = devices.iter().map(|d| d.info.id.clone()).collect();
        failures.extend(manager.set_color_many(&ids, color).await);
    }
    if !profile.keys.is_empty() {
        let keys: Vec<_> = profile.keys.iter().map(|(k, c)| (k.clone(), *c)).collect();
        for d in devices.iter().filter(|d| d.info.layout.is_some()) {
            if let Err(e) = manager.set_key_colors(&d.info.id, keys.clone()).await {
                failures.push((d.info.id.clone(), e));
            }
        }
    }
    failures
}

/// Record which profile is active and tell the UI.
pub fn set_active<R: Runtime>(app: &AppHandle<R>, active: ActiveProfile) {
    if let Some(state) = app.try_state::<ProfileState>() {
        *state.active.lock().expect("profile state") = active.clone();
    }
    let _ = app.emit(PROFILE_CHANNEL, active);
}

pub fn active<R: Runtime>(app: &AppHandle<R>) -> ActiveProfile {
    app.try_state::<ProfileState>()
        .map(|s| s.active.lock().expect("profile state").clone())
        .unwrap_or_default()
}

pub async fn apply_and_announce<R: Runtime>(
    app: &AppHandle<R>,
    manager: &DeviceManager,
    profile: &Profile,
    game: Option<String>,
) {
    // Announced first: a device connected meanwhile then gets it as well.
    set_active(
        app,
        ActiveProfile {
            id: Some(profile.id.clone()),
            game,
        },
    );
    for (id, e) in apply(manager, profile, None).await {
        log::warn!("profile '{}' on {id}: {e}", profile.name);
    }
}

/// Put devices back to the lighting they had in `before` (as far as this app
/// set it; anything it never touched is left alone).
async fn restore(manager: &DeviceManager, before: &[DeviceSnapshot]) {
    for d in before {
        let id = d.info.id.as_str();
        let mut results = Vec::new();
        if let Some(c) = d.color {
            results.push(manager.set_color(id, c).await);
        }
        if let Some(e) = d.effect {
            if d.color.is_none() || e != EffectId::Static as u8 {
                results.push(manager.set_effect(id, e, d.speed).await);
            }
        }
        for (zone, c) in &d.zone_colors {
            results.push(manager.set_zone_color(id, *zone, *c).await);
        }
        if !d.keys.is_empty() {
            let keys = d.keys.iter().map(|(k, c)| (k.clone(), *c)).collect();
            results.push(manager.set_key_colors(id, keys).await);
        }
        for e in results.into_iter().filter_map(Result::err) {
            log::warn!("restoring {id}: {e}");
        }
    }
}

/// Whether an error means the device went away (unplugged, PC slept) and a
/// rescan can bring it back, as opposed to a request it doesn't support.
fn is_connection_loss(message: &str) -> bool {
    ["HID write", "HID read", "did not respond", "no HID++ reply"]
        .iter()
        .any(|m| message.contains(m))
}

/// Give newly connected devices the active profile, and look for devices
/// again after one stopped responding.
pub fn spawn_device_follower<R: Runtime>(app: AppHandle<R>, manager: DeviceManager) {
    const RESCAN_DELAY: Duration = Duration::from_secs(3);
    const RESCAN_PAUSE: Duration = Duration::from_secs(60);
    let mut events = manager.subscribe();
    tauri::async_runtime::spawn(async move {
        let mut last_rescan: Option<std::time::Instant> = None;
        loop {
            match events.recv().await {
                Ok(ManagerEvent::DeviceAdded { device }) => {
                    let Some(id) = active(&app).id else { continue };
                    let Some(store) = app.try_state::<SettingsStore>() else {
                        continue;
                    };
                    let settings = store.get();
                    if let Some(p) = settings.profiles.iter().find(|p| p.id == id) {
                        for (id, e) in apply(&manager, p, Some(&device.info.id)).await {
                            log::warn!("profile '{}' on {id}: {e}", p.name);
                        }
                    }
                }
                Ok(ManagerEvent::DeviceError { id, message })
                    if is_connection_loss(&message)
                        && last_rescan.map_or(true, |t| t.elapsed() > RESCAN_PAUSE) =>
                {
                    log::info!("{id} stopped responding, looking for it again");
                    last_rescan = Some(std::time::Instant::now());
                    let manager = manager.clone();
                    tauri::async_runtime::spawn(async move {
                        tokio::time::sleep(RESCAN_DELAY).await;
                        let _ = manager.scan().await;
                    });
                }
                Ok(_) | Err(RecvError::Lagged(_)) => {}
                Err(RecvError::Closed) => break,
            }
        }
    });
}

/// Lower-case executable names of running processes.
pub fn running_processes() -> HashSet<String> {
    platform::processes()
        .into_iter()
        .map(|p| p.to_lowercase())
        .collect()
}

/// The profile that should be active: the first one whose game is running,
/// else the default profile.
pub fn desired<'a>(
    profiles: &'a [Profile],
    default: Option<&str>,
    running: &HashSet<String>,
) -> Option<(&'a Profile, Option<String>)> {
    for p in profiles {
        if let Some(game) = p.games.iter().find(|g| running.contains(&g.to_lowercase())) {
            return Some((p, Some(game.clone())));
        }
    }
    default
        .and_then(|id| profiles.iter().find(|p| p.id == id))
        .map(|p| (p, None))
}

/// Background task: apply the default profile at startup and follow games.
pub fn spawn_watcher<R: Runtime>(app: AppHandle<R>, manager: DeviceManager) {
    tauri::async_runtime::spawn(async move {
        // Give fast USB devices a head start; slower ones get the active
        // profile from `spawn_device_follower` when they appear.
        tokio::time::sleep(Duration::from_secs(2)).await;
        let mut last: Option<(String, Option<String>)> = None;
        // Lighting before the first game profile took over.
        let mut before_game: Option<(ActiveProfile, Vec<DeviceSnapshot>)> = None;
        loop {
            if let Some(store) = app.try_state::<SettingsStore>() {
                let settings = store.get();
                let running = if settings.auto_switch {
                    tokio::task::spawn_blocking(running_processes)
                        .await
                        .unwrap_or_default()
                } else {
                    HashSet::new()
                };
                let want = desired(
                    &settings.profiles,
                    settings.default_profile.as_deref(),
                    &running,
                );
                let key = want.as_ref().map(|(p, g)| (p.id.clone(), g.clone()));
                // Only act on changes, so manual choices aren't overridden
                // every few seconds.
                if key != last {
                    let playing = |k: &Option<(String, Option<String>)>| {
                        k.as_ref().is_some_and(|(_, game)| game.is_some())
                    };
                    if playing(&key) && !playing(&last) {
                        before_game = Some((active(&app), manager.devices().await));
                    }
                    if let Some((profile, game)) = want {
                        log::info!(
                            "applying profile '{}'{}",
                            profile.name,
                            game.as_deref()
                                .map(|g| format!(" for {g}"))
                                .unwrap_or_default()
                        );
                        apply_and_announce(&app, &manager, profile, game).await;
                    } else if let Some((active, devices)) =
                        before_game.take().filter(|_| playing(&last))
                    {
                        log::info!("game ended, restoring the previous lighting");
                        set_active(&app, active);
                        restore(&manager, &devices).await;
                    }
                    last = key;
                }
            }
            tokio::time::sleep(POLL).await;
        }
    });
}

#[cfg(windows)]
mod platform {
    use windows_sys::Win32::Foundation::{CloseHandle, INVALID_HANDLE_VALUE};
    use windows_sys::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
        TH32CS_SNAPPROCESS,
    };

    pub fn processes() -> Vec<String> {
        let mut out = Vec::new();
        // SAFETY: standard Toolhelp32 enumeration; the entry struct is sized
        // before use and the snapshot handle is always closed.
        unsafe {
            let snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
            if snap == INVALID_HANDLE_VALUE {
                return out;
            }
            let mut entry: PROCESSENTRY32W = std::mem::zeroed();
            entry.dwSize = std::mem::size_of::<PROCESSENTRY32W>() as u32;
            let mut ok = Process32FirstW(snap, &mut entry) != 0;
            while ok {
                let len = entry
                    .szExeFile
                    .iter()
                    .position(|&c| c == 0)
                    .unwrap_or(entry.szExeFile.len());
                out.push(String::from_utf16_lossy(&entry.szExeFile[..len]));
                ok = Process32NextW(snap, &mut entry) != 0;
            }
            CloseHandle(snap);
        }
        out
    }
}

#[cfg(not(windows))]
mod platform {
    pub fn processes() -> Vec<String> {
        let Ok(dir) = std::fs::read_dir("/proc") else {
            return Vec::new();
        };
        dir.flatten()
            .filter(|e| {
                e.file_name()
                    .to_string_lossy()
                    .bytes()
                    .all(|b| b.is_ascii_digit())
            })
            .filter_map(|e| {
                std::fs::read_link(e.path().join("exe"))
                    .ok()
                    .and_then(|p| p.file_name().map(|n| n.to_string_lossy().into_owned()))
                    .or_else(|| {
                        std::fs::read_to_string(e.path().join("comm"))
                            .ok()
                            .map(|s| s.trim().to_string())
                    })
            })
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::BTreeMap;

    fn profile(id: &str, games: &[&str]) -> Profile {
        Profile {
            id: id.into(),
            name: id.into(),
            games: games.iter().map(|g| g.to_string()).collect(),
            color: None,
            keys: BTreeMap::new(),
        }
    }

    #[test]
    fn picks_running_game_then_default() {
        let profiles = vec![profile("fps", &["CS2.exe"]), profile("work", &[])];
        let running: HashSet<String> = ["explorer.exe", "cs2.exe"]
            .iter()
            .map(|s| s.to_string())
            .collect();
        let (p, game) = desired(&profiles, Some("work"), &running).unwrap();
        assert_eq!((p.id.as_str(), game.as_deref()), ("fps", Some("CS2.exe")));

        let idle: HashSet<String> = ["explorer.exe".to_string()].into();
        let (p, game) = desired(&profiles, Some("work"), &idle).unwrap();
        assert_eq!((p.id.as_str(), game), ("work", None));
        assert!(desired(&profiles, None, &idle).is_none());
        assert!(desired(&profiles, Some("missing"), &idle).is_none());
    }

    #[test]
    fn restores_lighting_after_a_game() {
        use rgb_core::{drivers::virtual_device::VirtualDetector, ManagerConfig, Rgb};
        use std::sync::{atomic::AtomicBool, Arc};
        let detector = VirtualDetector::new(Arc::new(AtomicBool::new(true)));
        let manager = DeviceManager::new(vec![Arc::new(detector)], ManagerConfig::default());
        let (red, blue) = (Rgb::new(255, 0, 0), Rgb::new(0, 0, 255));
        let (kb, mouse) = ("virtual:g-keyboard", "virtual:g-mouse");
        tauri::async_runtime::block_on(async {
            manager.scan().await.unwrap();
            manager.set_color(kb, blue).await.unwrap();
            manager
                .set_effect(kb, EffectId::Breathing as u8, 70)
                .await
                .unwrap();
            manager
                .set_key_colors(kb, vec![("k:04".into(), red)])
                .await
                .unwrap();
            manager.set_zone_color(mouse, 1, blue).await.unwrap();
            let before = manager.devices().await;

            let mut game = profile("fps", &["cs2.exe"]);
            game.color = Some(red);
            assert!(apply(&manager, &game, None).await.is_empty());
            assert_eq!(manager.device(kb).await.unwrap().color, Some(red));

            restore(&manager, &before).await;
            let after = manager.device(kb).await.unwrap();
            assert_eq!(after.color, Some(blue));
            assert_eq!(after.effect, Some(EffectId::Breathing as u8));
            assert_eq!(after.speed, 70);
            assert_eq!(after.keys.get("k:04"), Some(&red));
            assert_eq!(
                manager.device(mouse).await.unwrap().zone_colors.get(&1),
                Some(&blue)
            );

            // A device connected later gets the profile without touching others.
            assert!(apply(&manager, &game, Some(mouse)).await.is_empty());
            assert_eq!(manager.device(mouse).await.unwrap().color, Some(red));
            assert_eq!(manager.device(kb).await.unwrap().color, Some(blue));
        });
    }

    #[test]
    fn tells_lost_devices_from_unsupported_requests() {
        assert!(is_connection_loss(
            "HID write to x failed: device not connected"
        ));
        assert!(is_connection_loss("device did not respond within 5s"));
        assert!(!is_connection_loss(
            "Rainbow Wave is not supported by HID++ lighting"
        ));
    }

    #[test]
    fn lists_this_process() {
        let procs = running_processes();
        assert!(!procs.is_empty(), "process list should not be empty");
    }
}
