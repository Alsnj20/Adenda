CREATE TABLE agreement_acceptances (
    project_id UUID NOT NULL REFERENCES projects(project_id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES app_users(user_id) ON DELETE RESTRICT,
    email TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('business', 'client', 'provider')),
    wallet TEXT,
    agreement_hash TEXT NOT NULL CHECK (agreement_hash ~ '^[0-9a-f]{64}$'),
    accepted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (project_id, user_id, agreement_hash)
);
CREATE INDEX agreement_acceptances_project_idx ON agreement_acceptances (project_id, agreement_hash);
