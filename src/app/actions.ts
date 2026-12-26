"use server";

import { count, eq, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormResult } from "@/components/form";
import { getDb } from "@/db";
import { sessions, users } from "@/db/schema";
import { checkLogin, endSession, getCurrentUser, startSession } from "@/lib/auth";
import { safeMessage } from "@/lib/errors";
import { hashPassword, MIN_PASSWORD, verifyPassword } from "@/lib/password";

const text = (data: FormData, name: string) => String(data.get(name) ?? "");

export async function login(_: FormResult, data: FormData): Promise<FormResult> {
  let userId: string | null;
  try {
    userId = await checkLogin(text(data, "email"), text(data, "password"));
    if (userId) await startSession(userId);
  } catch (e) {
    console.error("Sign-in failed:", safeMessage(e));
    return { error: "Could not reach the database. Check that the tunnel is connected, then try again." };
  }
  if (!userId) return { error: "That email and password do not match an active account. Five wrong tries lock it for 15 minutes." };
  redirect("/");
}

export async function logout() {
  await endSession();
  redirect("/login");
}

/** Creates the first admin. Works only while there are no users at all. */
export async function setup(_: FormResult, data: FormData): Promise<FormResult> {
  const input = z
    .object({
      name: z.string().trim().min(1, "Enter your name").max(100),
      email: z.email("Enter a valid email").transform((e) => e.toLowerCase()),
      password: z.string().min(MIN_PASSWORD, `Use at least ${MIN_PASSWORD} characters`).max(200),
    })
    .safeParse({ name: text(data, "name"), email: text(data, "email").trim(), password: text(data, "password") });
  if (!input.success) return { error: input.error.issues[0]!.message };
  if (input.data.password !== text(data, "repeat")) return { error: "The two passwords are different" };

  const { name, email, password } = input.data;
  const passwordHash = await hashPassword(password);
  const id = await getDb().transaction(async (tx) => {
    // Lock, so two people submitting together cannot both become the first admin.
    await tx.execute(sql`lock table ${users} in exclusive mode`);
    const [existing] = await tx.select({ n: count() }).from(users);
    if (existing!.n > 0) return null;
    const [created] = await tx.insert(users).values({ name, email, passwordHash, role: "admin" }).returning({ id: users.id });
    return created!.id;
  });
  if (!id) return { error: "Setup is already done. Go to the sign-in page." };
  await startSession(id);
  redirect("/");
}

export async function changePassword(_: FormResult, data: FormData): Promise<FormResult> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const next = text(data, "password");
  if (next.length < MIN_PASSWORD || next.length > 200) return { error: `Use at least ${MIN_PASSWORD} characters` };
  if (next !== text(data, "repeat")) return { error: "The two new passwords are different" };
  const db = getDb();
  const [row] = await db.select().from(users).where(eq(users.id, user.id));
  if (!row || !(await verifyPassword(text(data, "current"), row.passwordHash))) return { error: "The current password is wrong" };
  if (next === text(data, "current")) return { error: "Choose a password different from the current one" };
  await db.update(users).set({ passwordHash: await hashPassword(next), mustChangePassword: false }).where(eq(users.id, user.id));
  // Sign out everywhere, then start again here.
  await db.delete(sessions).where(eq(sessions.userId, user.id));
  await startSession(user.id);
  redirect("/");
}
