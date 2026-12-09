-- 006: optional identity-binding wallet on project invitations.
-- Email stays the invite key; wallet is enrichment only (never required,
-- never blocks accept). Payment still goes to the deliverable payee set by
-- the business; the invited wallet only binds identity and pre-fills payee.
ALTER TABLE project_invitations
    ADD COLUMN IF NOT EXISTS wallet TEXT NULL;
