ALTER TABLE "views" ADD COLUMN "system_key" text;--> statement-breakpoint
CREATE UNIQUE INDEX "views_table_system_key" ON "views" USING btree ("table_id","system_key");