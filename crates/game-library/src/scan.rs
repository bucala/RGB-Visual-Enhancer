//! Finding installed games: launcher manifests, the registry, and folders
//! chosen by the user. Read-only; blocking (run it off the UI thread).

use std::collections::{HashMap, HashSet, VecDeque};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::Instant;

use serde::Serialize;

use crate::catalog::{self, GameLighting, Tech};
use crate::vdf;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Source {
    Steam,
    Epic,
    Gog,
    Ubisoft,
    Ea,
    Xbox,
    /// Another installer's entry in the Windows list of installed apps.
    Installed,
    /// A folder added by the user.
    Folder,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct InstalledGame {
    /// Stable across scans: derived from the install path.
    pub id: String,
    pub title: String,
    pub source: Source,
    pub path: String,
    /// Executable file names, most likely game binary first.
    pub executables: Vec<String>,
    /// Lighting SDK libraries found next to the game.
    pub sdk: Vec<Tech>,
    /// Catalogue entry, when the game's integration is known.
    pub lighting: Option<&'static GameLighting>,
}

#[derive(Clone, Debug, Default, Serialize)]
pub struct ScanReport {
    pub games: Vec<InstalledGame>,
    pub duration_ms: u64,
    /// User folders that don't exist or can't be read.
    pub unreadable: Vec<String>,
}

/// Directories visited while looking for one game's executables.
const GAME_DIR_BUDGET: usize = 300;
const GAME_DEPTH: usize = 5;
/// Directories visited while looking for games in one user folder.
const FOLDER_DIR_BUDGET: usize = 4_000;
const FOLDER_DEPTH: usize = 3;
const MAX_EXECUTABLES: usize = 6;

/// Directories that never contain the game's own binary.
const SKIP_DIRS: &[&str] = &[
    "_commonredist",
    "commonredist",
    "_redist",
    "redist",
    "redistributables",
    "directx",
    "__installer",
    "_installer",
    "easyanticheat",
    "battleye",
    "crashreporter",
    "$recycle.bin",
    "system volume information",
    "windows",
    "programdata",
    "appdata",
    "node_modules",
    "winsxs",
];

/// Executables that ship with games but aren't the game.
const HELPER_PREFIXES: &[&str] = &[
    "unins",
    "setup",
    "install",
    "vcredist",
    "vc_redist",
    "dxsetup",
    "dxwebsetup",
    "dotnet",
    "crash",
    "unitycrash",
    "ue4prereq",
    "ueprereq",
    "easyanticheat",
    "beservice",
    "battleye",
    "cefprocess",
    "cefsub",
    "touchup",
    "cleanup",
    "oalinst",
    "quicksfv",
    "7z",
    "redist",
    "activation",
    "eaanticheat",
    "epicwebhelper",
    "bug_report",
    "bugreport",
    "benchmark",
    "physx",
    "steamworks",
    "berserver",
    "start_protected",
];

fn is_helper(file: &str) -> bool {
    let f = file.to_ascii_lowercase();
    HELPER_PREFIXES.iter().any(|p| f.starts_with(p)) || f.contains("crashhandler")
}

fn is_exe(file: &str) -> bool {
    Path::new(file)
        .extension()
        .is_some_and(|e| e.eq_ignore_ascii_case("exe"))
}

fn name_of(p: &Path) -> String {
    p.file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default()
}

fn skip_dir(name: &str) -> bool {
    name.starts_with('.') || SKIP_DIRS.contains(&name.to_ascii_lowercase().as_str())
}

/// Real subdirectories (links aren't followed, so there are no cycles).
fn subdirs(dir: &Path) -> Vec<PathBuf> {
    let mut out: Vec<PathBuf> = fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|e| e.file_type().is_ok_and(|t| t.is_dir()))
        .map(|e| e.path())
        .filter(|p| !skip_dir(&name_of(p)))
        .collect();
    out.sort();
    out
}

#[derive(Default)]
struct Contents {
    executables: Vec<String>,
    sdk: Vec<Tech>,
}

