use soroban_sdk::{Address, BytesN, Env, contracttype};

pub const INSTANCE_LIFETIME_THRESHOLD: u32 = 17_280;
pub const INSTANCE_BUMP_AMOUNT: u32 = 518_400;
pub const PERSISTENT_LIFETIME_THRESHOLD: u32 = 518_400;
pub const PERSISTENT_BUMP_AMOUNT: u32 = 3_110_400;

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum DataKey {
    PlatformAdmin,
    UsdcToken,
    Treasury,
    FeeBps,
    Counter,
    Project(u64),
    Node(u64, u64),
    Amendment(u64, u64),
    Version(u64, u64),
    AllocatedTotal(Address),
    ProjectAllocated(u64),
    DepositReceipt(BytesN<32>),
}

pub fn bump_instance(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(INSTANCE_LIFETIME_THRESHOLD, INSTANCE_BUMP_AMOUNT);
}

pub fn bump_persistent(env: &Env, key: &DataKey) {
    env.storage().persistent().extend_ttl(
        key,
        PERSISTENT_LIFETIME_THRESHOLD,
        PERSISTENT_BUMP_AMOUNT,
    );
}
