import { asc } from "drizzle-orm";
import type { Metadata } from "next";
import { Badge, PageHeader } from "@/components/ui";
import { UserDialog } from "@/components/user-dialog";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { pageUser } from "@/lib/auth";
import { formatIst } from "@/lib/format";
import { ROLES } from "@/lib/roles";

export const metadata: Metadata = { title: "Users" };

export default async function UsersPage() {
  const me = await pageUser("admin");
  // Never select the password hash into a page.
  const people = await getDb()
    .select({ id: users.id, name: users.name, email: users.email, role: users.role, active: users.active, lockedUntil: users.lockedUntil, lastLoginAt: users.lastLoginAt })
    .from(users)
    .orderBy(asc(users.name));
  return (
    <>
      <PageHeader title="Users" note="Who can sign in, and what they can do">
        <UserDialog />
      </PageHeader>
      <section className="card relative overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-line">
            <tr>
              <th className="th">Name</th>
              <th className="th">Role</th>
              <th className="th">Access</th>
              <th className="th">Last signed in</th>
              <th className="th">
                <span className="sr-only">Action</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {people.map(({ lockedUntil, lastLoginAt, ...p }) => (
              <tr key={p.id}>
                <td className="td">
                  <span className="font-medium">{p.name}</span> {p.id === me.id && <span className="text-muted">(you)</span>}
                  <span className="block text-muted">{p.email}</span>
                </td>
                <td className="td">
                  {ROLES[p.role].label}
                  <span className="block text-muted">{ROLES[p.role].can}</span>
                </td>
                <td className="td">
                  {!p.active ? <Badge tone="bad">Blocked</Badge> : lockedUntil && lockedUntil > new Date() ? <Badge tone="warn">Locked for now</Badge> : <Badge tone="good">Active</Badge>}
                </td>
                <td className="td whitespace-nowrap text-muted">{lastLoginAt ? formatIst(lastLoginAt) : "Never"}</td>
                <td className="td text-right">
                  <UserDialog person={p} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
