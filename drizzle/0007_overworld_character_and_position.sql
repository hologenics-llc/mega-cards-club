ALTER TABLE saves ADD COLUMN character TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE saves ADD COLUMN player_name TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE saves ADD COLUMN pos_x INTEGER NOT NULL DEFAULT 4;
--> statement-breakpoint
ALTER TABLE saves ADD COLUMN pos_y INTEGER NOT NULL DEFAULT 13;
--> statement-breakpoint
ALTER TABLE saves ADD COLUMN facing TEXT NOT NULL DEFAULT 'down';
--> statement-breakpoint
ALTER TABLE saves ADD COLUMN flags_json TEXT NOT NULL DEFAULT '{}';
