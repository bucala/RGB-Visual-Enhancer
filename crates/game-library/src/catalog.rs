//! Games with built-in RGB lighting integrations.
//!
//! Sources, checked in December 2026:
//!
//! * The list of LIGHTSYNC titles is the community-maintained
//!   <https://github.com/xyj-3/lightsync-games> ("crowdsourced and
//!   incomplete"), minus its two non-games.
//! * Effects come from the page in `source`, and `evidence` says what kind of
//!   source that is. Most were read as search-engine extracts, not in full.
//! * No effect is inferred. Games whose effects aren't documented have an
//!   empty `effects` list, and the UI says so.

use serde::Serialize;

/// Who drives the lights.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Tech {
    /// Logitech LIGHTSYNC / LED Illumination SDK (needs G HUB).
    Logitech,
    /// Razer Chroma (needs Synapse).
    Razer,
    /// Corsair iCUE.
    Corsair,
    /// SteelSeries GameSense.
    Steelseries,
    /// ASUS Aura Sync (needs Armoury Crate).
    Asus,
}

/// How well a claim is documented.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Evidence {
    /// The hardware vendor or the game's publisher says so.
    Official,
    /// Press or sponsored article.
    Press,
    /// Wikis, community lists and player reports.
    Community,
}

/// What the lights do. The UI has a translated text and an animation for each.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum EffectKind {
    PoliceChase,
    GasAlarm,
    GasMaskKey,
    TeamColour,
    DamageFlash,
    LowHealth,
    Death,
    WarState,
    PeaceState,
    EnemyAlert,
    LimitBreak,
    MatchFound,
    KeyBindings,
    Mood,
    Plumbob,
    SlowMotion,
    Biome,
    Speeding,
    Abilities,
    Kills,
}

impl EffectKind {
    pub const ALL: [EffectKind; 20] = {
        use EffectKind::*;
        [
            PoliceChase,
            GasAlarm,
            GasMaskKey,
            TeamColour,
            DamageFlash,
            LowHealth,
            Death,
            WarState,
            PeaceState,
            EnemyAlert,
            LimitBreak,
            MatchFound,
            KeyBindings,
            Mood,
            Plumbob,
            SlowMotion,
            Biome,
            Speeding,
            Abilities,
            Kills,
        ]
    };
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
pub struct Effect {
    pub kind: EffectKind,
    pub evidence: Evidence,
}

/// Caveats, translated by the UI.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Note {
    /// Logitech describes health/ammo bars, burning and poison lighting on a
    /// page shared by several games without saying which game does what.
    SharedPage,
    /// Players report the effect stopped after a game update.
    BrokenByUpdate,
    /// Reported on the developer's forum as failing with recent G HUB.
    BrokenWithGhub,
    /// Provided by a third-party Overwolf app, not by the game.
    ViaOverwolf,
    /// Has to be enabled in the game's options.
    InGameSetting,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct GameLighting {
    pub id: &'static str,
    pub title: &'static str,
    /// Other titles launchers use for the same game.
    #[serde(skip)]
    pub aliases: &'static [&'static str],
    /// Lower-case executable names.
    pub exes: &'static [&'static str],
    pub tech: &'static [Tech],
    /// How well it is documented that the game has an integration at all.
    pub evidence: Evidence,
    pub effects: &'static [Effect],
    pub note: Option<Note>,
    pub source: &'static str,
    /// Suggested key template for a profile (see `src/lib/templates.ts`).
    pub template: Option<&'static str>,
}

const LIST: &str = "https://github.com/xyj-3/lightsync-games";
const LOGI_TITLES: &str = "https://www.logitechg.com/en-in/innovation/by-game-titles.html";
const LOGI_LAB: &str = "https://www.logitechg.com/en-us/programs/partner-developer-lab";

use EffectKind as K;
use Evidence::{Community, Official, Press};
use Tech::{Asus, Corsair, Logitech, Razer, Steelseries};

const fn fx(kind: EffectKind, evidence: Evidence) -> Effect {
    Effect { kind, evidence }
}

/// A title from the community list with nothing documented about its effects.
const fn listed(
    id: &'static str,
    title: &'static str,
    aliases: &'static [&'static str],
    exes: &'static [&'static str],
    template: Option<&'static str>,
) -> GameLighting {
    GameLighting {
        id,
        title,
        aliases,
        exes,
        tech: &[Logitech],
        evidence: Community,
        effects: &[],
        note: None,
        source: LIST,
        template,
    }
}

