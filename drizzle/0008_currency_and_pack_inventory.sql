ALTER TABLE saves ADD COLUMN currency integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE saves ADD COLUMN unopened_packs integer NOT NULL DEFAULT 0;
