CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE "user" (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    image TEXT,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE session (
    id TEXT PRIMARY KEY,
    "userId" TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
    token TEXT NOT NULL UNIQUE,
    "expiresAt" TIMESTAMPTZ NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX session_user_idx ON session ("userId");
CREATE TABLE account (
    id TEXT PRIMARY KEY,
    "userId" TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
    "accountId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "accessToken" TEXT,
    "refreshToken" TEXT,
    "idToken" TEXT,
    "accessTokenExpiresAt" TIMESTAMPTZ,
    "refreshTokenExpiresAt" TIMESTAMPTZ,
    scope TEXT,
    password TEXT,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE ("providerId", "accountId")
);
CREATE INDEX account_user_idx ON account ("userId");
CREATE TABLE verification (
    id TEXT PRIMARY KEY,
    identifier TEXT NOT NULL,
    value TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
    "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX verification_identifier_idx ON verification (identifier);

CREATE TABLE app_users (
    user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id TEXT UNIQUE NOT NULL,
    email TEXT NOT NULL,
    display_name TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX app_users_email_idx ON app_users (lower(email));

CREATE TABLE business_accounts (
    user_id UUID PRIMARY KEY REFERENCES app_users(user_id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    reviewed_by TEXT,
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE projects (
    project_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL DEFAULT 'Untitled project',
    chain_network TEXT NOT NULL DEFAULT 'testnet' CHECK (chain_network IN ('testnet')),
    contract_id TEXT,
    chain_project_id NUMERIC(20, 0),
    business_user_id UUID NOT NULL REFERENCES app_users(user_id) ON DELETE RESTRICT,
    arbiter_user_id UUID REFERENCES app_users(user_id) ON DELETE RESTRICT,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'completed', 'cancelled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    completed_at TIMESTAMPTZ,
    UNIQUE (chain_network, contract_id, chain_project_id)
);

CREATE TABLE project_invitations (
    invitation_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(project_id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('client', 'provider', 'arbiter')),
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    accepted_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (project_id, email, role)
);
CREATE INDEX project_invitations_expiry_idx ON project_invitations (expires_at) WHERE accepted_at IS NULL AND revoked_at IS NULL;

CREATE TABLE project_memberships (
    project_id UUID NOT NULL REFERENCES projects(project_id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES app_users(user_id) ON DELETE RESTRICT,
    role TEXT NOT NULL CHECK (role IN ('business', 'client', 'provider', 'arbiter')),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (project_id, user_id),
    UNIQUE (project_id, user_id, role)
);
CREATE INDEX project_memberships_user_idx ON project_memberships (user_id, status, project_id);
CREATE UNIQUE INDEX project_memberships_single_client_idx ON project_memberships (project_id) WHERE role = 'client' AND status = 'active';
CREATE UNIQUE INDEX project_memberships_single_arbiter_idx ON project_memberships (project_id) WHERE role = 'arbiter' AND status = 'active';

CREATE TABLE wallet_links (
    wallet_link_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES app_users(user_id) ON DELETE CASCADE,
    network TEXT NOT NULL CHECK (network IN ('testnet')),
    public_key TEXT NOT NULL,
    verified_at TIMESTAMPTZ NOT NULL,
    UNIQUE (network, public_key),
    UNIQUE (user_id, network, public_key)
);

CREATE TABLE project_scope_revisions (
    project_id UUID NOT NULL REFERENCES projects(project_id) ON DELETE CASCADE,
    revision INTEGER NOT NULL CHECK (revision > 0),
    scope_hash TEXT NOT NULL CHECK (scope_hash ~ '^[0-9a-f]{64}$'),
    scope JSONB NOT NULL CHECK (jsonb_typeof(scope) = 'object'),
    accepted_by UUID REFERENCES app_users(user_id) ON DELETE RESTRICT,
    accepted_at TIMESTAMPTZ,
    created_by UUID NOT NULL REFERENCES app_users(user_id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (project_id, revision),
    CHECK ((accepted_by IS NULL) = (accepted_at IS NULL))
);

CREATE TABLE project_deliverables (
    project_id UUID NOT NULL REFERENCES projects(project_id) ON DELETE CASCADE,
    chain_node_id NUMERIC(20, 0) NOT NULL,
    provider_user_id UUID NOT NULL REFERENCES app_users(user_id) ON DELETE RESTRICT,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    amount_stroops NUMERIC(39, 0) NOT NULL CHECK (amount_stroops > 0),
    deadline_at TIMESTAMPTZ NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'funded', 'delivered', 'disputed', 'approved', 'released', 'cancelled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (project_id, chain_node_id),
    FOREIGN KEY (project_id, provider_user_id) REFERENCES project_memberships(project_id, user_id) ON DELETE RESTRICT
);
CREATE INDEX project_deliverables_provider_idx ON project_deliverables (project_id, provider_user_id, status);

CREATE TABLE deliverable_dependencies (
    project_id UUID NOT NULL,
    deliverable_id NUMERIC(20, 0) NOT NULL,
    dependency_id NUMERIC(20, 0) NOT NULL,
    PRIMARY KEY (project_id, deliverable_id, dependency_id),
    CHECK (deliverable_id <> dependency_id),
    FOREIGN KEY (project_id, deliverable_id) REFERENCES project_deliverables(project_id, chain_node_id) ON DELETE CASCADE,
    FOREIGN KEY (project_id, dependency_id) REFERENCES project_deliverables(project_id, chain_node_id) ON DELETE RESTRICT
);
CREATE INDEX deliverable_dependencies_dependency_idx ON deliverable_dependencies (project_id, dependency_id);

CREATE TABLE delivery_submissions (
    submission_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL,
    chain_node_id NUMERIC(20, 0) NOT NULL,
    submitted_by UUID NOT NULL REFERENCES app_users(user_id) ON DELETE RESTRICT,
    evidence_uri TEXT NOT NULL,
    evidence_hash TEXT NOT NULL CHECK (evidence_hash ~ '^[0-9a-f]{64}$'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY (project_id, chain_node_id) REFERENCES project_deliverables(project_id, chain_node_id) ON DELETE RESTRICT
);
CREATE INDEX delivery_submissions_node_idx ON delivery_submissions (project_id, chain_node_id, created_at DESC);

CREATE TABLE project_audit_events (
    event_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    project_id UUID NOT NULL REFERENCES projects(project_id) ON DELETE CASCADE,
    actor_user_id UUID REFERENCES app_users(user_id) ON DELETE SET NULL,
    event_type TEXT NOT NULL,
    details JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details) = 'object'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX project_audit_events_project_idx ON project_audit_events (project_id, event_id);

ALTER TABLE bell_deposits ADD COLUMN network TEXT NOT NULL DEFAULT 'testnet';
ALTER TABLE bell_deposits ADD COLUMN contract_id TEXT NOT NULL DEFAULT 'legacy';
ALTER TABLE bell_deposits ADD COLUMN event_id TEXT;
ALTER TABLE bell_deposits ADD COLUMN transaction_hash TEXT;
ALTER TABLE bell_deposits ADD COLUMN verified BOOLEAN NOT NULL DEFAULT false;
UPDATE bell_deposits SET event_id = tx_hash WHERE event_id IS NULL;
ALTER TABLE bell_deposits ALTER COLUMN event_id SET NOT NULL;
ALTER TABLE bell_deposits DROP CONSTRAINT bell_deposits_pkey;
ALTER TABLE bell_deposits ADD PRIMARY KEY (network, contract_id, event_id);
ALTER TABLE bell_deposits DROP CONSTRAINT bell_deposits_status_check;
ALTER TABLE bell_deposits ADD CONSTRAINT bell_deposits_status_check CHECK (status IN ('detected', 'claimed', 'failed', 'review'));

CREATE TABLE relayer_cursors (
    network TEXT NOT NULL,
    contract_id TEXT NOT NULL,
    cursor TEXT,
    latest_ledger BIGINT NOT NULL DEFAULT 0 CHECK (latest_ledger >= 0),
    oldest_ledger BIGINT NOT NULL DEFAULT 0 CHECK (oldest_ledger >= 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (network, contract_id)
);

CREATE TABLE chain_events (
    network TEXT NOT NULL,
    contract_id TEXT NOT NULL,
    event_id TEXT NOT NULL,
    transaction_hash TEXT NOT NULL,
    ledger BIGINT NOT NULL CHECK (ledger > 0),
    event_type TEXT NOT NULL,
    payload JSONB NOT NULL,
    observed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (network, contract_id, event_id)
);
CREATE INDEX chain_events_project_ledger_idx ON chain_events (network, contract_id, ledger);
