CREATE SEQUENCE room_metadata_pid_seq
    AS BIGINT
    START WITH -1
    INCREMENT BY -1
    MINVALUE -9223372036854775807
    MAXVALUE -1
    NO CYCLE;

ALTER TABLE projects
    ADD COLUMN metadata_pid BIGINT NOT NULL DEFAULT nextval('room_metadata_pid_seq'),
    ADD CONSTRAINT projects_metadata_pid_check CHECK (metadata_pid < 0),
    ADD CONSTRAINT projects_metadata_pid_unique UNIQUE (metadata_pid);
