CREATE TABLE "ai_providers" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"kind" text NOT NULL,
	"label" text NOT NULL,
	"model" text NOT NULL,
	"base_url" text,
	"api_key_cipher" text NOT NULL,
	"api_key_hint" text NOT NULL,
	"risk_accepted_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_usage_periods" (
	"workspace_id" text NOT NULL,
	"period_key" text NOT NULL,
	"requests_used" integer DEFAULT 0 NOT NULL,
	"tokens_used" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_usage_periods_pk" PRIMARY KEY("workspace_id","period_key")
);
--> statement-breakpoint
CREATE TABLE "workspace_ai_settings" (
	"workspace_id" text PRIMARY KEY NOT NULL,
	"source" text DEFAULT 'builtin' NOT NULL,
	"active_provider_id" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ai_providers" ADD CONSTRAINT "ai_providers_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_usage_periods" ADD CONSTRAINT "ai_usage_periods_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_ai_settings" ADD CONSTRAINT "workspace_ai_settings_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_ai_settings" ADD CONSTRAINT "workspace_ai_settings_active_provider_id_ai_providers_id_fk" FOREIGN KEY ("active_provider_id") REFERENCES "public"."ai_providers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_providers_workspace_idx" ON "ai_providers" USING btree ("workspace_id","created_at");--> statement-breakpoint
CREATE INDEX "ai_usage_periods_workspace_idx" ON "ai_usage_periods" USING btree ("workspace_id");