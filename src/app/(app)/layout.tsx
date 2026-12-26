import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { SideNav } from "@/components/side-nav";
import { pageUser } from "@/lib/auth";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await pageUser();
  return (
    <div className="lg:grid lg:grid-cols-[232px_minmax(0,1fr)]">
      <aside className="bg-side px-3 py-3 lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:py-5">
        <Logo className="mb-3 px-3 text-white lg:mb-7" />
        <SideNav name={user.name} role={user.role} />
      </aside>
      <main className="min-w-0 px-4 py-6 sm:px-8 lg:py-8">
        <div className="mx-auto max-w-7xl">{children}</div>
      </main>
    </div>
  );
}
