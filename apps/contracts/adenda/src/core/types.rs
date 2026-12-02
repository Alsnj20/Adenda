use soroban_sdk::{contracttype, Address, Vec};

/// Optimistic review timelock duration after a provider marks a node delivered (7 days).
pub const REVIEW_WINDOW_SECS: u64 = 7 * 24 * 60 * 60;

// ================================================================================
// LAYER 1: LEDGER ENTITIES (Persistent state)
// ================================================================================

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ContractConfig {
    pub platform_admin: Address,
    pub usdc: Address,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Project {
    pub id: u64,
    pub admin: Address,
    pub funder: Address,
    pub arbiter: Option<Address>,
    pub token: Address,
    pub version: u64,
    pub node_count: u64,
    pub amendment_count: u64,
    pub cancelled: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ProjectVersion {
    pub version: u64,
    pub budget: i128,
    pub max_deadline: u64,
    pub ledger: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Node {
    pub id: u64,
    pub payee: Address,
    pub amount: i128,
    pub funded_amount: i128,
    pub deadline: u64,
    pub dependencies: Vec<u64>,
    pub tranches: Vec<NodeTranche>,
    pub status: NodeStatus,
    pub delivered_at: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum NodeStatus {
    Draft,
    Funded,
    Delivered,
    Disputed,
    Approved,
    Released,
    Cancelled,
}

// A tranche is one partial payment of a node.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct NodeTranche {
    pub id: u32,
    pub percent_bps: u32,
    pub released: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct NodeChange {
    /// If target is None, create a new node (payee/amount/deadline are required).
    pub target: Option<u64>,
    pub payee: Option<Address>,
    pub amount: Option<i128>,
    pub deadline: Option<u64>,
    pub dependencies: Option<Vec<u64>>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Amendment {
    pub id: u64,
    pub project_id: u64,
    pub changes: Vec<NodeChange>,
    pub required_signers: Vec<Address>,
    pub signatures: Vec<Address>,
    pub required_funding: i128,
    pub funded_so_far: i128,
    pub executed: bool,
}

// ============================================================================
// LAYER 2: VIEWS AND REPORTS (Read-only for the Frontend)
// ============================================================================

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AmendmentImpact {
    pub budget_before: i128,
    pub budget_after: i128,
    pub delta: i128,
    pub max_deadline_before: u64,
    pub max_deadline_after: u64,
    pub required_funding: i128,
    pub affected: Vec<u64>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct NodeView {
    pub id: u64,
    pub payee: Address,
    pub amount: i128,
    pub funded_amount: i128,
    pub deadline: u64,
    pub status: NodeStatus,
    pub blocked: bool,
    pub delivered_at: u64,
    pub review_deadline: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ProjectDashboard {
    pub project_id: u64,
    pub version: u64,
    pub budget: i128,
    pub funded: i128,
    pub vault_balance: i128,
    pub unallocated_vault: i128,
    /// 0..=10000 (10000 = fully covered).
    pub coverage_bps: u32,
    pub at_risk: u32,
    pub nodes: Vec<NodeView>,
}
