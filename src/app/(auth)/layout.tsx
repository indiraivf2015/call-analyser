import type { ReactNode } from "react";
import { Logo } from "@/components/logo";

const WAVE = [18, 34, 58, 28, 72, 96, 54, 38, 80, 62, 30, 46, 88, 66, 24, 40, 60, 34, 20, 48, 76, 44, 26, 16];

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <main className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <Logo className="text-lg" />
          <div className="mt-10">{children}</div>
        </div>
      </main>
      <aside className="hidden flex-col justify-center bg-side px-16 text-white lg:flex">
        <div className="flex h-24 items-center gap-1.5" aria-hidden>
          {WAVE.map((h, i) => (
            <span key={i} className={`w-1.5 rounded-full ${i % 7 < 4 ? "bg-white" : "bg-white/35"}`} style={{ height: `${h}%` }} />
          ))}
        </div>
        <p className="mt-8 max-w-md text-3xl font-semibold leading-tight tracking-tight">Hear what every call is telling you.</p>
        <p className="mt-3 max-w-md text-white/75">Scores, coaching points and the exact moment behind each one.</p>
      </aside>
    </div>
  );
}
