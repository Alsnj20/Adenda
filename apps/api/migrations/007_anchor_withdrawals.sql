-- Anchor SEP-24 withdrawals (testnet simulation).
-- User-level records on purpose: unlike project_audit_events (which requires
-- a project_id FK), a fiat off-ramp belongs to the user, not to a project.
-- Funds move user-wallet <-> anchor only; Adenda never touches them, so this
-- table stores only references (anchor ids + urls), never bank details.
CREATE TABLE IF NOT EXISTS anchor_withdrawals (
    withdrawal_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES app_users(user_id) ON DELETE CASCADE,
    network TEXT NOT NULL CHECK (network IN ('testnet')),
    asset_code TEXT NOT NULL,
    amount_stroops NUMERIC(39, 0) NOT NULL CHECK (amount_stroops > 0),
    anchor_domain TEXT NOT NULL,
    anchor_transaction_id TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'started'
        CHECK (status IN ('started', 'pending_user', 'incomplete', 'complete', 'failed')),
    interactive_url TEXT NOT NULL DEFAULT '',
    more_info_url TEXT NOT NULL DEFAULT '',
    details JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details) = 'object'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS anchor_withdrawals_user_idx
    ON anchor_withdrawals (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS anchor_withdrawals_anchor_tx_idx
    ON anchor_withdrawals (anchor_domain, anchor_transaction_id);
