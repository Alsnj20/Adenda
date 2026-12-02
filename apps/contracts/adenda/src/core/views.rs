use soroban_sdk::{Address, BytesN, Vec, contracttype};

use crate::core::types::NodeStatus;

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
    pub dependencies: Vec<u64>,
    pub status: NodeStatus,
    pub blocked: bool,
    pub delivered_at: u64,
    pub review_deadline: u64,
    pub evidence_hash: Option<BytesN<32>>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ProjectDashboard {
    pub project_id: u64,
    pub version: u64,
    pub budget: i128,
    pub funded: i128,
    pub project_allocated: i128,
    pub vault_balance: i128,
    pub unallocated_vault: i128,
    pub coverage_bps: u32,
    pub at_risk: u32,
    pub nodes: Vec<NodeView>,
}