/// Breadth-first look through a game's folder for binaries and SDK libraries.
fn inspect(dir: &Path, title: &str) -> Contents {
    let mut found: HashMap<String, (String, u64)> = HashMap::new();
    let mut sdk: Vec<Tech> = Vec::new();
    let mut queue = VecDeque::from([(dir.to_path_buf(), 0usize)]);
    let mut budget = GAME_DIR_BUDGET;
    while let Some((d, depth)) = queue.pop_front() {
        if budget == 0 {
            break;
        }
        budget -= 1;
        for e in fs::read_dir(&d).into_iter().flatten().flatten() {
            let Ok(kind) = e.file_type() else { continue };
            let name = e.file_name().to_string_lossy().into_owned();
            if kind.is_dir() {
                if depth < GAME_DEPTH && !skip_dir(&name) {
                    queue.push_back((e.path(), depth + 1));
                }
            } else if is_exe(&name) && !is_helper(&name) {
                let size = e.metadata().map(|m| m.len()).unwrap_or(0);
                let slot = found.entry(name.to_ascii_lowercase()).or_insert((name, 0));
                slot.1 = slot.1.max(size);
            } else if let Some(t) = catalog::sdk_library(&name) {
                if !sdk.contains(&t) {
                    sdk.push(t);
                }
            }
        }
    }
    sdk.sort();

    let words: Vec<String> = catalog::normalise(title)
        .split(' ')
        .filter(|w| w.len() > 2)
        .map(str::to_owned)
        .collect();
    let mut exes: Vec<(String, u64)> = found.into_values().collect();
    // Known binaries, then names resembling the title, then the largest.
    exes.sort_by_cached_key(|(name, size)| {
        let lower = name.to_lowercase();
        let known = catalog::CATALOG
            .iter()
            .any(|g| g.exes.contains(&lower.as_str()));
        let resembles = words.iter().any(|w| lower.contains(w.as_str()));
        let launcher = lower.contains("launcher");
        (!known, launcher, !resembles, u64::MAX - size, lower)
    });
    Contents {
        executables: exes
            .into_iter()
            .take(MAX_EXECUTABLES)
            .map(|(n, _)| n)
            .collect(),
        sdk,
    }
}

/// Identity of an install path, so one game found twice is listed once.
fn path_key(p: &Path) -> String {
    let s = p.to_string_lossy().replace('/', "\\");
    let s = s.trim_end_matches('\\');
    if cfg!(windows) {
        s.to_lowercase()
    } else {
        s.to_string()
    }
}

struct Found {
    title: String,
    source: Source,
    path: PathBuf,
}

fn found(title: impl Into<String>, source: Source, path: impl Into<PathBuf>) -> Found {
    Found {
        title: title.into().trim().to_string(),
        source,
        path: path.into(),
    }
}

// --- Steam -------------------------------------------------------------------

fn steam_tool(title: &str) -> bool {
    let t = title.to_lowercase();
    t.starts_with("steamworks common")
        || t.starts_with("proton")
        || t.starts_with("steam linux runtime")
        || t == "steamvr"
}

/// Games of one Steam library (the folder that contains `steamapps`).
fn steam_library(library: &Path) -> Vec<Found> {
    let apps = library.join("steamapps");
    let mut out = Vec::new();
    for e in fs::read_dir(&apps).into_iter().flatten().flatten() {
        let name = e.file_name().to_string_lossy().to_lowercase();
        if !(name.starts_with("appmanifest_") && name.ends_with(".acf")) {
            continue;
        }
        let Ok(bytes) = fs::read(e.path()) else {
            continue;
        };
        let doc = vdf::parse(&String::from_utf8_lossy(&bytes));
        let Some(app) = doc.get("AppState") else {
            continue;
        };
        let text = |k: &str| app.get(k).and_then(|v| v.text()).unwrap_or_default();
        let (title, dir) = (text("name"), text("installdir"));
        // `installdir` is a plain folder name; anything else is not trusted.
        if dir.is_empty() || dir.contains(['/', '\\']) || dir == ".." || steam_tool(title) {
            continue;
        }
        let path = apps.join("common").join(dir);
        if path.is_dir() {
            out.push(found(
                if title.is_empty() { dir } else { title },
                Source::Steam,
                path,
            ));
        }
    }
    out
}

