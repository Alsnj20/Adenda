use soroban_sdk::{Address, BytesN, Vec, contracttype};

pub const REVIEW_WINDOW_SECS: u64 = 604_800;
pub const MAX_FEE_BPS: u32 = 500;

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum PayoutMode {
    ByDeliverable,
    AllOrNothing,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ContractConfig {
    pub platform_admin: Address,
    pub usdc: Address,
    pub treasury: Address,
    pub fee_bps: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Project {
    pub id: u64,
    pub admin: Address,
    pub funder: Address,
    pub arbiter: Option<Address>,
    pub token: Address,
    pub payout_mode: PayoutMode,
    pub version: u64,
    pub node_count: u64,
    pub amendment_count: u64,
    pub pending_amendment_id: Option<u64>,
    pub meta_hash: Option<BytesN<32>>,
    pub cancelled: bool,
    pub completed: bool,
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
    pub status: NodeStatus,
    pub delivered_at: u64,
    pub meta_hash: Option<BytesN<32>>,
    pub evidence_hash: Option<BytesN<32>>,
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

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct NodeChange {
    pub target: Option<u64>,
    pub payee: Option<Address>,
    pub amount: Option<i128>,
    pub deadline: Option<u64>,
    pub dependencies: Option<Vec<u64>>,
    pub meta_hash: Option<BytesN<32>>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Amendment {
    pub id: u64,
    pub project_id: u64,
    pub base_version: u64,
    pub changes: Vec<NodeChange>,
    pub required_signers: Vec<Address>,
    pub signatures: Vec<Address>,
    pub required_funding: i128,
    pub funded_so_far: i128,
    pub meta_hash: Option<BytesN<32>>,
    pub executed: bool,
}
