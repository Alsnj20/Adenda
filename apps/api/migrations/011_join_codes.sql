ALTER TABLE projects ADD COLUMN IF NOT EXISTS join_code TEXT;
UPDATE projects SET join_code = substr(md5(random()::text || project_id::text), 1, 10) WHERE join_code IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS projects_join_code_unique ON projects (join_code);
