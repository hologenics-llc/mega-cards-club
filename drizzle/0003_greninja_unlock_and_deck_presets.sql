ALTER TABLE saves ADD COLUMN greninja_unlocked INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE saves ADD COLUMN presets_json TEXT NOT NULL DEFAULT '{}';
