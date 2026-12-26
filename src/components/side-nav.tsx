"use client";

import { AudioLines, KeyRound, LayoutDashboard, LogOut, Users, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout } from "@/app/actions";
import { ROLES, type Role } from "@/lib/roles";

const LINKS = [
  { href: "/", label: "Overview", icon: LayoutDashboard, admin: false },
  { href: "/calls", label: "Calls", icon: AudioLines, admin: false },
  { href: "/costs", label: "Costs", icon: Wallet, admin: true },
  { href: "/users", label: "Users", icon: Users, admin: true },
];

export function SideNav({ name, role }: { name: string; role: Role }) {
  const path = usePathname();
  const item = "flex items-center gap-3 rounded-lg px-3 py-2 text-sm";
  return (
    <div className="flex flex-wrap items-center gap-1 lg:h-full lg:flex-col lg:flex-nowrap lg:items-stretch">
      <nav className="flex flex-wrap gap-1 lg:flex-col">
        {LINKS.filter((l) => role === "admin" || !l.admin).map(({ href, label, icon: Icon }) => {
          const here = href === "/" ? path === "/" : path.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={here ? "page" : undefined}
              className={`${item} ${here ? "bg-white/15 font-medium text-white" : "text-white/75 hover:bg-white/10 hover:text-white"}`}
            >
              <Icon className="size-4.5" aria-hidden />
              {label}
            </Link>
          );
        })}
      </nav>
      <div className="ml-auto flex items-center gap-1 lg:ml-0 lg:mt-auto lg:flex-col lg:items-stretch lg:border-t lg:border-white/15 lg:pt-4">
        <p className="hidden px-3 pb-2 text-sm lg:block">
          <span className="block truncate font-medium text-white">{name}</span>
          <span className="text-white/65">{ROLES[role].label}</span>
        </p>
        <Link href="/password" className={`${item} text-white/75 hover:bg-white/10 hover:text-white`}>
          <KeyRound className="size-4.5" aria-hidden />
          <span className="hidden lg:inline">Change password</span>
          <span className="sr-only lg:hidden">Change password</span>
        </Link>
        <form action={logout}>
          <button className={`${item} w-full text-white/75 hover:bg-white/10 hover:text-white`}>
            <LogOut className="size-4.5" aria-hidden />
            Sign out
          </button>
        </form>
      </div>
    </div>
  );
}
