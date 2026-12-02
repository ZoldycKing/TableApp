-- Keep the default «Все» view as an ordinary table view, drop mine/unpaid tabs.
UPDATE "views" SET "system_key" = NULL WHERE "system_key" = 'all';--> statement-breakpoint
DELETE FROM "views" WHERE "system_key" IS NOT NULL;
