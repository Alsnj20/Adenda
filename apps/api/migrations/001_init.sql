CREATE TABLE IF NOT EXISTS projects_meta (
	pid BIGINT PRIMARY KEY,
	name TEXT NOT NULL,
	client TEXT NOT NULL,
	description TEXT NOT NULL DEFAULT '',
	meta_hash TEXT NOT NULL,
	created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
	updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS nodes_meta (
	pid BIGINT NOT NULL REFERENCES projects_meta(pid) ON DELETE CASCADE,
	nid BIGINT NOT NULL,
	title TEXT NOT NULL,
	description TEXT NOT NULL DEFAULT '',
	evidence_uris JSONB NOT NULL DEFAULT '[]'::jsonb,
	meta_hash TEXT NOT NULL,
	PRIMARY KEY (pid, nid)
);

CREATE INDEX IF NOT EXISTS idx_nodes_meta_pid ON nodes_meta (pid);

CREATE TABLE IF NOT EXISTS amendments_meta (
	pid BIGINT NOT NULL REFERENCES projects_meta(pid) ON DELETE CASCADE,
	aid BIGINT NOT NULL,
	title TEXT NOT NULL,
	rationale TEXT NOT NULL DEFAULT '',
	meta_hash TEXT NOT NULL,
	created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
	PRIMARY KEY (pid, aid)
);

CREATE INDEX IF NOT EXISTS idx_amendments_meta_pid ON amendments_meta (pid);

CREATE TABLE IF NOT EXISTS dispute_logs (
	id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
	pid BIGINT NOT NULL,
	nid BIGINT NOT NULL,
	actor TEXT NOT NULL,
	action TEXT NOT NULL CHECK (action IN ('deliver', 'dispute', 'resolve')),
	note TEXT NOT NULL,
	evidence_uri TEXT NOT NULL DEFAULT '',
	evidence_hash TEXT NOT NULL,
	created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
	FOREIGN KEY (pid, nid) REFERENCES nodes_meta(pid, nid) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_dispute_logs_pid_nid_created ON dispute_logs (pid, nid, created_at);
CREATE INDEX IF NOT EXISTS idx_dispute_logs_actor ON dispute_logs (actor);

CREATE TABLE IF NOT EXISTS bell_deposits (
	tx_hash TEXT PRIMARY KEY,
	ledger BIGINT NOT NULL,
	pid BIGINT NOT NULL,
	aid BIGINT NOT NULL,
	mux_id TEXT NOT NULL,
	sender TEXT NOT NULL,
	amount_stroops NUMERIC(39, 0) NOT NULL CHECK (amount_stroops > 0),
	status TEXT NOT NULL DEFAULT 'detected' CHECK (status IN ('detected', 'claimed', 'failed')),
	detected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
	claimed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_bell_deposits_pid_aid_status ON bell_deposits (pid, aid, status);

CREATE TABLE IF NOT EXISTS relayer_cursor (
	key TEXT PRIMARY KEY,
	last_ledger BIGINT NOT NULL,
	updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
