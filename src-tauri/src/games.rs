//! Installed games and their lighting functions (see the `game-library` crate).

use std::path::PathBuf;
use std::sync::Mutex;

use game_library::{InstalledGame, ScanReport};
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, Runtime};

use crate::profiles;
use crate::settings::SettingsStore;

/// Emitted when a scan starts (`true`) and ends (`false`).
pub const GAMES_CHANNEL: &str = "rgb://games";

#[derive(Default)]
pub struct GamesState {
    report: Mutex<Option<ScanReport>>,
    /// Scans run one at a time; a later one sees newly added folders.
    scanning: tokio::sync::Mutex<()>,
}

#[derive(Clone, Debug, Serialize)]
pub struct GamesView {
    /// False until the first scan finished.
    pub scanned: bool,
    pub games: Vec<InstalledGame>,
    pub folders: Vec<String>,
    /// Configured folders that couldn't be read.
    pub unreadable: Vec<String>,
    pub duration_ms: u64,
}

impl GamesState {
    pub fn view(&self, folders: Vec<PathBuf>) -> GamesView {
        let report = self.report.lock().expect("games state").clone();
        let scanned = report.is_some();
        let report = report.unwrap_or_default();
        GamesView {
            scanned,
            games: report.games,
            folders: folders.iter().map(|f| f.display().to_string()).collect(),
            unreadable: report.unreadable,
            duration_ms: report.duration_ms,
        }
    }
}

/// Validate a folder typed or picked by the user.
pub fn check_folder(path: &str) -> Result<PathBuf, String> {
    let trimmed = path.trim().trim_matches('"').trim();
    let folder = PathBuf::from(trimmed);
    if trimmed.is_empty() || !folder.is_absolute() || !folder.is_dir() {
        return Err(format!("'{trimmed}' is not an existing folder"));
    }
    // `components` drops a trailing separator, so duplicates are recognised.
    Ok(folder.components().collect())
}

pub async fn rescan<R: Runtime>(app: &AppHandle<R>) -> Result<GamesView, String> {
    let state = app.state::<GamesState>();
    let _one_at_a_time = state.scanning.lock().await;
    let _ = app.emit(GAMES_CHANNEL, true);
    let folders = app.state::<SettingsStore>().get().game_folders;
    let input = folders.clone();
    let result = tokio::task::spawn_blocking(move || game_library::scan(&input)).await;
    let view = match result {
        Ok(report) => {
            log::info!(
                "found {} games ({} with lighting) in {} ms",
                report.games.len(),
                report
                    .games
                    .iter()
                    .filter(|g| g.lighting.is_some() || !g.sdk.is_empty())
                    .count(),
                report.duration_ms
            );
            *state.report.lock().expect("games state") = Some(report);
            Ok(state.view(folders))
        }
        Err(e) => Err(format!("game scan failed: {e}")),
    };
    let _ = app.emit(GAMES_CHANNEL, false);
    view
}

/// First scan shortly after start, once the hardware scan is under way.
pub fn spawn_initial_scan<R: Runtime>(app: AppHandle<R>) {
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_secs(5)).await;
        if let Err(e) = rescan(&app).await {
            log::warn!("{e}");
        }
    });
}

/// Whether Logitech G HUB is running: games light Logitech devices through it.
pub fn ghub_running(processes: &std::collections::HashSet<String>) -> bool {
    ["lghub.exe", "lghub_agent.exe", "lcore.exe"]
        .iter()
        .any(|p| processes.contains(*p))
}

/// Which installed games run right now, and whether G HUB does.
#[derive(Clone, Debug, Serialize)]
pub struct Playing {
    pub games: Vec<String>,
    pub ghub: bool,
}

pub fn playing<R: Runtime>(app: &AppHandle<R>) -> Playing {
    let processes = profiles::running_processes();
    let report = app
        .state::<GamesState>()
        .report
        .lock()
        .expect("games state")
        .clone();
    let games = report
        .unwrap_or_default()
        .games
        .into_iter()
        .filter(|g| {
            // Known binaries when there are any; else the most likely one.
            let known = g.lighting.map(|l| l.exes).unwrap_or_default();
            if known.is_empty() {
                g.executables
                    .first()
                    .is_some_and(|e| processes.contains(&e.to_lowercase()))
            } else {
                known.iter().any(|e| processes.contains(*e))
            }
        })
        .map(|g| g.id)
        .collect();
    Playing {
        games,
        ghub: ghub_running(&processes),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn folder_validation() {
        let dir = std::env::temp_dir();
        let plain: PathBuf = dir.components().collect();
        let quoted = format!(" \"{}{}\" ", plain.display(), std::path::MAIN_SEPARATOR);
        assert_eq!(check_folder(&quoted).unwrap(), plain);
        assert!(check_folder("").is_err());
        assert!(check_folder("relative/path").is_err());
        assert!(check_folder(&plain.join("does-not-exist-42").display().to_string()).is_err());
    }
}
