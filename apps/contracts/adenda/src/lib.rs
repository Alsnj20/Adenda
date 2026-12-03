#![no_std]

pub mod contract;
pub mod core;
pub mod error;
pub mod events;
pub mod modules;
pub mod storage;

#[cfg(test)]
mod tests;

pub use contract::{AdendaContract, AdendaContractClient};
