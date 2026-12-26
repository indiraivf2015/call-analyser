import { NextResponse, type NextRequest } from "next/server";
import { isLocalHost, isPublicHost } from "./lib/local";

/** Refuse any hostname but this machine's and our own domain. This blocks DNS rebinding by other sites. */
export function proxy(request: NextRequest) {
  const host = request.headers.get("host") ?? "";
  if (isLocalHost(host) || isPublicHost(host)) return NextResponse.next();
  return new NextResponse("This app is not available on this address", { status: 403 });
}

// The upload route does its own check. Next.js buffers bodies that pass through here, which would break large files.
export const config = { matcher: ["/((?!api/calls/upload).*)"] };