const FPS: Option<&str> = Some("fps");
const MOBA: Option<&str> = Some("moba");
const MMO: Option<&str> = Some("mmo");
const RACING: Option<&str> = Some("racing");

pub static CATALOG: &[GameLighting] = &[
    // --- documented effects ------------------------------------------------
    GameLighting {
        id: "battlefield-1",
        title: "Battlefield 1",
        aliases: &[],
        exes: &["bf1.exe"],
        tech: &[Logitech],
        evidence: Official,
        effects: &[fx(K::GasAlarm, Press), fx(K::GasMaskKey, Press)],
        note: Some(Note::SharedPage),
        source: "https://www.pcgamesn.com/logitech/logitech-spotlight-battlefield-1-gear",
        template: FPS,
    },
    GameLighting {
        id: "mafia-3",
        title: "Mafia III",
        aliases: &[],
        exes: &["mafia3.exe", "mafia3definitiveedition.exe"],
        tech: &[Logitech],
        evidence: Press,
        effects: &[fx(K::PoliceChase, Press)],
        note: None,
        source: "https://www.moddb.com/news/sponsored-bring-your-games-to-life-with-logitech-gear",
        template: FPS,
    },
    GameLighting {
        id: "battlefield-hardline",
        title: "Battlefield Hardline",
        aliases: &[],
        exes: &["bfh.exe"],
        tech: &[Logitech],
        evidence: Official,
        effects: &[fx(K::TeamColour, Official), fx(K::DamageFlash, Official)],
        note: None,
        source: "https://www.pcgameshardware.de/Tastaturen-Hardware-255538/News/Logitech-G910-Beleuchtung-Battlefield-Hardline-1155996/",
        template: FPS,
    },
    GameLighting {
        id: "battlefield-v",
        title: "Battlefield V",
        aliases: &[],
        exes: &["bfv.exe"],
        tech: &[Logitech],
        evidence: Official,
        effects: &[],
        note: Some(Note::SharedPage),
        source: LOGI_TITLES,
        template: FPS,
    },
    GameLighting {
        id: "the-division",
        title: "Tom Clancy's The Division",
        aliases: &["The Division"],
        exes: &["thedivision.exe"],
        tech: &[Logitech],
        evidence: Official,
        effects: &[],
        note: Some(Note::SharedPage),
        source: LOGI_TITLES,
        template: FPS,
    },
    GameLighting {
        id: "the-division-2",
        title: "Tom Clancy's The Division 2",
        aliases: &["The Division 2"],
        exes: &["thedivision2.exe"],
        tech: &[Corsair],
        evidence: Official,
        effects: &[],
        note: None,
        source: "https://www.corsair.com/newsroom/press-release/take-the-fight-to-washington-corsair-partners-with-ubisoft-to-light-up-tom-clancys-the-division-2",
        template: FPS,
    },
    GameLighting {
        id: "far-cry-5",
        title: "Far Cry 5",
        aliases: &[],
        exes: &["farcry5.exe"],
        tech: &[Corsair],
        evidence: Official,
        effects: &[],
        note: None,
        source: "https://www.corsair.com/newsroom/press-release/take-the-fight-to-washington-corsair-partners-with-ubisoft-to-light-up-tom-clancys-the-division-2",
        template: FPS,
    },
    GameLighting {
        id: "gta-5",
        title: "Grand Theft Auto V",
        aliases: &["GTA V", "GTAV", "GTA 5"],
        exes: &["gta5.exe", "gta5_enhanced.exe"],
        tech: &[Logitech],
        evidence: Press,
        effects: &[fx(K::PoliceChase, Press)],
        note: Some(Note::BrokenByUpdate),
        source: "https://gamesradar.com/gta-5s-keyboard-makes-you-even-more-wanted",
        template: FPS,
    },
    GameLighting {
        id: "civilization-6",
        title: "Sid Meier's Civilization VI",
        aliases: &["Civilization VI"],
        exes: &["civilizationvi.exe", "civilizationvi_dx12.exe"],
        tech: &[Logitech],
        evidence: Press,
        effects: &[fx(K::WarState, Press), fx(K::PeaceState, Community)],
        note: Some(Note::InGameSetting),
        source: "https://www.moddb.com/news/sponsored-set-the-world-ablaze-in-civilization-vi-with-the-g810",
        template: None,
    },
    GameLighting {
        id: "final-fantasy-14",
        title: "Final Fantasy XIV",
        aliases: &["Final Fantasy XIV Online", "Final Fantasy XIV A Realm Reborn"],
        exes: &["ffxiv_dx11.exe"],
        tech: &[Logitech],
        evidence: Official,
        effects: &[
            fx(K::EnemyAlert, Official),
            fx(K::LimitBreak, Official),
            fx(K::MatchFound, Official),
            fx(K::KeyBindings, Official),
        ],
        note: None,
        source: "https://logitechg.com/en-gb/innovation/by-game-titles/final-fantasy-rgb-integration.html",
        template: MMO,
    },
    GameLighting {
        id: "the-sims-4",
        title: "The Sims 4",
        aliases: &[],
        exes: &["ts4_x64.exe", "ts4_dx9_x64.exe"],
        tech: &[Logitech, Razer],
        evidence: Official,
        effects: &[fx(K::Mood, Official), fx(K::Plumbob, Official)],
        note: Some(Note::InGameSetting),
        source: "https://www.logitech.com/blog/2022/03/10/logitechg-the-sims/",
        template: None,
    },
    GameLighting {
        id: "killing-floor-2",
        title: "Killing Floor 2",
        aliases: &[],
        exes: &["kfgame.exe"],
        tech: &[Logitech],
        evidence: Community,
        effects: &[fx(K::SlowMotion, Community), fx(K::LowHealth, Community)],
        note: None,
        source: "https://steamcommunity.com/app/232090/discussions/0/2381701715733176207",
        template: FPS,
    },
    GameLighting {
        id: "terraria",
        title: "Terraria",
        aliases: &[],
        exes: &["terraria.exe"],
        tech: &[Logitech, Razer, Corsair, Steelseries],
        evidence: Community,
        effects: &[fx(K::Biome, Community)],
        note: None,
        source: "https://terraria.wiki.gg/wiki/RGB",
        template: None,
    },
    GameLighting {
        id: "counter-strike-2",
        title: "Counter-Strike 2",
        aliases: &["Counter-Strike: Global Offensive", "Counter-Strike Global Offensive"],
        exes: &["cs2.exe", "csgo.exe"],
        tech: &[Logitech],
        evidence: Community,
        effects: &[fx(K::TeamColour, Community), fx(K::Death, Community)],
        note: None,
        source: "https://steamcommunity.com/app/730/discussions/0/3881597531961601565",
        template: FPS,
    },
    GameLighting {
        id: "euro-truck-simulator-2",
        title: "Euro Truck Simulator 2",
        aliases: &["Euro Truck Simulator"],
        exes: &["eurotrucks2.exe"],
        tech: &[Asus, Razer, Logitech],
        evidence: Official,
        effects: &[fx(K::Speeding, Official), fx(K::KeyBindings, Official)],
        note: None,
        source: "https://rog.asus.com/articles/gaming/aura-sync-lights-the-way-in-euro-truck-simulator-2",
        template: RACING,
    },
    GameLighting {
        id: "american-truck-simulator",
        title: "American Truck Simulator",
        aliases: &[],
        exes: &["amtrucks.exe"],
        tech: &[Razer, Logitech],
        evidence: Official,
        effects: &[],
        note: None,
        source: "https://blog.scssoft.com/2019/05/razer.html",
        template: RACING,
    },
    GameLighting {
        id: "league-of-legends",
        title: "League of Legends",
        aliases: &[],
        exes: &["league of legends.exe"],
        tech: &[Logitech],
        evidence: Community,
        effects: &[fx(K::Abilities, Community), fx(K::Kills, Community)],
        note: Some(Note::ViaOverwolf),
        source: "https://www.overwolf.com/app/Overwolf-Logitech_G_Spark",
        template: MOBA,
    },
    GameLighting {
        id: "star-wars-battlefront-2",
        title: "Star Wars Battlefront II",
        // The 2005 game is "STAR WARS Battlefront II (Classic, 2005)".
        aliases: &[],
        exes: &["starwarsbattlefrontii.exe"],
        tech: &[Logitech],
        evidence: Official,
        effects: &[],
        note: None,
        source: LOGI_LAB,
        template: FPS,
    },
    GameLighting {
        id: "mass-effect-andromeda",
        title: "Mass Effect: Andromeda",
        aliases: &[],
        exes: &["masseffectandromeda.exe"],
        tech: &[Logitech],
        evidence: Official,
        effects: &[],
        note: None,
        source: "https://www.pcgamesn.com/logitech/logitech-spotlight-mass-effect-andromeda",
        template: FPS,
    },
    GameLighting {
        id: "the-last-of-us-part-1",
        title: "The Last of Us Part I",
        aliases: &[],
        exes: &["tlou-i.exe", "tlou-i-l.exe"],
        tech: &[Logitech, Razer],
        evidence: Community,
        effects: &[],
        note: Some(Note::InGameSetting),
        source: "https://steamcommunity.com/app/1888930/discussions/0/3829792183347011786",
        template: FPS,
    },
    GameLighting {
        id: "factorio",
        title: "Factorio",
        aliases: &[],
        exes: &["factorio.exe"],
        tech: &[Logitech],
        evidence: Official,
        effects: &[],
        note: Some(Note::BrokenWithGhub),
        source: "https://forums.factorio.com/viewtopic.php?p=693471",
        template: None,
    },
    // --- listed, effects undocumented --------------------------------------
    listed("anthem", "Anthem", &[], &["anthem.exe"], FPS),
    listed("assetto-corsa", "Assetto Corsa", &[], &["assettocorsa.exe", "acs.exe"], RACING),
    listed("beat-cop", "Beat Cop", &[], &[], None),
    listed("borderlands-3", "Borderlands 3", &[], &["borderlands3.exe"], FPS),
    listed("borderlands-pre-sequel", "Borderlands: The Pre-Sequel", &[], &["borderlandspresequel.exe"], FPS),
    listed("dota-2", "Dota 2", &["Dota 2 beta"], &["dota2.exe"], MOBA),
    listed("fortnite", "Fortnite", &[], &["fortniteclient-win64-shipping.exe"], FPS),
    listed("frostpunk", "Frostpunk", &[], &["frostpunk.exe"], None),
    listed("injustice-2", "Injustice 2", &[], &["injustice2.exe"], None),
    listed("iracing", "iRacing", &["iRacing.com Race Simulation"], &["iracingsim64dx11.exe"], RACING),
    listed("journey-to-the-savage-planet", "Journey to the Savage Planet", &[], &[], FPS),
    listed("kerbal-space-program-2", "Kerbal Space Program 2", &[], &["ksp2_x64.exe"], None),
    listed("last-epoch", "Last Epoch", &[], &["last epoch.exe"], MMO),
    listed("metronomicon", "The Metronomicon", &["Metronomicon", "The Metronomicon Slay The Dance Floor"], &[], None),
    listed("mirrors-edge-catalyst", "Mirror's Edge Catalyst", &[], &["mirrorsedgecatalyst.exe"], FPS),
    listed("moonlighter", "Moonlighter", &[], &["moonlighter.exe"], None),
    listed("mortal-kombat-11", "Mortal Kombat 11", &["Mortal Kombat 11 Ultimate"], &["mk11.exe"], None),
    listed("starpoint-gemini-warlords", "Starpoint Gemini Warlords", &[], &[], None),
    listed("the-swords-of-ditto", "The Swords of Ditto", &["The Swords of Ditto Mormo's Curse"], &[], None),
    listed("warhammer-2", "Total War: WARHAMMER II", &[], &["warhammer2.exe"], None),
    listed("warhammer-3", "Total War: WARHAMMER III", &[], &["warhammer3.exe"], None),
];

