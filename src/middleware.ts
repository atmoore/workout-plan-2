import { NextResponse, type NextRequest } from "next/server";

// Single-user mode: no auth gate needed.
// In multi-user mode (SINGLE_USER_MODE != "true"), we'd hand off to Clerk.
// Page-level redirects in /, /chat, /programs, /progress, /settings already
// enforce sign-in via getUserId() — middleware here just needs to not break.

export default function middleware(_req: NextRequest) {
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next|.*\\..*).*)",
    "/(api|trpc)(.*)",
  ],
};
