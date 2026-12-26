import { z } from "zod";

const schema = z
  .object({
    DB_HOST: z.string().min(1),
    DB_PORT: z.coerce.number().int().positive(),
    DB_USERNAME: z.string().min(1),
    DB_PASSWORD: z.string().default(""),
    DB_DATABASE: z.string().min(1),
    DB_SSL: z.enum(["true", "false"]).default("true"),
    DB_SSL_HOST: z.string().optional(),
  })
  .refine((e) => e.DB_SSL === "false" || e.DB_PASSWORD !== "", {
    path: ["DB_PASSWORD"],
    message: "is empty; add it to .env",
  });

export type DbEnv = z.infer<typeof schema>;

export function readDbEnv(source: Record<string, string | undefined> = process.env): DbEnv {
  const result = schema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    throw new Error(`Database settings are incomplete. ${problems.join("; ")}`);
  }
  return result.data;
}

const s3Schema = z.object({
  AWS_ACCESS_KEY_ID: z.string().min(1),
  AWS_SECRET_ACCESS_KEY: z.string().min(1),
  AWS_REGION: z.string().min(1),
  AWS_BUCKET_NAME: z.string().min(1),
});

export function readS3Env(source: Record<string, string | undefined> = process.env) {
  const result = s3Schema.safeParse(source);
  if (!result.success) {
    throw new Error(`S3 settings are missing from .env: ${result.error.issues.map((i) => i.path.join(".")).join(", ")}`);
  }
  return result.data;
}
