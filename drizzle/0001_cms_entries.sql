CREATE TABLE cms_entries (
  id TEXT PRIMARY KEY NOT NULL,
  draft TEXT NOT NULL,
  published TEXT,
  hidden INTEGER NOT NULL DEFAULT 0 CHECK (hidden IN (0, 1)),
  revision INTEGER NOT NULL,
  published_at TEXT,
  updated_at TEXT NOT NULL
);
