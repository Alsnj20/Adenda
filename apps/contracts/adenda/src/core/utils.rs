use soroban_sdk::{Address, Vec};

pub fn contains_u64(list: &Vec<u64>, value: u64) -> bool {
    for i in 0..list.len() {
        if list.get(i) == Some(value) {
            return true;
        }
    }
    false
}

pub fn contains_address(list: &Vec<Address>, value: &Address) -> bool {
    for i in 0..list.len() {
        if let Some(a) = list.get(i)
            && a == *value
        {
            return true;
        }
    }
    false
}
