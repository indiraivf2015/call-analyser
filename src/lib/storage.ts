import { createReadStream, createWriteStream } from "node:fs";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { audioExtension } from "./audio-files";
import { readS3Env } from "./env";

/** Every recording lives under this folder in the bucket. */
export const S3_FOLDER = "Call-Analyser/";
export const UPLOAD_FOLDER = `${S3_FOLDER}Uploaded-audios/`;

const TYPES: Record<string, string> = { ".mp3": "audio/mpeg", ".wav": "audio/wav", ".m4a": "audio/mp4" };
export const contentType = (name: string) => TYPES[audioExtension(name) ?? ""] ?? "application/octet-stream";

/** A call's filePath is an S3 key, or a path on this computer if it has not been copied to S3 yet. */
export const isInS3 = (filePath: string) => filePath.startsWith(S3_FOLDER);
const localPath = (filePath: string) => path.join(/* turbopackIgnore: true */ process.cwd(), filePath);

let cached: { client: S3Client; bucket: string } | undefined;

function s3() {
  if (cached) return cached;
  const env = readS3Env();
  const client = new S3Client({
    region: env.AWS_REGION,
    credentials: { accessKeyId: env.AWS_ACCESS_KEY_ID, secretAccessKey: env.AWS_SECRET_ACCESS_KEY },
    maxAttempts: 4,
    // This machine disables certificate checks globally. Patient audio must not travel that way.
    requestHandler: { httpsAgent: { rejectUnauthorized: true }, connectionTimeout: 10_000 },
  });
  cached = { client, bucket: env.AWS_BUCKET_NAME };
  return cached;
}

const statusOf = (e: unknown) => (e as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode;

/**
 * Copies a file to S3, which checks it against the hash. Never replaces a different file.
 *
 * KMS encryption keeps recordings private even if a bucket allows public reads,
 * because S3 refuses to decrypt for anonymous requests. Do not remove it.
 */
export async function putRecording(file: string, key: string, sha256: string): Promise<void> {
  const { client, bucket } = s3();
  try {
    const saved = await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: await readFile(file),
        ContentType: contentType(key),
        ChecksumSHA256: Buffer.from(sha256, "hex").toString("base64"),
        Metadata: { sha256 },
        ServerSideEncryption: "aws:kms",
        IfNoneMatch: "*",
      }),
    );
    if (saved.ServerSideEncryption !== "aws:kms") throw new Error("S3 did not encrypt the recording with KMS");
  } catch (e) {
    if (statusOf(e) !== 412) throw e;
    const existing = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    if (existing.Metadata?.sha256 !== sha256 || existing.ServerSideEncryption !== "aws:kms") {
      throw new Error("A different file with this name is already in S3");
    }
  }
}

/** Streams part of a recording. Returns null when the file is missing. */
export async function readRecording(
  filePath: string,
  { start, end }: { start: number; end: number },
  signal?: AbortSignal,
): Promise<ReadableStream | null> {
  if (!isInS3(filePath)) {
    const file = localPath(filePath);
    if (!(await stat(file).catch(() => null))) return null;
    return Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream;
  }
  const { client, bucket } = s3();
  try {
    const found = await client.send(new GetObjectCommand({ Bucket: bucket, Key: filePath, Range: `bytes=${start}-${end}` }), {
      abortSignal: signal,
    });
    return found.Body!.transformToWebStream() as ReadableStream;
  } catch (e) {
    if (statusOf(e) === 404) return null;
    throw e;
  }
}

/** Runs work in a private temporary folder that is always emptied afterwards. */
export async function withTempFolder<T>(work: (dir: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "call-analyser-"));
  try {
    return await work(dir);
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}

/** Gives ffmpeg a real file to read, because it needs to jump around in some formats. */
export async function withAudioFile<T>(filePath: string, work: (file: string) => Promise<T>): Promise<T> {
  if (!isInS3(filePath)) return work(localPath(filePath));
  return withTempFolder(async (dir) => {
    const { client, bucket } = s3();
    const file = path.join(dir, `audio${audioExtension(filePath) ?? ""}`);
    const found = await client.send(new GetObjectCommand({ Bucket: bucket, Key: filePath }));
    await pipeline(found.Body as Readable, createWriteStream(file));
    return work(file);
  });
}
