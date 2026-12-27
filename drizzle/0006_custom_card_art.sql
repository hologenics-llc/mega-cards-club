CREATE TABLE custom_art (
  id INTEGER PRIMARY KEY,
  owner_key TEXT NOT NULL,
  card_id TEXT NOT NULL,
  blob_key TEXT NOT NULL,
  fit TEXT NOT NULL DEFAULT 'contain',
  zoom REAL NOT NULL DEFAULT 1,
  pan_x REAL NOT NULL DEFAULT 50,
  pan_y REAL NOT NULL DEFAULT 50,
  byte_size INTEGER NOT NULL DEFAULT 0,
  content_type TEXT NOT NULL DEFAULT 'image/png',
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX custom_art_owner_card_idx ON custom_art (owner_key, card_id);
