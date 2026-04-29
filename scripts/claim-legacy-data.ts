// One-shot: assign all NULL-userId rows (the single-user legacy data) to a
// specific Clerk user ID. Run after you sign up so your existing workout
// history, exercise maxes, prescriptions, and profile follow you to your
// authenticated account.
//
// Usage:
//   CLAIM_USER_ID=user_xxxxx npx tsx scripts/claim-legacy-data.ts

import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { isNull } from "drizzle-orm";
import {
  userProfile,
  workoutSessions,
  exerciseMaxes,
  exercisePrescriptions,
} from "../src/db/schema";

const dbClient = neon(process.env.DATABASE_URL!);
const db = drizzle(dbClient);

async function main() {
  const userId = process.env.CLAIM_USER_ID;
  if (!userId) {
    console.error("Set CLAIM_USER_ID to your Clerk user id (e.g. user_2xxx).");
    process.exit(1);
  }

  console.log(`Claiming all NULL-userId rows for user ${userId}…\n`);

  const profileRes = await db
    .update(userProfile)
    .set({ userId })
    .where(isNull(userProfile.userId))
    .returning();
  console.log(`  user_profile: ${profileRes.length} row(s) claimed`);

  const sessionRes = await db
    .update(workoutSessions)
    .set({ userId })
    .where(isNull(workoutSessions.userId))
    .returning();
  console.log(`  workout_sessions: ${sessionRes.length} row(s) claimed`);

  const maxRes = await db
    .update(exerciseMaxes)
    .set({ userId })
    .where(isNull(exerciseMaxes.userId))
    .returning();
  console.log(`  exercise_maxes: ${maxRes.length} row(s) claimed`);

  const prescRes = await db
    .update(exercisePrescriptions)
    .set({ userId })
    .where(isNull(exercisePrescriptions.userId))
    .returning();
  console.log(`  exercise_prescriptions: ${prescRes.length} row(s) claimed`);

  console.log("\nDone. Sign in and you should see all your prior data.");
}

main().catch((e) => {
  console.error("Claim failed:", e);
  process.exit(1);
});