/// All libraries registered with a Steam installation, itself included.
fn steam_libraries(root: &Path) -> Vec<PathBuf> {
    let mut libs = vec![root.to_path_buf()];
    for file in ["steamapps/libraryfolders.vdf", "config/libraryfolders.vdf"] {
        let Ok(bytes) = fs::read(root.join(file)) else {
            continue;
        };
        let doc = vdf::parse(&String::from_utf8_lossy(&bytes));
        let Some(folders) = doc.get("libraryfolders") else {
            continue;
        };
        for (key, value) in folders.entries() {
            // New format: "0" { "path" "…" }; old format: "1" "…".
            let path = value
                .get("path")
                .and_then(|p| p.text())
                .or_else(|| key.parse::<u32>().ok().and_then(|_| value.text()));
            if let Some(p) = path {
                libs.push(PathBuf::from(p));
            }
        }
    }
    let mut seen = HashSet::new();
    libs.retain(|l| seen.insert(path_key(l)));
    libs
}

// --- Epic --------------------------------------------------------------------

/// `*.item` files in Epic's `Data/Manifests` folder are JSON.
#[cfg_attr(not(windows), allow(dead_code))]
fn epic_games(manifests: &Path) -> Vec<Found> {
    let mut out = Vec::new();
    for e in fs::read_dir(manifests).into_iter().flatten().flatten() {
        if e.path().extension().map_or(true, |x| x != "item") {
            continue;
        }
        let Some(json) = fs::read(e.path())
            .ok()
            .and_then(|b| serde_json::from_slice::<serde_json::Value>(&b).ok())
        else {
            continue;
        };
        let text = |k: &str| json[k].as_str().unwrap_or_default();
        let (title, path) = (text("DisplayName"), text("InstallLocation"));
        // Add-ons and engine plug-ins aren't applications.
        if title.is_empty() || path.is_empty() || json["bIsApplication"] == false {
            continue;
        }
        if title.starts_with("Unreal Engine") || !Path::new(path).is_dir() {
            continue;
        }
        out.push(found(title, Source::Epic, path));
    }
    out
}

// --- Folders -----------------------------------------------------------------

/// Whether `dir` itself is an installed game rather than a folder of games.
fn is_game_root(dir: &Path) -> bool {
    const BINARY_DIRS: &[&str] = &[
        "bin",
        "bin64",
        "binaries",
        "binaries_x64",
        "win64",
        "win32",
        "x64",
        "x64_f",
        "game",
        "content",
        "system",
        "retail",
        "build",
    ];
    let has_exe = |d: &Path| {
        fs::read_dir(d).into_iter().flatten().flatten().any(|e| {
            let n = e.file_name().to_string_lossy().into_owned();
            is_exe(&n) && !is_helper(&n) && e.file_type().is_ok_and(|t| t.is_file())
        })
    };
    has_exe(dir)
        || subdirs(dir).iter().any(|s| {
            // Unreal Engine: <Project>/Binaries/Win64/<Project>-Shipping.exe
            has_exe(&s.join("Binaries").join("Win64"))
                || has_exe(&s.join("Binaries").join("Win32"))
                || (BINARY_DIRS.contains(&name_of(s).to_ascii_lowercase().as_str())
                    && (has_exe(s) || subdirs(s).iter().any(|x| has_exe(x))))
        })
}

fn folder_games(root: &Path, source: Source) -> Vec<Found> {
    let mut out = Vec::new();
    let mut budget = FOLDER_DIR_BUDGET;
    let mut queue = VecDeque::from([(root.to_path_buf(), 0usize)]);
    while let Some((dir, depth)) = queue.pop_front() {
        if budget == 0 {
            log::warn!("{}: too many folders, stopped early", root.display());
            break;
        }
        budget -= 1;
        if dir.join("steamapps").is_dir() {
            out.extend(steam_library(&dir));
        } else if is_game_root(&dir) {
            out.push(found(name_of(&dir), source, dir));
        } else if depth < FOLDER_DEPTH {
            queue.extend(subdirs(&dir).into_iter().map(|d| (d, depth + 1)));
        }
    }
    out
}

// --- Platform ------------------------------------------------------------------

