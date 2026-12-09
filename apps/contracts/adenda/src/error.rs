use soroban_sdk::contracterror;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum AdendaError {
    ProjectNotFound = 101,
    NodeNotFound = 102,
    AmendmentNotFound = 103,

    CycleDetected = 201,
    DependencyNotFound = 202,
    DependencyNotApproved = 203,

    NotRequiredSigner = 301,
    AlreadySigned = 302,
    AlreadyExecuted = 303,
    InvalidChange = 304,
    Unauthorized = 305,
    InvalidAmount = 306,
    InvalidDeadline = 307,
    PendingAmendmentExists = 308,
    GenesisLocked = 309,

    NotApprovable = 401,
    Overfunding = 402,
    VaultUnderfunded = 403,
    ReviewWindowActive = 405,
    ReviewWindowExpired = 406,
    NotDisputed = 407,
    ActiveDeliveryOrDispute = 408,
    ProjectUnderfunded = 409,
    AllDeliverablesRequired = 410,
    InvalidFeeBps = 411,
}

#[cfg(test)]
impl ::core::fmt::Display for AdendaError {
    fn fmt(&self, f: &mut ::core::fmt::Formatter<'_>) -> ::core::fmt::Result {
        let msg = match self {
            AdendaError::ProjectNotFound => "Unknown project id",
            AdendaError::NodeNotFound => "Unknown node id within the project",
            AdendaError::AmendmentNotFound => "Unknown amendment id within the project",

            AdendaError::CycleDetected => "The dependency update would close a cycle",
            AdendaError::DependencyNotFound => "A dependency id does not exist in the project",
            AdendaError::DependencyNotApproved => "A dependency is not Approved or Released yet",

            AdendaError::NotRequiredSigner => "Signer is not funder nor payee of an affected node",
            AdendaError::AlreadySigned => "This signer already signed this amendment",
            AdendaError::AlreadyExecuted => "The amendment has already been executed",
            AdendaError::InvalidChange => "Empty change, bad target, or tombstoned node",
            AdendaError::Unauthorized => "Caller is not authorized for this endpoint",
            AdendaError::InvalidAmount => "Amount must be positive and not overflow",
            AdendaError::InvalidDeadline => "Deadline must be in the future",
            AdendaError::PendingAmendmentExists => "An unexecuted amendment is already pending",
            AdendaError::GenesisLocked => "Genesis scope is locked after first amendment",

            AdendaError::NotApprovable => "Node is not in an approvable funded state",
            AdendaError::Overfunding => "Deposit exceeds the remaining required amount",
            AdendaError::VaultUnderfunded => "Vault lacks sufficient unallocated token balance",
            AdendaError::ReviewWindowActive => "7-day review window has not elapsed yet",
            AdendaError::ReviewWindowExpired => "7-day review window has already expired",
            AdendaError::NotDisputed => "Node is not currently disputed",
            AdendaError::ActiveDeliveryOrDispute => {
                "Delivered or disputed node blocks 2-of-2 cancel"
            }
            AdendaError::ProjectUnderfunded => "Project lacks sufficient allocated balance",
            AdendaError::AllDeliverablesRequired => {
                "All non-cancelled deliverables must be approved before release"
            }
            AdendaError::InvalidFeeBps => "Fee basis points must not exceed 500",
        };
        write!(f, "{msg}")
    }
}
