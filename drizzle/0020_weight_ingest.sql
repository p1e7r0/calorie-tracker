DROP INDEX "api_token_user_unique";--> statement-breakpoint
ALTER TABLE "api_token" ADD COLUMN "scope" text DEFAULT 'shortcut' NOT NULL;--> statement-breakpoint
ALTER TABLE "measurement" ADD COLUMN "source" text DEFAULT 'app' NOT NULL;--> statement-breakpoint
ALTER TABLE "measurement" ADD COLUMN "measured_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "api_token_user_scope_unique" ON "api_token" USING btree ("user_id","scope");--> statement-breakpoint
CREATE UNIQUE INDEX "measurement_source_instant_unique" ON "measurement" USING btree ("user_id","source","measured_at");