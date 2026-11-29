//! One enum (not one per module, not nested namespaces) is deliberate:
//! endpoints span domains (`create_amendment` can fail in storage, graph and
//! propagation), while the SDK requires each `Result<T, E>` to name a single
//! `#[contracterror]` type and forbids structs/unions here. Rust has no
//! `Error.Domain.Variant` nesting for one ABI type; the hundreds digit is the
//! visual equivalent, and free: codes are arbitrary `u32`.
//!
//! Tests and Rust callers never see bare numbers: assert by variant name
//! (`Err(Ok(AdendaError::AlreadySigned))`) and failures print the name via
//! `Debug`. Over RPC the frontend receives the numeric code; map it to text
//! in a TS-side table (see `app-lib/`), not here.
//!
//! Error shape has no gas cost: errors are returned, never stored. Gas is
//! saved by validating before writing (all changes are checked before the
//! first storage write in every endpoint), not by how errors are grouped.

use soroban_sdk::contracterror;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum AdendaError {
    // -- 1xx: storage lookups --
    ProjectNotFound = 101,
    NodeNotFound = 102,
    AmendmentNotFound = 103,

    // -- 2xx: graph (DAG) validation --
    CycleDetected = 201,
    DependencyNotFound = 202,
    DependencyNotApproved = 203,

    // -- 3xx: amendment flow --
    NotRequiredSigner = 301,
    AlreadySigned = 302,
    AlreadyExecuted = 303,
    InvalidChange = 304,
    Unauthorized = 305,
    InvalidAmount = 306,

    // -- 4xx: settlement --
    NotApprovable = 401,
}

// Test-only human rendering for failure logs (`println!("{err}")`). Kept out
// of the on-chain Wasm via cfg(test): over RPC only the u32 code travels.
// Paths are `::core`-absolute: this crate also has a `crate::core` module.
#[cfg(test)]
impl ::core::fmt::Display for AdendaError {
    fn fmt(&self, f: &mut ::core::fmt::Formatter<'_>) -> ::core::fmt::Result {
        let msg = match self {
            AdendaError::ProjectNotFound => "Unknown project id",
            AdendaError::NodeNotFound => "Unknown node id within the project",
            AdendaError::AmendmentNotFound => "Unknown amendment id within the project",

            AdendaError::CycleDetected => "The dependency update would close a cycle",
            AdendaError::DependencyNotFound => "A dependency id does not exist in the project",
            AdendaError::DependencyNotApproved => "A dependency is not Approved/Released yet",

            AdendaError::NotRequiredSigner => "Signer is not funder nor payee of an affected node",
            AdendaError::AlreadySigned => "This signer already signed this amendment",
            AdendaError::AlreadyExecuted => "The amendment has already been executed",
            AdendaError::InvalidChange => "Empty change, bad target, or tombstoned node",
            AdendaError::Unauthorized => "Caller is not authorized for this endpoint",
            AdendaError::InvalidAmount => "Amount must be positive and not overflow",

            AdendaError::NotApprovable => "Node is not Approved or not fully funded",
        };
        write!(f, "{msg}")
    }
}
