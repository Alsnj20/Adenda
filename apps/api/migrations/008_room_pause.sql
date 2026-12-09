-- 008: off-chain pause state for rooms. Pause lives in the rooms
-- backend only (no contract change); allowed values are
-- draft -> active <-> paused, plus terminal completed/cancelled.
ALTER TABLE projects DROP CONSTRAINT IF EXISTS projects_status_check;
ALTER TABLE projects ADD CONSTRAINT projects_status_check
    CHECK (status IN ('draft', 'active', 'paused', 'completed', 'cancelled'));
