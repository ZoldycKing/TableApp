CREATE TABLE IF NOT EXISTS "app_notification_channels" (
	"app_id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"email_enabled" boolean DEFAULT false NOT NULL,
	"telegram_enabled" boolean DEFAULT false NOT NULL,
	"telegram_bot_token_cipher" text,
	"telegram_bot_token_hint" text,
	"telegram_chat_id" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "app_notification_recipes" (
	"id" text PRIMARY KEY NOT NULL,
	"app_id" text NOT NULL,
	"workspace_id" text NOT NULL,
	"kind" text NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"channel" text DEFAULT 'email' NOT NULL,
	"params" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"template" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "app_notification_deliveries" (
	"id" text PRIMARY KEY NOT NULL,
	"app_id" text NOT NULL,
	"workspace_id" text NOT NULL,
	"recipe_id" text,
	"channel" text NOT NULL,
	"status" text NOT NULL,
	"error" text,
	"recipient_hint" text,
	"preview" text,
	"idempotency_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "app_notification_jobs" (
	"id" text PRIMARY KEY NOT NULL,
	"app_id" text NOT NULL,
	"workspace_id" text NOT NULL,
	"recipe_id" text NOT NULL,
	"event_type" text NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"ready_at" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"idempotency_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "app_notification_channels" ADD CONSTRAINT "app_notification_channels_app_id_apps_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."apps"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app_notification_channels" ADD CONSTRAINT "app_notification_channels_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app_notification_recipes" ADD CONSTRAINT "app_notification_recipes_app_id_apps_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."apps"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app_notification_recipes" ADD CONSTRAINT "app_notification_recipes_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app_notification_deliveries" ADD CONSTRAINT "app_notification_deliveries_app_id_apps_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."apps"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app_notification_deliveries" ADD CONSTRAINT "app_notification_deliveries_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app_notification_deliveries" ADD CONSTRAINT "app_notification_deliveries_recipe_id_app_notification_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."app_notification_recipes"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app_notification_jobs" ADD CONSTRAINT "app_notification_jobs_app_id_apps_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."apps"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app_notification_jobs" ADD CONSTRAINT "app_notification_jobs_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app_notification_jobs" ADD CONSTRAINT "app_notification_jobs_recipe_id_app_notification_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."app_notification_recipes"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_notification_channels_workspace_idx" ON "app_notification_channels" USING btree ("workspace_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "app_notification_recipes_kind_key" ON "app_notification_recipes" USING btree ("app_id","kind");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_notification_recipes_app_idx" ON "app_notification_recipes" USING btree ("app_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "app_notification_deliveries_idem_key" ON "app_notification_deliveries" USING btree ("idempotency_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_notification_deliveries_app_idx" ON "app_notification_deliveries" USING btree ("app_id","created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "app_notification_jobs_idem_key" ON "app_notification_jobs" USING btree ("idempotency_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_notification_jobs_ready_idx" ON "app_notification_jobs" USING btree ("status","ready_at");
