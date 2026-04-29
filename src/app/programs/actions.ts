"use server";

import { switchProgram } from "@/db/queries";
import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { workoutSessions } from "@/db/schema";
import { and, eq } from "drizzle-orm";

export async function switchProgramAction(programId: number) {
  const { userId } = await auth();
  if (!userId) throw new Error("Not authenticated");

  // Mark any active sessions as skipped before switching — scoped to this user.
  await db
    .update(workoutSessions)
    .set({ status: "skipped" })
    .where(and(eq(workoutSessions.userId, userId), eq(workoutSessions.status, "active")));

  await switchProgram(userId, programId);
  revalidatePath("/");
  revalidatePath("/programs");
}
