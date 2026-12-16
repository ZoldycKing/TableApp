CREATE TABLE IF NOT EXISTS "app_payment_shops" (
  "app_id" text PRIMARY KEY NOT NULL,
  "workspace_id" text NOT NULL,
  "shop_id" text NOT NULL,
  "secret_cipher" text NOT NULL,
  "secret_hint" text NOT NULL,
  "fiscal_enabled" boolean DEFAULT false NOT NULL,
  "last_check_ok" boolean,
  "last_check_at" timestamp with time zone,
  "connected_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "app_payment_shops" ADD CONSTRAINT "app_payment_shops_app_id_apps_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."apps"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "app_payment_shops" ADD CONSTRAINT "app_payment_shops_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_payment_shops_workspace_idx" ON "app_payment_shops" ("workspace_id");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "app_payments" (
  "id" text PRIMARY KEY NOT NULL,
  "workspace_id" text NOT NULL,
  "app_id" text NOT NULL,
  "table_id" text NOT NULL,
  "row_id" text NOT NULL,
  "amount" integer NOT NULL,
  "charge_amount" integer NOT NULL,
  "currency" text DEFAULT 'RUB' NOT NULL,
  "mode" text DEFAULT 'full' NOT NULL,
  "status" text DEFAULT 'pending' NOT NULL,
  "provider" text DEFAULT 'yookassa' NOT NULL,
  "provider_id" text,
  "confirmation_url" text,
  "description" text,
  "receipt_sent" boolean DEFAULT false NOT NULL,
  "paid_at" timestamp with time zone,
  "provider_at" timestamp with time zone,
  "actor_id" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "app_payments" ADD CONSTRAINT "app_payments_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "app_payments" ADD CONSTRAINT "app_payments_app_id_apps_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."apps"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "app_payments_provider_idx" ON "app_payments" ("provider_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_payments_app_idx" ON "app_payments" ("app_id","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_payments_row_idx" ON "app_payments" ("table_id","row_id");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "domain_events" (
  "id" text PRIMARY KEY NOT NULL,
  "workspace_id" text NOT NULL,
  "type" text NOT NULL,
  "payload" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "processed_at" timestamp with time zone
);--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "domain_events" ADD CONSTRAINT "domain_events_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "domain_events_pending_idx" ON "domain_events" ("workspace_id","processed_at","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "domain_events_type_idx" ON "domain_events" ("type","created_at");
