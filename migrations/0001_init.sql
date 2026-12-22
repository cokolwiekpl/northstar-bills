CREATE TABLE bills (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX bills_updated ON bills (updated_at);

CREATE TABLE people (
  id TEXT PRIMARY KEY,
  bill_id TEXT NOT NULL REFERENCES bills (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  position INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX people_bill ON people (bill_id);

CREATE TABLE expenses (
  id TEXT PRIMARY KEY,
  bill_id TEXT NOT NULL REFERENCES bills (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('expense', 'transfer')),
  title TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),
  payer_id TEXT NOT NULL,
  participants TEXT NOT NULL, -- JSON array of people.id
  created_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX expenses_bill ON expenses (bill_id);
