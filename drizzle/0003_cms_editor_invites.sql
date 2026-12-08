CREATE TABLE cms_editor_invites (
  id TEXT PRIMARY KEY NOT NULL,
  token_hash TEXT UNIQUE NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  accepted_user_id TEXT,
  accepted_email TEXT,
  accepted_at TEXT,
  revoked_at TEXT
);

CREATE INDEX cms_editor_invites_member_idx
  ON cms_editor_invites (accepted_user_id) WHERE revoked_at IS NULL;
