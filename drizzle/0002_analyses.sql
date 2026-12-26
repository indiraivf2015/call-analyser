CREATE TYPE "public"."analysis_status" AS ENUM('processing', 'done', 'failed');--> statement-breakpoint
CREATE TABLE "analyses" (
	"call_id" uuid PRIMARY KEY NOT NULL,
	"status" "analysis_status" NOT NULL,
	"version" text NOT NULL,
	"error" text,
	"score" integer,
	"flagged" boolean DEFAULT false NOT NULL,
	"result" jsonb,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "analyses" ADD CONSTRAINT "analyses_call_id_calls_id_fk" FOREIGN KEY ("call_id") REFERENCES "public"."calls"("id") ON DELETE cascade ON UPDATE no action;