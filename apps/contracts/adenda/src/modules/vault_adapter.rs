//! Financial port. This implementation performs internal accounting only:
//! no token transfers, no MuxedAddress handling, no cross-contract calls.
//!
//! Once Bell (CAP-84) or Trustless Work is selected, replace
//! `record_accounting_deposit` with one of:
//! - Bell: `fund_and_route(from, to_muxed: MuxedAddress, amount)`, which
//!   derives the adenda id from the multiplexed address, or
//! - Trustless Work: deposit into the adenda's `C_escrow` contract via
//!   `TrustlessWorkClient::fund_escrow`.
//! Graph logic (`core/*`) remains unchanged.

use crate::core::types::Amendment;
use crate::error::AdendaError;

pub fn record_accounting_deposit(prop: &mut Amendment, amount: i128) -> Result<(), AdendaError> {
    prop.funded_so_far = prop
        .funded_so_far
        .checked_add(amount)
        .ok_or(AdendaError::InvalidAmount)?;
    Ok(())
}
