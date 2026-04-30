// Single source of truth for "who is the current user."
// In SINGLE_USER_MODE the whole multi-tenant pipeline collapses to one fixed id,
// so the app works without Clerk env vars or sign-in. Flip the mode off and add
// Clerk keys to graduate to real multi-user.
//
// We deliberately do NOT import @clerk/nextjs at the top level — that package
// validates its env vars at module-load time, so importing it in single-user
// mode (no Clerk keys set) breaks server-side rendering. The dynamic import
// inside the multi-user branch only runs when we know keys are present.

import { readBoolEnv } from "./runtime-env";

export const SINGLE_USER_ID = "owner";

// Reads at every call so the value is never inlined at build time.
export function isSingleUserMode(): boolean {
  return readBoolEnv("SINGLE_USER_MODE");
}

// Returns the user id, or null if the request is unauthenticated (multi-user mode only).
export async function getUserId(): Promise<string | null> {
  if (isSingleUserMode()) return SINGLE_USER_ID;
  const { auth } = await import("@clerk/nextjs/server");
  const { userId } = await auth();
  return userId;
}

// Throws if not authenticated. Use in API routes and server actions where a
// missing user id is a bug, not a state to render.
export async function requireUserId(): Promise<string> {
  const id = await getUserId();
  if (!id) throw new Error("Not authenticated");
  return id;
}
