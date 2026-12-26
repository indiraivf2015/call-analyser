import { count } from "drizzle-orm";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { setup } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { Field } from "@/components/ui";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { MIN_PASSWORD } from "@/lib/password";

export const metadata: Metadata = { title: "Set up" };
export const dynamic = "force-dynamic";

export default async function SetupPage() {
  const [existing] = await getDb().select({ n: count() }).from(users);
  if (existing!.n > 0) redirect("/login");
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Create the admin account</h1>
      <p className="mb-6 mt-1 text-sm text-muted">This is the first account. You can add your team afterwards.</p>
      <ActionForm action={setup} submit="Create account" busy="Creating…">
        <Field label="Your name">
          <input className="field" name="name" autoComplete="name" required autoFocus />
        </Field>
        <Field label="Email">
          <input className="field" name="email" type="email" autoComplete="username" required />
        </Field>
        <Field label="Password" hint={`At least ${MIN_PASSWORD} characters`}>
          <input className="field" name="password" type="password" autoComplete="new-password" minLength={MIN_PASSWORD} required />
        </Field>
        <Field label="Repeat password">
          <input className="field" name="repeat" type="password" autoComplete="new-password" required />
        </Field>
      </ActionForm>
    </>
  );
}
