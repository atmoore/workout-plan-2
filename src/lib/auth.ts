// Single source of truth for "who is the current user."
// In SINGLE_USER_MODE the whole multi-tenant pipeline collapses to one fixed id,
// so the app works without Clerk env vars or sign-in. Flip the mode off and add
// Clerk keys to graduate to real multi-user.

import { auth as clerkAuth } from "@clerk/nextjs/server";

export const SINGLE_USER_MODE = process.env.SINGLE_USER_MODE === "true";
export const SINGLE_USER_ID = "owner";

// Returns the user id, or null if the request is unauthenticated (multi-user mode only).
export async function getUserId(): Promise<string | null> {
  if (SINGLE_USER_MODE) return SINGLE_USER_ID;
  const { userId } = await clerkAuth();
  return userId;
}

// Throws if not authenticated. Use in API routes and server actions where a
// missing user id is a bug, not a state to render.
export async function requireUserId(): Promise<string> {
  const id = await getUserId();
  if (!id) throw new Error("Not authenticated");
  return id;
}
