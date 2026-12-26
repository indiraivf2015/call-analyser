import OpenAI from "openai";

let client: OpenAI | undefined;

export function getOpenAI(): OpenAI {
  if (client) return client;
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY is empty; add it to .env");
  // This machine disables certificate checks globally. Patient audio must not travel that way.
  delete process.env.NODE_TLS_REJECT_UNAUTHORIZED;
  client = new OpenAI({ apiKey, maxRetries: 5, timeout: 120_000 });
  return client;
}
