#![no_std]

//! Adenda: versioned multi-party amendments over a DAG of obligations.
//!
//! Slice implemented here: graph + amendment state machine + read-only
//! dashboard. No custody, no token transfers (see `modules::vault_adapter`
//! for the financial port left open for the Bell / Trustless Work decision).

pub mod contract;
pub mod core;
pub mod error;
pub mod events;
pub mod modules;
pub mod storage;

#[cfg(test)]
mod tests;

pub use contract::{AdendaContract, AdendaContractClient};
