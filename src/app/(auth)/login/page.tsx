import { count } from "drizzle-orm";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { login } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { Field, Notice } from "@/components/ui";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { safeMessage } from "@/lib/errors";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const state = await Promise.all([getCurrentUser(), getDb().select({ n: count() }).from(users)]).catch((e: unknown) => {
    console.error("Sign-in page could not reach the database:", safeMessage(e));
    return null;
  });
  if (state?.[0]) redirect("/");
  if (state && state[1][0]!.n === 0) redirect("/setup");
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Use the account your admin gave you.</p>
      {!state && (
        <div className="mb-4">
          <Notice tone="bad">The database is not reachable. Check that the tunnel is connected, then reload.</Notice>
        </div>
      )}
      <ActionForm action={login} submit="Sign in" busy="Signing in…">
        <Field label="Email">
          <input className="field" name="email" type="email" autoComplete="username" required autoFocus />
        </Field>
        <Field label="Password">
          <input className="field" name="password" type="password" autoComplete="current-password" required />
        </Field>
      </ActionForm>
      <p className="mt-6 text-sm text-muted">Forgotten your password? Ask an admin to set a new one.</p>
    </>
  );
}
