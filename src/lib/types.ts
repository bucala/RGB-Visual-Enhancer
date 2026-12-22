// Mirrors the serde output of `rgb-core` (snake_case on purpose).

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export type DeviceType =
  | "motherboard"
  | "gpu"
  | "dram"
  | "keyboard"
  | "mouse"
  | "speaker"
  | "headset"
  | "led_strip"
  | "light"
  | "unknown";

export type Transport = "usb" | "smbus" | "i2c" | "ble" | "virtual";

export interface ZoneInfo {
  index: number;
  name: string;
  led_count: number;
}

export interface EffectInfo {
  id: number;
  name: string;
  uses_color: boolean;
  uses_speed: boolean;
}

export interface BatteryInfo {
  percent: number;
  charging: boolean;
  /** Estimated from voltage rather than reported by the device. */
  approximate: boolean;
}

export type DeviceStatus = { state: "ready" } | { state: "error"; message: string };

export interface Device {
  id: string;
  name: string;
  vendor: string;
  device_type: DeviceType;
  transport: Transport;
  location: string;
  serial: string | null;
  firmware: string | null;
  zones: ZoneInfo[];
  effects: EffectInfo[];
  status: DeviceStatus;
  color: Rgb | null;
  effect: number | null;
  speed: number;
  battery: BatteryInfo | null;
  wireless: boolean;
  /** Per-key layout id (e.g. "logitech-g910") when keys can be lit individually. */
  layout: string | null;
  /** Per-key colours last applied, by key id (`k:XX`, `g:N`, `logo`). */
  keys: Record<string, Rgb>;
  /** Colours of individually painted zones, by zone index. */
  zone_colors: Record<number, Rgb>;
}

export interface ScanSummary {
  added: number;
  total: number;
  duration_ms: number;
  warnings: string[];
}

export type ManagerEvent =
  | { type: "scan_started" }
  | ({ type: "scan_finished" } & ScanSummary)
  | { type: "device_added"; device: Device }
  | { type: "device_updated"; device: Device }
  | { type: "device_removed"; id: string }
  | { type: "device_error"; id: string; message: string }
  | { type: "warning"; source: string; message: string };

export interface SystemInfo {
  os: string;
  arch: string;
  board_vendor: string | null;
  board_name: string | null;
  system_product: string | null;
  bios_vendor: string | null;
  bios_version: string | null;
  cpu: string | null;
}

export const LANGS = [
  "sk", "en", "cs", "hu", "es-ES", "es-419", "zh-Hans", "zh-Hant", "de", "fr", "ja", "pt-BR", "pt-PT",
  "ko", "ar", "hi", "it", "id", "vi", "th", "tr", "pl", "uk", "nl", "sv",
] as const;
export type Lang = (typeof LANGS)[number];

export interface Settings {
  virtual_devices: boolean;
  language: Lang;
  /** Windows/macOS use the app-styled tray menu window. */
  custom_tray_menu: boolean;
  /** Where the log file is written (desktop app only). */
  log_file?: string | null;
}

export interface DeviceFailure {
  id: string;
  message: string;
}

/** Keep in sync with `EffectId` in crates/rgb-core/src/types.rs. */
export const EffectIds = {
  Off: 0,
  Static: 1,
  Breathing: 2,
  SpectrumCycle: 3,
  RainbowWave: 4,
  ColorPulse: 5,
  Flashing: 6,
} as const;

export interface Profile {
  id: string;
  name: string;
  /** Executable names that activate this profile automatically. */
  games: string[];
  /** Colour applied to every device first. */
  color: Rgb | null;
  /** Per-key colours for keyboards with a layout. */
  keys: Record<string, Rgb>;
}

export interface ActiveProfile {
  id: string | null;
  game: string | null;
}

export interface ProfilesView {
  profiles: Profile[];
  default_profile: string | null;
  auto_switch: boolean;
  active: ActiveProfile;
}

export type Support = "verified" | "supported" | "experimental" | "planned";

export interface KnownDevice {
  vendor: string;
  name: string;
  kind: DeviceType;
  bus: "usb" | "pci" | "smbus" | "ble";
  ids: string;
  match_key: string;
  support: Support;
  note: string | null;
}

// --- Games (crates/game-library) ---

export type LightTech = "logitech" | "razer" | "corsair" | "steelseries" | "asus";
export type Evidence = "official" | "press" | "community";
export type GameSource = "steam" | "epic" | "gog" | "ubisoft" | "ea" | "xbox" | "installed" | "folder";
export type GameNote = "shared_page" | "broken_by_update" | "broken_with_ghub" | "via_overwolf" | "in_game_setting";
export const GAME_EFFECTS = [
  "police_chase", "gas_alarm", "gas_mask_key", "team_colour", "damage_flash", "low_health", "death",
  "war_state", "peace_state", "enemy_alert", "limit_break", "match_found", "key_bindings", "mood", "plumbob",
  "slow_motion", "biome", "speeding", "abilities", "kills",
] as const;
export type GameEffectKind = (typeof GAME_EFFECTS)[number];

export interface GameEffect {
  kind: GameEffectKind;
  evidence: Evidence;
}

export interface GameLighting {
  id: string;
  title: string;
  exes: string[];
  tech: LightTech[];
  evidence: Evidence;
  effects: GameEffect[];
  note: GameNote | null;
  source: string;
  template: string | null;
}

export interface InstalledGame {
  id: string;
  title: string;
  source: GameSource;
  path: string;
  executables: string[];
  /** Lighting SDK libraries found in the game's folder. */
  sdk: LightTech[];
  lighting: GameLighting | null;
}

export interface GamesView {
  scanned: boolean;
  games: InstalledGame[];
  folders: string[];
  unreadable: string[];
  duration_ms: number;
}

export interface Playing {
  games: string[];
  ghub: boolean;
}
