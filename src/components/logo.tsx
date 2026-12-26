export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 font-semibold tracking-tight ${className}`}>
      <svg viewBox="0 0 32 32" className="size-7" aria-hidden>
        <rect width="32" height="32" rx="8" fill="var(--color-brand)" />
        <g stroke="#fff" strokeWidth="2.6" strokeLinecap="round">
          <path d="M8 14v4M13 9v14M18 12v8M23 14.500v3" />
        </g>
      </svg>
      Call Analyser
    </span>
  );
}
