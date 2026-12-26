import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "@/db";
import { sessions, users } from "@/db/schema";
import { isPublicHost } from "./local";
import { hashPassword, verifyPassword } from "./password";
import { hasRole, type Role } from "./roles";

const COOKIE = "call_analyser_session";
const SESSION_MS = 12 * 60 * 60 * 1000;
const MAX_FAILED = 5;
const LOCK_MS = 15 * 60 * 1000;

const sha256 = (token: string) => createHash("sha256").update(token).digest("hex");

export type CurrentUser = { id: string; name: string; email: string; role: Role; mustChangePassword: boolean };

/** The signed-in user, or null. Read from the database every request, so disabling someone works at once. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [user] = await getDb()
    .select({ id: users.id, name: users.name, email: users.email, role: users.role, mustChangePassword: users.mustChangePassword })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, sha256(token)), gt(sessions.expiresAt, new Date()), eq(users.active, true)));
  return user ?? null;
});

/** For pages: sends people to the right place when they may not see this one. */
export async function pageUser(needed: Role = "viewer"): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword) redirect("/password");
  if (!hasRole(user.role, needed)) redirect("/");
  return user;
}

/** For server actions and API routes, which can be called without opening the page. Null means refuse. */
export async function allowedUser(needed: Role): Promise<CurrentUser | null> {
  const user = await getCurrentUser();
  return user && !user.mustChangePassword && hasRole(user.role, needed) ? user : null;
}

export async function actionUser(needed: Role): Promise<CurrentUser> {
  const user = await allowedUser(needed);
  if (!user) throw new Error("You are not allowed to do this. Sign in again or ask an admin.");
  return user;
}

export async function startSession(userId: string): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_MS);
  const db = getDb();
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  await db.insert(sessions).values({ tokenHash: sha256(token), userId, expiresAt });
  // HTTPS-only on our domain. It would block sign-in on plain http://127.0.0.1.
  const secure = isPublicHost((await headers()).get("host") ?? "");
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure, sameSite: "lax", path: "/", expires: expiresAt });
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await getDb().delete(sessions).where(eq(sessions.tokenHash, sha256(token)));
  jar.delete(COOKIE);
}

let decoy: Promise<string> | undefined;

/** Returns the user ID when the email and password match and the account is usable. */
export async function checkLogin(email: string, password: string): Promise<string | null> {
  const db = getDb();
  const [user] = await db.select().from(users).where(eq(users.email, email.trim().toLowerCase()));
  // Do the same work for unknown emails, so timing does not reveal who has an account.
  const matches = await verifyPassword(password, user?.passwordHash ?? (await (decoy ??= hashPassword("decoy"))));
  if (!user || !user.active || (user.lockedUntil && user.lockedUntil > new Date())) return null;
  if (!matches) {
    await db
      .update(users)
      .set({
        failedLogins: sql`case when ${users.failedLogins} + 1 >= ${MAX_FAILED} then 0 else ${users.failedLogins} + 1 end`,
        lockedUntil: sql`case when ${users.failedLogins} + 1 >= ${MAX_FAILED} then ${new Date(Date.now() + LOCK_MS)}::timestamptz else null end`,
      })
      .where(eq(users.id, user.id));
    return null;
  }
  await db.update(users).set({ failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() }).where(eq(users.id, user.id));
  return user.id;
}
