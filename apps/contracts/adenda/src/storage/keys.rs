use soroban_sdk::{Address, contracttype};

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum DataKey {
    Counter,
    Project(u64),
    Node(u64, u64),
    Amendment(u64, u64),
    Version(u64, u64),
    AllocatedTotal(Address),
}
