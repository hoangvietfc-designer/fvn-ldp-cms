CREATE TABLE dealer_requests (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  region TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE cms_entries (
  id TEXT PRIMARY KEY NOT NULL,
  draft TEXT NOT NULL,
  published TEXT,
  hidden INTEGER NOT NULL DEFAULT 0 CHECK (hidden IN (0, 1)),
  revision INTEGER NOT NULL,
  published_at TEXT,
  updated_at TEXT NOT NULL
);
ALTER TABLE dealer_requests ADD COLUMN status TEXT NOT NULL DEFAULT 'new'
  CHECK (status IN ('new', 'contacted', 'closed'));
ALTER TABLE dealer_requests ADD COLUMN internal_note TEXT NOT NULL DEFAULT '';
ALTER TABLE dealer_requests ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS dealer_requests_created_idx ON dealer_requests(created_at DESC, id DESC);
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
CREATE TABLE IF NOT EXISTS cms_accounts (
  id TEXT PRIMARY KEY NOT NULL,
  username TEXT NOT NULL UNIQUE,
  password_salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT TRUE,
  session_version INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE owner_config (id INTEGER PRIMARY KEY CHECK(id=1), username TEXT NOT NULL, email TEXT NOT NULL, salt TEXT NOT NULL, verifier TEXT NOT NULL); CREATE TABLE media_manifest(id TEXT PRIMARY KEY, sha TEXT NOT NULL,size INTEGER NOT NULL);
