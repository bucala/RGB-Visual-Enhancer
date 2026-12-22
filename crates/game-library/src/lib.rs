//! Finds the games installed on this PC and tells which lighting functions
//! they have.
//!
//! * [`scan`] reads launcher manifests, the Windows registry and any folders
//!   the user added. Everything is plain file/registry reading: no helper
//!   programs are started and nothing is modified.
//! * [`catalog`] is a hand-checked list of games with RGB integrations. Each
//!   effect records how well it is documented; what isn't known stays unknown.

pub mod catalog;
pub mod scan;
mod vdf;

pub use catalog::{Effect, EffectKind, Evidence, GameLighting, Tech, CATALOG};
pub use scan::{scan, InstalledGame, ScanReport, Source};
