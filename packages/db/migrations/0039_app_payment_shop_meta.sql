ALTER TABLE "app_payment_shops" ADD COLUMN IF NOT EXISTS "key_mode" text DEFAULT 'unknown' NOT NULL;--> statement-breakpoint
ALTER TABLE "app_payment_shops" ADD COLUMN IF NOT EXISTS "last_webhook_at" timestamp with time zone;
