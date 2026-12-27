ALTER TABLE saves ADD COLUMN owner_key TEXT NOT NULL DEFAULT 'owner';
--> statement-breakpoint
CREATE UNIQUE INDEX saves_owner_key_idx ON saves (owner_key);
