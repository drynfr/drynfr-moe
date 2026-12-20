-- Migration 0001: Guestbook persistent schema (Cloudflare D1 / SQLite)
CREATE TABLE IF NOT EXISTS guestbook_entries (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(name) >= 1 AND length(name) <= 50),
  message TEXT NOT NULL CHECK (length(message) >= 1 AND length(message) <= 500),
  message_hash TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  notified INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_guestbook_created_at
  ON guestbook_entries (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_guestbook_message_hash
  ON guestbook_entries (message_hash);

CREATE INDEX IF NOT EXISTS idx_guestbook_ip_hash_created
  ON guestbook_entries (ip_hash, created_at DESC);
