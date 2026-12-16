CREATE TABLE IF NOT EXISTS "guest_ai_drafts" (
  "id" text PRIMARY KEY NOT NULL,
  "claim_token_hash" text NOT NULL,
  "text" text NOT NULL,
  "file_name" text,
  "file_mime" text,
  "file_content" text,
  "sheet_preview" jsonb,
  "assistant_message" text,
  "assistant_proposal" jsonb,
  "ai_replied" boolean DEFAULT false NOT NULL,
  "created_ip_hash" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "claimed_at" timestamp with time zone,
  "claimed_workspace_id" text,
  "claimed_app_id" text
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "guest_ai_drafts_expires_idx" ON "guest_ai_drafts" ("expires_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "guest_ai_drafts_ip_idx" ON "guest_ai_drafts" ("created_ip_hash","created_at");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "guest_ai_daily" (
  "day_key" text PRIMARY KEY NOT NULL,
  "replies_used" integer DEFAULT 0 NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "guest_ai_ip_hourly" (
  "ip_hash" text NOT NULL,
  "hour_key" text NOT NULL,
  "drafts_created" integer DEFAULT 0 NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "guest_ai_ip_hourly_pk" PRIMARY KEY("ip_hash","hour_key")
);
