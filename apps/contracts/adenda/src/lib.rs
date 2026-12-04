#![no_std]

soroban_sdk::contractmeta!(key = "Name", val = "Adenda");
soroban_sdk::contractmeta!(key = "Version", val = "1.0.0");
soroban_sdk::contractmeta!(
    key = "Protocol",
    val = "Stellar Bell (Protocol 30 / CAP-84)"
);
soroban_sdk::contractmeta!(
    key = "Description",
    val = "Multiparty project escrow with versioned amendments and CAP-84 muxed deposits"
);

pub mod contract;
pub mod core;
pub mod error;
pub mod events;
pub mod modules;
pub mod storage;

#[cfg(test)]
mod tests;

pub use contract::{AdendaContract, AdendaContractClient};
