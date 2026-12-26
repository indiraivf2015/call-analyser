"use client";

import { RotateCw } from "lucide-react";

export default function ErrorPage() {
  return (
    <div className="card mx-auto mt-16 max-w-md p-8 text-center">
      <h1 className="text-lg font-semibold">This page could not load</h1>
      <p className="mt-2 text-sm text-muted">The database tunnel has probably dropped. Reconnect it, then try again. The terminal shows the exact error.</p>
      <button onClick={() => window.location.reload()} className="btn btn-primary mt-5">
        <RotateCw className="size-4" aria-hidden /> Try again
      </button>
    </div>
  );
}
