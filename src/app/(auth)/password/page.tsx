import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { changePassword } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { Field } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";
import { MIN_PASSWORD } from "@/lib/password";

export const metadata: Metadata = { title: "Change password" };

export default async function PasswordPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">{user.mustChangePassword ? "Choose your own password" : "Change password"}</h1>
      <p className="mb-6 mt-1 text-sm text-muted">
        {user.mustChangePassword ? "An admin set your current password, so pick one only you know." : `Signed in as ${user.email}`}
      </p>
      <ActionForm action={changePassword} submit="Save password" busy="Saving…">
        <input type="hidden" name="username" autoComplete="username" value={user.email} readOnly />
        <Field label="Current password">
          <input className="field" name="current" type="password" autoComplete="current-password" required autoFocus />
        </Field>
        <Field label="New password" hint={`At least ${MIN_PASSWORD} characters`}>
          <input className="field" name="password" type="password" autoComplete="new-password" minLength={MIN_PASSWORD} required />
        </Field>
        <Field label="Repeat new password">
          <input className="field" name="repeat" type="password" autoComplete="new-password" required />
        </Field>
      </ActionForm>
      {!user.mustChangePassword && (
        <Link href="/" className="mt-4 inline-block text-sm text-brand hover:underline">
          Back to the app
        </Link>
      )}
    </>
  );
}
