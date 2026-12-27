DROP TABLE entry_details;
--> statement-breakpoint
DROP TABLE entries;
--> statement-breakpoint
CREATE TABLE saves (
  id INTEGER PRIMARY KEY,
  starter TEXT NOT NULL,
  collection_json TEXT NOT NULL,
  deck_json TEXT NOT NULL,
  member_wins INTEGER NOT NULL DEFAULT 0,
  master_wins INTEGER NOT NULL DEFAULT 0,
  total_wins INTEGER NOT NULL DEFAULT 0,
  medal INTEGER NOT NULL DEFAULT 0,
  packs_opened INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
