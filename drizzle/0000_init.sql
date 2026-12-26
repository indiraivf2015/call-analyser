CREATE TYPE "public"."call_status" AS ENUM('ready', 'invalid');--> statement-breakpoint
CREATE TABLE "calls" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"external_id" text,
	"file_name" text NOT NULL,
	"file_path" text NOT NULL,
	"sha256" text NOT NULL,
	"size_bytes" bigint NOT NULL,
	"recorded_at" timestamp with time zone,
	"duration_sec" real,
	"sample_rate" integer,
	"channels" integer,
	"status" "call_status" NOT NULL,
	"invalid_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "calls_sha256_unique" UNIQUE("sha256")
);
--> statement-breakpoint
CREATE INDEX "calls_recorded_at_idx" ON "calls" USING btree ("recorded_at");--> statement-breakpoint
CREATE INDEX "calls_external_id_idx" ON "calls" USING btree ("external_id");