#[cfg(windows)]
mod platform {
    use super::*;
    use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};
    use winreg::{RegKey, HKEY};

    fn value(root: HKEY, key: &str, name: &str) -> Option<String> {
        RegKey::predef(root)
            .open_subkey(key)
            .ok()?
            .get_value::<String, _>(name)
            .ok()
            .filter(|s| !s.trim().is_empty())
    }

    /// (sub-key name, key) for every sub-key.
    fn subkeys(root: HKEY, key: &str) -> Vec<(String, RegKey)> {
        let Ok(k) = RegKey::predef(root).open_subkey(key) else {
            return Vec::new();
        };
        k.enum_keys()
            .flatten()
            .filter_map(|n| k.open_subkey(&n).ok().map(|s| (n, s)))
            .collect()
    }

    fn text(k: &RegKey, names: &[&str]) -> Option<String> {
        names
            .iter()
            .find_map(|n| k.get_value::<String, _>(*n).ok())
            .map(|s| s.trim().trim_matches('"').to_string())
            .filter(|s| !s.is_empty())
    }

    /// Publishers whose entries in "installed apps" are games.
    const PUBLISHERS: &[(&str, Source)] = &[
        ("electronic arts", Source::Ea),
        ("ubisoft", Source::Ubisoft),
        ("gog.com", Source::Gog),
        ("blizzard", Source::Installed),
        ("activision", Source::Installed),
        ("rockstar games", Source::Installed),
        ("riot games", Source::Installed),
        ("2k games", Source::Installed),
        ("bethesda", Source::Installed),
        ("square enix", Source::Installed),
        ("cd projekt", Source::Installed),
        ("wargaming", Source::Installed),
    ];

    const LAUNCHERS: &[&str] = &[
        "ea app",
        "ea desktop",
        "origin",
        "ubisoft connect",
        "uplay",
        "battle.net",
        "steam",
        "epic games launcher",
        "gog galaxy",
        "rockstar games launcher",
        "social club",
        "riot client",
        "wargaming.net game center",
    ];

    fn uninstall_entries() -> Vec<Found> {
        const KEYS: &[(HKEY, &str)] = &[
            (
                HKEY_LOCAL_MACHINE,
                r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall",
            ),
            (
                HKEY_LOCAL_MACHINE,
                r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall",
            ),
            (
                HKEY_CURRENT_USER,
                r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall",
            ),
        ];
        let mut out = Vec::new();
        for (_, k) in KEYS.iter().flat_map(|(root, key)| subkeys(*root, key)) {
            let (Some(title), Some(path)) =
                (text(&k, &["DisplayName"]), text(&k, &["InstallLocation"]))
            else {
                continue;
            };
            let lower = title.to_lowercase();
            if LAUNCHERS
                .iter()
                .any(|l| lower == *l || (l.len() > 8 && lower.contains(l)))
            {
                continue;
            }
            let publisher = text(&k, &["Publisher"]).unwrap_or_default().to_lowercase();
            let source = PUBLISHERS
                .iter()
                .find(|(p, _)| publisher.contains(p))
                .map(|(_, s)| *s)
                .or_else(|| catalog::find(&title, &[]).map(|_| Source::Installed));
            if let Some(source) = source {
                out.push(found(title, source, path));
            }
        }
        out
    }

    pub fn installed() -> Vec<Found> {
        let mut out = Vec::new();

        let steam = value(HKEY_CURRENT_USER, r"SOFTWARE\Valve\Steam", "SteamPath").or_else(|| {
            value(
                HKEY_LOCAL_MACHINE,
                r"SOFTWARE\WOW6432Node\Valve\Steam",
                "InstallPath",
            )
        });
        if let Some(root) = steam {
            for lib in steam_libraries(Path::new(&root)) {
                out.extend(steam_library(&lib));
            }
        }

        if let Some(data) = std::env::var_os("ProgramData") {
            out.extend(epic_games(
                &Path::new(&data).join(r"Epic\EpicGamesLauncher\Data\Manifests"),
            ));
        }

        for (_, k) in subkeys(HKEY_LOCAL_MACHINE, r"SOFTWARE\WOW6432Node\GOG.com\Games") {
            if let (Some(t), Some(p)) = (text(&k, &["gameName"]), text(&k, &["path"])) {
                out.push(found(t, Source::Gog, p));
            }
        }
        for (_, k) in subkeys(
            HKEY_LOCAL_MACHINE,
            r"SOFTWARE\WOW6432Node\Ubisoft\Launcher\Installs",
        ) {
            if let Some(p) = text(&k, &["InstallDir"]) {
                out.push(found(name_of(Path::new(&p)), Source::Ubisoft, p));
            }
        }
        // Names from "installed apps" are better than folder names, but the
        // first entry for a path wins, so add the vendor keys last.
        let mut listed = uninstall_entries();
        listed.append(&mut out);
        out = listed;

        if let Some(pf) = std::env::var_os("ProgramFiles") {
            let ea = Path::new(&pf).join("EA Games");
            if ea.is_dir() {
                out.extend(folder_games(&ea, Source::Ea));
            }
        }
        if let Some(drive) = std::env::var_os("SystemDrive") {
            let mut root = PathBuf::from(drive);
            root.push("\\");
            let xbox = root.join("XboxGames");
            for d in subdirs(&xbox) {
                if is_game_root(&d) {
                    out.push(found(name_of(&d), Source::Xbox, d));
                }
            }
        }
        out
    }
}

