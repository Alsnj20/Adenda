ALTER TABLE bell_deposits ADD COLUMN receipt_id text CHECK (receipt_id ~ '^[0-9a-f]{64}$');
ALTER TABLE bell_deposits DROP CONSTRAINT bell_deposits_status_check;
ALTER TABLE bell_deposits ADD CONSTRAINT bell_deposits_status_check
    CHECK (status IN ('detected', 'claimed', 'failed', 'review', 'refunded'));
CREATE UNIQUE INDEX bell_deposits_receipt_idx ON bell_deposits (network, contract_id, receipt_id);
CREATE INDEX bell_deposits_room_idx ON bell_deposits (network, contract_id, pid, ledger)
    WHERE verified;