/// Words that mark an edition of a game rather than a different game.
const EDITION: &[&str] = &[
    "definitive edition",
    "game of the year edition",
    "goty edition",
    "goty",
    "deluxe edition",
    "digital deluxe edition",
    "ultimate edition",
    "gold edition",
    "complete edition",
    "premium edition",
    "standard edition",
    "revolution",
    "legacy",
    "enhanced",
];

/// Reduce a title to a comparable form: lower case, no punctuation or
/// trademark signs, Roman numerals as digits, no edition suffix.
pub fn normalise(title: &str) -> String {
    let cleaned: String = title
        .to_lowercase()
        .replace(['™', '®', '©', '\'', '’', '`'], "")
        .chars()
        .map(|c| if c.is_alphanumeric() { c } else { ' ' })
        .collect();
    let mut s = cleaned
        .split_whitespace()
        .map(|w| match w {
            "ii" => "2",
            "iii" => "3",
            "iv" => "4",
            "v" => "5",
            "vi" => "6",
            "vii" => "7",
            "xiv" => "14",
            w => w,
        })
        .collect::<Vec<_>>()
        .join(" ");
    while let Some(rest) = EDITION
        .iter()
        .find_map(|e| s.strip_suffix(e))
        .filter(|r| r.ends_with(' '))
    {
        s = rest.trim_end().to_string();
    }
    s
}

