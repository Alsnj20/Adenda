CREATE TABLE wallet_challenges (
    challenge_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES app_users(user_id) ON DELETE CASCADE,
    session_id text NOT NULL REFERENCES session(id) ON DELETE CASCADE,
    public_key text NOT NULL,
    message text NOT NULL,
    expires_at timestamptz NOT NULL,
    UNIQUE (session_id, public_key)
);
CREATE INDEX wallet_challenges_user_idx ON wallet_challenges (user_id);

ALTER TABLE dispute_logs ADD COLUMN stellar_tx_hash text;
CREATE UNIQUE INDEX dispute_logs_stellar_tx_idx ON dispute_logs (pid, nid, action, stellar_tx_hash)
    WHERE stellar_tx_hash IS NOT NULL;
