import { NextResponse, type NextRequest } from "next/server";
import { isLocalHost } from "./lib/local";

/** No login yet, so refuse any hostname but this machine's. This blocks DNS rebinding by other sites. */
export function proxy(request: NextRequest) {
  if (isLocalHost(request.headers.get("host") ?? "")) return NextResponse.next();
  return new NextResponse("This app is only available on this computer", { status: 403 });
}

// The upload route does its own check. Next.js buffers bodies that pass through here, which would break large files.
export const config = { matcher: ["/((?!api/calls/upload).*)"] };
