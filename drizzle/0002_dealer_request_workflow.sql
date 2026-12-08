ALTER TABLE dealer_requests ADD COLUMN status TEXT NOT NULL DEFAULT 'new'
  CHECK (status IN ('new', 'contacted', 'closed'));
ALTER TABLE dealer_requests ADD COLUMN internal_note TEXT NOT NULL DEFAULT '';
ALTER TABLE dealer_requests ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS dealer_requests_created_idx ON dealer_requests(created_at DESC, id DESC);
