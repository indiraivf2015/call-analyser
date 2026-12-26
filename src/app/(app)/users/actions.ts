"use server";

import { and, count, eq, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormResult } from "@/components/form";
import { getDb } from "@/db";
import { sessions, users } from "@/db/schema";
import { allowedUser } from "@/lib/auth";
import { hashPassword, MIN_PASSWORD } from "@/lib/password";

const DENIED = { error: "Only admins can manage users" };
const name = z.string().trim().min(1, "Enter a name").max(100);
const role = z.enum(["admin", "auditor", "viewer"]);
const password = z.string().min(MIN_PASSWORD, `Use at least ${MIN_PASSWORD} characters for the password`).max(200);

export async function addUser(_: FormResult, data: FormData): Promise<FormResult> {
  if (!(await allowedUser("admin"))) return DENIED;
  const input = z
    .object({ name, email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email")), role, password })
    .safeParse(Object.fromEntries(data));
  if (!input.success) return { error: input.error.issues[0]!.message };
  const { password: first, ...rest } = input.data;
  const created = await getDb()
    .insert(users)
    .values({ ...rest, passwordHash: await hashPassword(first), mustChangePassword: true })
    .onConflictDoNothing({ target: users.email })
    .returning({ id: users.id });
  if (created.length === 0) return { error: "Someone already has that email" };
  revalidatePath("/users");
  return { ok: `Added ${rest.name}. Give them the password yourself; they must change it when they sign in.` };
}

export async function updateUser(_: FormResult, data: FormData): Promise<FormResult> {
  const admin = await allowedUser("admin");
  if (!admin) return DENIED;
  const input = z
    .object({ id: z.uuid(), name, role, active: z.enum(["yes", "no"]), password: z.union([z.literal(""), password]) })
    .safeParse(Object.fromEntries(data));
  if (!input.success) return { error: input.error.issues[0]!.message };
  const { id, active, password: next, ...rest } = input.data;
  const isActive = active === "yes";
  if (id === admin.id && (rest.role !== "admin" || !isActive)) return { error: "You cannot remove your own admin access. Ask another admin." };
  if (id === admin.id && next) return { error: "Use Change password in the menu for your own account" };
  const passwordHash = next ? await hashPassword(next) : undefined;

  const error = await getDb().transaction(async (tx) => {
    // Lock, so two admins cannot remove each other at the same moment.
    await tx.execute(sql`lock table ${users} in exclusive mode`);
    if (rest.role !== "admin" || !isActive) {
      const [others] = await tx.select({ n: count() }).from(users).where(and(eq(users.role, "admin"), eq(users.active, true), ne(users.id, id)));
      if (others!.n === 0) return "There must be at least one active admin";
    }
    await tx
      .update(users)
      .set({ ...rest, active: isActive, ...(passwordHash && { passwordHash, mustChangePassword: true, failedLogins: 0, lockedUntil: null }) })
      .where(eq(users.id, id));
    if (!isActive || passwordHash) await tx.delete(sessions).where(eq(sessions.userId, id));
    return null;
  });
  if (error) return { error };
  revalidatePath("/users");
  return { ok: next ? "Saved. Give them the new password; they must change it when they sign in." : "Saved" };
}
