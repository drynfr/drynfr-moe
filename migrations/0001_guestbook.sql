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

-- Initial seed notes matching frontend mockData
INSERT OR IGNORE INTO guestbook_entries (id, name, message, message_hash, ip_hash, notified, created_at)
VALUES
  (
    'seed-1',
    'Kurogane',
    'Love the Kyaru theme. Try watching Ping Pong the Animation when you have time!',
    'seed-hash-1',
    'seed-ip',
    0,
    '2026-12-20T14:20:00.000Z'
  ),
  (
    'seed-2',
    'Sora_JP',
    '3:12 by TAKU INOUE & Suisei is still on my playlist too.',
    'seed-hash-2',
    'seed-ip',
    0,
    '2026-12-19T09:15:00.000Z'
  ),
  (
    'seed-3',
    'Rei',
    'Fellow Endfield player, sent you a friend request on Asia server.',
    'seed-hash-3',
    'seed-ip',
    0,
    '2026-12-17T18:40:00.000Z'
  );