#[cfg(not(windows))]
mod platform {
    use super::*;

    pub fn installed() -> Vec<Found> {
        let Some(home) = std::env::var_os("HOME").map(PathBuf::from) else {
            return Vec::new();
        };
        [
            ".steam/steam",
            ".local/share/Steam",
            ".var/app/com.valvesoftware.Steam/.local/share/Steam",
            "Library/Application Support/Steam",
        ]
        .iter()
        .map(|p| home.join(p))
        .filter_map(|p| p.canonicalize().ok())
        .flat_map(|root| steam_libraries(&root))
        .flat_map(|lib| steam_library(&lib))
        .collect()
    }
}

// --- Public API ----------------------------------------------------------------

fn resolve(candidates: Vec<Found>) -> Vec<InstalledGame> {
    let mut seen: HashSet<String> = HashSet::new();
    let mut games: Vec<InstalledGame> = Vec::new();
    for c in candidates {
        let key = path_key(&c.path);
        if c.title.is_empty() || !c.path.is_dir() || !seen.insert(key.clone()) {
            continue;
        }
        let contents = inspect(&c.path, &c.title);
        let lighting = catalog::find(&c.title, &contents.executables)
            .or_else(|| catalog::find(&name_of(&c.path), &[]));
        games.push(InstalledGame {
            id: key,
            title: c.title,
            source: c.source,
            path: c.path.display().to_string(),
            executables: contents.executables,
            sdk: contents.sdk,
            lighting,
        });
    }
    // Games with lighting first, then by title.
    games.sort_by_cached_key(|g| {
        (
            g.lighting.is_none() && g.sdk.is_empty(),
            g.title.to_lowercase(),
        )
    });
    games
}