/// The catalogue entry for a game, by title or by one of its executables.
pub fn find(title: &str, exes: &[String]) -> Option<&'static GameLighting> {
    let wanted = normalise(title);
    CATALOG
        .iter()
        .find(|g| {
            std::iter::once(&g.title)
                .chain(g.aliases)
                .any(|t| normalise(t) == wanted)
        })
        .or_else(|| {
            CATALOG.iter().find(|g| {
                exes.iter()
                    .any(|e| g.exes.contains(&e.to_lowercase().as_str()))
            })
        })
}

/// Lighting SDK shipped with a game, recognised by file name.
pub fn sdk_library(file_name: &str) -> Option<Tech> {
    let f = file_name.to_ascii_lowercase();
    if !f.ends_with(".dll") {
        return None;
    }
    [
        ("logitechled", Logitech),
        ("cuesdk", Corsair),
        ("icuesdk", Corsair),
        ("rzchromasdk", Razer),
        ("cchromaeditorlibrary", Razer),
    ]
    .into_iter()
    .find(|(prefix, _)| f.starts_with(prefix))
    .map(|(_, t)| t)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashSet;

    #[test]
    fn catalogue_is_consistent() {
        let ids: HashSet<_> = CATALOG.iter().map(|g| g.id).collect();
        assert_eq!(ids.len(), CATALOG.len(), "ids are unique");
        let mut titles = HashSet::new();
        let mut exes = HashSet::new();
        for g in CATALOG {
            assert!(g.source.starts_with("https://"), "{}", g.id);
            assert!(!g.tech.is_empty(), "{}", g.id);
            for t in std::iter::once(&g.title).chain(g.aliases) {
                titles.insert((normalise(t), g.id));
            }
            for e in g.exes {
                assert_eq!(*e, e.to_lowercase(), "{}", g.id);
                assert!(exes.insert(e), "{e} is claimed twice");
            }
        }
        let distinct: HashSet<_> = titles.iter().map(|(t, _)| t).collect();
        assert_eq!(distinct.len(), titles.len(), "a title maps to one game");
    }

    #[test]
    fn matches_launcher_spellings() {
        let id = |t: &str| find(t, &[]).map(|g| g.id);
        assert_eq!(id("Battlefield™ 1"), Some("battlefield-1"));
        assert_eq!(id("Battlefield™ 1 Revolution"), Some("battlefield-1"));
        assert_eq!(
            id("Battlefield™ V Definitive Edition"),
            Some("battlefield-v")
        );
        assert_eq!(id("Mafia III: Definitive Edition"), Some("mafia-3"));
        assert_eq!(id("Grand Theft Auto V Legacy"), Some("gta-5"));
        assert_eq!(id("Tom Clancy’s The Division®"), Some("the-division"));
        assert_eq!(id("Tom Clancy's The Division 2"), Some("the-division-2"));
        assert_eq!(id("FINAL FANTASY XIV Online"), Some("final-fantasy-14"));
        assert_eq!(
            id("STAR WARS™ Battlefront™ II"),
            Some("star-wars-battlefront-2")
        );
    }

    #[test]
    fn does_not_confuse_similar_games() {
        assert_eq!(find("Battlefield 4", &[]), None);
        assert_eq!(find("Battlefield 2042", &[]), None);
        assert_eq!(find("Mafia II: Definitive Edition", &[]), None);
        assert_eq!(
            find("STAR WARS™ Battlefront™ II (Classic, 2005)", &[]),
            None
        );
        assert_eq!(find("", &[]), None);
        assert_eq!(normalise("Legacy"), "legacy");
    }

    #[test]
    fn falls_back_to_executables() {
        let g = find("moje hry", &["BF1.exe".into()]).unwrap();
        assert_eq!(g.id, "battlefield-1");
    }

    #[test]
    fn recognises_sdk_libraries() {
        assert_eq!(sdk_library("LogitechLedEnginesWrapper.dll"), Some(Logitech));
        assert_eq!(sdk_library("CUESDK.x64_2019.dll"), Some(Corsair));
        assert_eq!(sdk_library("CChromaEditorLibrary64.dll"), Some(Razer));
        assert_eq!(sdk_library("logitechled.txt"), None);
        assert_eq!(sdk_library("steam_api64.dll"), None);
    }

    /// `cargo test -p game-library export_catalog -- --ignored` refreshes the
    /// copy used by the browser demo.
    #[test]
    #[ignore]
    fn export_catalog() {
        let json = serde_json::to_string_pretty(CATALOG).unwrap();
        std::fs::write(
            concat!(env!("CARGO_MANIFEST_DIR"), "/../../src/lib/demoGames.json"),
            json + "\n",
        )
        .unwrap();
    }
}
