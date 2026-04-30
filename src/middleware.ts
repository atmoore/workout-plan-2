import { NextRequest, NextResponse } from "next/server";
import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

const isPublic = createRouteMatcher([
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/icon",
  "/apple-icon",
  "/favicon.ico",
]);

// Construction is safe; the wrapper only loads Clerk env vars when invoked.
// In single-user mode we never invoke it.
const clerkHandler = clerkMiddleware(async (auth, req) => {
  if (!isPublic(req)) {
    await auth.protect();
  }
});

export default async function middleware(req: NextRequest, evt: unknown) {
  if (process.env.SINGLE_USER_MODE === "true") {
    return NextResponse.next();
  }
  // The Clerk handler signature accepts (req, evt); cast to satisfy types.
  return (clerkHandler as unknown as (
    req: NextRequest,
    evt: unknown,
  ) => Promise<Response | undefined>)(req, evt);
}

export const config = {
  matcher: [
    "/((?!_next|.*\\..*).*)",
    "/(api|trpc)(.*)",
  ],
};