/// Find installed games. `folders` are searched in addition to the launchers.
pub fn scan(folders: &[PathBuf]) -> ScanReport {
    let started = Instant::now();
    let mut candidates = platform::installed();
    let mut unreadable = Vec::new();
    for f in folders {
        if fs::read_dir(f).is_err() {
            unreadable.push(f.display().to_string());
            continue;
        }
        candidates.extend(folder_games(f, Source::Folder));
    }
    ScanReport {
        games: resolve(candidates),
        duration_ms: started.elapsed().as_millis() as u64,
        unreadable,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Tmp(PathBuf);
    impl Tmp {
        fn new(name: &str) -> Self {
            let p = std::env::temp_dir().join(format!("rgbve-games-{name}-{}", std::process::id()));
            let _ = fs::remove_dir_all(&p);
            fs::create_dir_all(&p).unwrap();
            Tmp(p)
        }
        fn file(&self, rel: &str, bytes: usize) -> &Self {
            let p = self.0.join(rel);
            fs::create_dir_all(p.parent().unwrap()).unwrap();
            fs::write(p, vec![0u8; bytes]).unwrap();
            self
        }
        fn text(&self, rel: &str, s: &str) -> &Self {
            self.file(rel, 0);
            fs::write(self.0.join(rel), s).unwrap();
            self
        }
    }
    impl Drop for Tmp {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn titles(g: &[InstalledGame]) -> Vec<&str> {
        g.iter().map(|g| g.title.as_str()).collect()
    }

    #[test]
    fn steam_libraries_and_manifests() {
        let t = Tmp::new("steam");
        let second = t.0.join("lib2");
        t.text(
            "steam/steamapps/libraryfolders.vdf",
            &format!(
                r#""libraryfolders" {{ "0" {{ "path" "{}" }} "1" {{ "path" "{}" }} }}"#,
                t.0.join("steam").display().to_string().replace('\\', "\\\\"),
                second.display().to_string().replace('\\', "\\\\")
            ),
        )
        .text(
            "steam/steamapps/appmanifest_360430.acf",
            r#""AppState" { "appid" "360430" "name" "Mafia III: Definitive Edition" "installdir" "Mafia III" }"#,
        )
        .file("steam/steamapps/common/Mafia III/launcher.exe", 90)
        .file("steam/steamapps/common/Mafia III/mafia3.exe", 50)
        .file("steam/steamapps/common/Mafia III/_CommonRedist/vcredist.exe", 99)
        .text(
            "steam/steamapps/appmanifest_1.acf",
            r#""AppState" { "name" "Proton 9.0" "installdir" "Proton 9.0" }"#,
        )
        .file("steam/steamapps/common/Proton 9.0/proton.exe", 1)
        .text(
            "steam/steamapps/appmanifest_2.acf",
            r#""AppState" { "name" "Evil" "installdir" "../../.." }"#,
        )
        .text(
            "steam/steamapps/appmanifest_3.acf",
            r#""AppState" { "name" "Uninstalled" "installdir" "gone" }"#,
        )
        .text(
            "lib2/steamapps/appmanifest_4.acf",
            r#""AppState" { "name" "Some Indie" "installdir" "indie" }"#,
        )
        .file("lib2/steamapps/common/indie/Indie.exe", 5)
        .file("lib2/steamapps/common/indie/Plugins/LogitechLedEnginesWrapper.dll", 5);

        let libs = steam_libraries(&t.0.join("steam"));
        assert_eq!(libs.len(), 2);
        let games = resolve(libs.iter().flat_map(|l| steam_library(l)).collect());
        assert_eq!(
            titles(&games),
            ["Mafia III: Definitive Edition", "Some Indie"]
        );
        assert_eq!(games[0].lighting.unwrap().id, "mafia-3");
        assert_eq!(games[0].executables, ["mafia3.exe", "launcher.exe"]);
        assert_eq!(games[1].sdk, [Tech::Logitech]);
        assert!(games[1].lighting.is_none());
    }

    #[test]
    fn epic_manifests() {
        let t = Tmp::new("epic");
        let game = t.0.join("GTAV");
        t.file("GTAV/GTA5.exe", 10);
        let item = |title: &str, app: bool| {
            serde_json::json!({ "DisplayName": title, "InstallLocation": game, "bIsApplication": app })
                .to_string()
        };
        t.text("m/a.item", &item("Grand Theft Auto V", true))
            .text("m/b.item", &item("Some DLC", false))
            .text("m/c.item", "not json")
            .text("m/readme.txt", "x");
        let games = resolve(epic_games(&t.0.join("m")));
        assert_eq!(titles(&games), ["Grand Theft Auto V"]);
        assert_eq!(games[0].lighting.unwrap().id, "gta-5");
    }

    #[test]
    fn user_folders() {
        let t = Tmp::new("folders");
        t.file("Hry/Battlefield 1/bf1.exe", 10)
            .file("Hry/Battlefield 1/Support/Cleanup.exe", 99)
            .file(
                "Hry/RPG/Neznáma hra/Game/Binaries/Win64/Game-Win64-Shipping.exe",
                10,
            )
            .file("Hry/Docs/readme.txt", 1)
            .file("Hry/Only Installer/setup.exe", 1);
        let report = scan(&[t.0.join("Hry"), t.0.join("missing")]);
        let ours: Vec<_> = report
            .games
            .iter()
            .filter(|g| g.source == Source::Folder)
            .cloned()
            .collect();
        assert_eq!(titles(&ours), ["Battlefield 1", "Neznáma hra"]);
        assert_eq!(ours[0].lighting.unwrap().id, "battlefield-1");
        assert_eq!(ours[1].executables, ["Game-Win64-Shipping.exe"]);
        assert_eq!(
            report.unreadable,
            [t.0.join("missing").display().to_string()]
        );
        assert!(!ours[0].executables.iter().any(|e| e.starts_with("Cleanup")));

        // Adding the game's own folder works too, and never lists it twice.
        let twice = scan(&[t.0.join("Hry"), t.0.join("Hry/Battlefield 1")]);
        assert_eq!(
            twice
                .games
                .iter()
                .filter(|g| g.title == "Battlefield 1")
                .count(),
            1
        );
    }

    #[cfg(unix)]
    #[test]
    fn symlink_loops_end() {
        let t = Tmp::new("loop");
        t.file("a/readme.txt", 1);
        std::os::unix::fs::symlink(&t.0, t.0.join("a/up")).unwrap();
        assert!(folder_games(&t.0, Source::Folder).is_empty());
    }
}
