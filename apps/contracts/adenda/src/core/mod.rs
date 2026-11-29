//! Pure graph math: no storage reads, no auth, no events.
//! Every function here is deterministic over its inputs.

pub mod dag;
pub mod impact;
pub mod propagation;
pub mod types;
