CREATE TYPE "public"."transcript_status" AS ENUM('processing', 'done', 'failed');--> statement-breakpoint
CREATE TABLE "transcript_segments" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "transcript_segments_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"call_id" uuid NOT NULL,
	"channel" integer NOT NULL,
	"start_sec" real NOT NULL,
	"end_sec" real NOT NULL,
	"text" text NOT NULL,
	"language" text NOT NULL,
	"uncertain" boolean NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transcripts" (
	"call_id" uuid PRIMARY KEY NOT NULL,
	"status" "transcript_status" NOT NULL,
	"model" text NOT NULL,
	"error" text,
	"sent_sec" real DEFAULT 0 NOT NULL,
	"agent_channel" integer,
	"agent_confirmed" boolean DEFAULT false NOT NULL,
	"languages" text[] DEFAULT '{}' NOT NULL,
	"readability" integer,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "transcript_segments" ADD CONSTRAINT "transcript_segments_call_id_calls_id_fk" FOREIGN KEY ("call_id") REFERENCES "public"."calls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transcripts" ADD CONSTRAINT "transcripts_call_id_calls_id_fk" FOREIGN KEY ("call_id") REFERENCES "public"."calls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "transcript_segments_call_idx" ON "transcript_segments" USING btree ("call_id","start_sec");