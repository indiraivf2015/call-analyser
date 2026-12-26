"use client";

import { startTransition, useActionState, type ReactNode } from "react";
import { Notice } from "./ui";

export type FormResult = { error?: string; ok?: string } | null;
type Action = (previous: FormResult, data: FormData) => Promise<FormResult>;

/** Form that shows the server's answer and blocks double submits. Typed values are kept after an error. */
export function ActionForm({ action, submit, busy, children }: { action: Action; submit: string; busy: string; children: ReactNode }) {
  const [result, run, pending] = useActionState(action, null);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => run(data));
      }}
      className="space-y-4"
    >
      {children}
      {result?.error && <Notice tone="bad">{result.error}</Notice>}
      {result?.ok && <Notice tone="good">{result.ok}</Notice>}
      <button disabled={pending} className="btn btn-primary w-full">
        {pending ? busy : submit}
      </button>
    </form>
  );
}
