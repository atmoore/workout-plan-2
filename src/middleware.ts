import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

// Public surface: marketing landing, sign-in/up, the icon endpoints.
// Everything else requires auth.
const isPublic = createRouteMatcher([
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/icon",
  "/apple-icon",
  "/favicon.ico",
]);

export default clerkMiddleware(async (auth, req) => {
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
