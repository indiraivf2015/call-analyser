"use client";

import { UserPlus, X } from "lucide-react";
import { useRef, useState } from "react";
import { addUser, updateUser } from "@/app/(app)/users/actions";
import { ROLES, type Role } from "@/lib/roles";
import { ActionForm } from "./form";
import { Field } from "./ui";

type Person = { id: string; name: string; email: string; role: Role; active: boolean };

export function UserDialog({ person }: { person?: Person }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [opened, setOpened] = useState(0); // a new key clears old messages and typed passwords
  const title = person ? `Manage ${person.name}` : "Add user";
  return (
    <>
      <button
        type="button"
        className={`btn ${person ? "btn-quiet" : "btn-primary"}`}
        onClick={() => {
          setOpened((n) => n + 1);
          dialog.current?.showModal();
        }}
      >
        {person ? "Manage" : <><UserPlus className="size-4" aria-hidden /> Add user</>}
      </button>
      <dialog ref={dialog} aria-label={title} className="m-auto w-full max-w-md rounded-2xl bg-white p-6 text-left text-ink">
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button type="button" aria-label="Close" className="rounded-lg p-1.5 text-muted hover:bg-soft" onClick={() => dialog.current?.close()}>
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <ActionForm key={opened} action={person ? updateUser : addUser} submit={person ? "Save changes" : "Add user"} busy="Saving…">
          {person && <input type="hidden" name="id" value={person.id} />}
          <Field label="Name">
            <input className="field" name="name" defaultValue={person?.name} autoComplete="off" required />
          </Field>
          {!person && (
            <Field label="Email">
              <input className="field" name="email" type="email" autoComplete="off" required />
            </Field>
          )}
          <fieldset className="text-sm">
            <legend className="mb-1 font-medium">Role</legend>
            <div className="space-y-2">
              {(Object.keys(ROLES) as Role[]).map((r) => (
                <label key={r} className="flex cursor-pointer gap-3 rounded-lg border border-line px-3 py-2 has-checked:border-brand has-checked:bg-brand-soft">
                  <input type="radio" name="role" value={r} defaultChecked={r === (person?.role ?? "auditor")} className="accent-brand" />
                  <span>
                    <span className="font-medium">{ROLES[r].label}</span>
                    <span className="block text-muted">{ROLES[r].can}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {person && (
            <Field label="Access">
              <select className="field" name="active" defaultValue={person.active ? "yes" : "no"}>
                <option value="yes">Can sign in</option>
                <option value="no">Blocked</option>
              </select>
            </Field>
          )}
          <Field
            label={person ? "New password" : "First password"}
            hint={person ? "Leave empty to keep the current one. Setting one signs them out." : "At least 10 characters. They must change it when they sign in."}
          >
            <input className="field" name="password" type="password" autoComplete="new-password" required={!person} />
          </Field>
        </ActionForm>
      </dialog>
    </>
  );
}
