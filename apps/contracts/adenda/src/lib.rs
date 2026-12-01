#![no_std]

//! Adenda: versioned multi-party amendments over a DAG of obligations.
//!
//! Uses a Bell (Protocol 30 / CAP-84) Push+Claim SAC vault via
//! `modules::vault_adapter`.

pub mod contract;
pub mod core;
pub mod error;
pub mod events;
pub mod modules;
pub mod storage;

#[cfg(test)]
mod tests;

pub use contract::{AdendaContract, AdendaContractClient};
