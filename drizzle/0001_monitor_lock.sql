CREATE TABLE IF NOT EXISTS wallet_monitor_lock (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  locked_until INTEGER NOT NULL DEFAULT 0
);

INSERT OR IGNORE INTO wallet_monitor_lock (id, locked_until) VALUES (1, 0);

CREATE TABLE IF NOT EXISTS wallet_monitor_transactions (
  wallet TEXT NOT NULL,
  hash TEXT NOT NULL,
  height INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  lease_until INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0,
  discovered_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  notified_at TEXT,
  PRIMARY KEY (wallet, hash)
);

CREATE INDEX IF NOT EXISTS wallet_monitor_transactions_status_idx
  ON wallet_monitor_transactions (status, lease_until);
