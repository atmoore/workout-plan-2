import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

// Public surface in multi-user mode: marketing landing, sign-in/up, icon endpoints.
const isPublic = createRouteMatcher([
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/icon",
  "/apple-icon",
  "/favicon.ico",
]);

export default clerkMiddleware(async (auth, req) => {
  // Single-user mode: skip auth entirely. Every request runs as SINGLE_USER_ID.
  if (process.env.SINGLE_USER_MODE === "true") return;
  if (!isPublic(req)) {
    await auth.protect();
  }
});

export const config = {
  matcher: [
    // Skip Next.js internals and static files
    "/((?!_next|.*\\..*).*)",
    "/(api|trpc)(.*)",
  ],
};
