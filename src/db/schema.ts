import { bigint, boolean, doublePrecision, index, integer, jsonb, pgEnum, pgTable, real, text, timestamp, uuid } from "drizzle-orm/pg-core";
import type { AnalysisResult } from "../lib/analysis-types";

export const callStatus = pgEnum("call_status", ["ready", "invalid"]);

export const calls = pgTable(
  "calls",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Contact ID from the phone system: the part of the filename before the first underscore. */
    externalId: text("external_id"),
    fileName: text("file_name").notNull(),
    /** S3 key under Call-Analyser/, or a path relative to the project root if not copied to S3 yet. */
    filePath: text("file_path").notNull(),
    /** Content hash. Importing the same audio twice is a no-op. */
    sha256: text("sha256").notNull().unique(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    recordedAt: timestamp("recorded_at", { withTimezone: true }),
    durationSec: real("duration_sec"),
    sampleRate: integer("sample_rate"),
    channels: integer("channels"),
    status: callStatus("status").notNull(),
    /** Why the file cannot be used. Set only when status is "invalid". */
    invalidReason: text("invalid_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("calls_recorded_at_idx").on(t.recordedAt),
    index("calls_external_id_idx").on(t.externalId),
  ],
);

export const transcriptStatus = pgEnum("transcript_status", ["processing", "done", "failed"]);

export const transcripts = pgTable("transcripts", {
  callId: uuid("call_id")
    .primaryKey()
    .references(() => calls.id, { onDelete: "cascade" }),
  status: transcriptStatus("status").notNull(),
  model: text("model").notNull(),
  error: text("error"),
  /** Audio seconds sent to the speech model, retries included. Used to track cost. */
  sentSec: real("sent_sec").notNull().default(0),
  /** Which audio channel is the agent. Null when unknown. */
  agentChannel: integer("agent_channel"),
  /** True once a person has checked agentChannel. */
  agentConfirmed: boolean("agent_confirmed").notNull().default(false),
  languages: text("languages").array().notNull().default([]),
  /** GPT's 1-5 rating of how coherent the text reads. It has not heard the audio. */
  readability: integer("readability"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const transcriptSegments = pgTable(
  "transcript_segments",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    callId: uuid("call_id")
      .notNull()
      .references(() => calls.id, { onDelete: "cascade" }),
    channel: integer("channel").notNull(),
    startSec: real("start_sec").notNull(),
    endSec: real("end_sec").notNull(),
    text: text("text").notNull(),
    language: text("language").notNull(),
    /** The speech model was unsure, so the text may be wrong. */
    uncertain: boolean("uncertain").notNull(),
  },
  (t) => [index("transcript_segments_call_idx").on(t.callId, t.startSec)],
);

export const analysisStatus = pgEnum("analysis_status", ["processing", "done", "failed"]);

export const analyses = pgTable("analyses", {
  callId: uuid("call_id")
    .primaryKey()
    .references(() => calls.id, { onDelete: "cascade" }),
  status: analysisStatus("status").notNull(),
  /** Rubric version and model, e.g. "1/gpt-5.4". A different version means the call is scored again. */
  version: text("version").notNull(),
  error: text("error"),
  score: integer("score"),
  /** A possible critical failure was found, so a person must check the call. */
  flagged: boolean("flagged").notNull().default(false),
  result: jsonb("result").$type<AnalysisResult>(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const userRole = pgEnum("user_role", ["admin", "auditor", "viewer"]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** Always stored in lower case. */
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  role: userRole("role").notNull(),
  passwordHash: text("password_hash").notNull(),
  /** Set when an admin chose the password, so the user must pick their own. */
  mustChangePassword: boolean("must_change_password").notNull().default(false),
  active: boolean("active").notNull().default(true),
  failedLogins: integer("failed_logins").notNull().default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  /** SHA-256 of the cookie, so a database leak does not expose live sessions. */
  tokenHash: text("token_hash").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const jobStatus = pgEnum("job_status", ["queued", "transcribing", "scoring", "done", "failed"]);

/** Analysis requested from the app. One row per call, reused on retry. */
export const jobs = pgTable("jobs", {
  callId: uuid("call_id")
    .primaryKey()
    .references(() => calls.id, { onDelete: "cascade" }),
  status: jobStatus("status").notNull(),
  error: text("error"),
  requestedBy: uuid("requested_by").references(() => users.id, { onDelete: "set null" }),
  /** Refreshed while the job is alive. An old time on an unfinished job means the app was stopped. */
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
});

export const usageKind = pgEnum("usage_kind", ["transcription", "check", "scoring"]);

/** One row per paid AI step. Never updated, so repeat runs add up. */
export const usageEvents = pgTable(
  "usage_events",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    callId: uuid("call_id")
      .notNull()
      .references(() => calls.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    kind: usageKind("kind").notNull(),
    model: text("model").notNull(),
    audioSec: real("audio_sec").notNull().default(0),
    inputTokens: integer("input_tokens").notNull().default(0),
    cachedTokens: integer("cached_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    /** At the price on the day. Null when the model's price is not known. */
    costUsd: doublePrecision("cost_usd"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("usage_events_call_idx").on(t.callId), index("usage_events_created_idx").on(t.createdAt)],
);

export type User = typeof users.$inferSelect;
export type Transcript = typeof transcripts.$inferSelect;
export type TranscriptSegment = typeof transcriptSegments.$inferSelect;
export type Call = typeof calls.$inferSelect;
export type NewCall = typeof calls.$inferInsert;
