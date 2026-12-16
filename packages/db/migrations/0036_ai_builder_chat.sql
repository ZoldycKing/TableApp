CREATE TABLE "ai_builder_messages" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"app_id" text NOT NULL,
	"role" text NOT NULL,
	"content" text NOT NULL,
	"proposal" jsonb,
	"proposal_status" text DEFAULT 'none' NOT NULL,
	"sequence" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ai_builder_messages" ADD CONSTRAINT "ai_builder_messages_owned_app_fk" FOREIGN KEY ("workspace_id","app_id") REFERENCES "public"."apps"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ai_builder_messages_app_seq_key" ON "ai_builder_messages" USING btree ("app_id","sequence");--> statement-breakpoint
CREATE INDEX "ai_builder_messages_app_idx" ON "ai_builder_messages" USING btree ("app_id","sequence");