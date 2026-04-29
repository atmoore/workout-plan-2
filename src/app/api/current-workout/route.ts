import { getCurrentWorkout } from "@/db/queries";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/db";
import { workoutSessions, setLogs } from "@/db/schema";
import { eq, and } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  const { userId } = await auth();
  if (!userId) return Response.json({ error: "Not authenticated" }, { status: 401 });

  const data = await getCurrentWorkout(userId);

  // Check for active session — scoped to this user.
  const activeSessions = await db
    .select()
    .from(workoutSessions)
    .where(and(eq(workoutSessions.userId, userId), eq(workoutSessions.status, "active")))
    .limit(1);

  let activeSessionInfo = null;
  if (activeSessions[0]) {
    const sets = await db
      .select()
      .from(setLogs)
      .where(eq(setLogs.sessionId, activeSessions[0].id));

    const exerciseNames = [...new Set(sets.map(s => s.exerciseName))];
    activeSessionInfo = {
      id: activeSessions[0].id,
      setsLogged: sets.length,
      exercisesLogged: exerciseNames.length,
      exerciseNames,
    };
  }

  return Response.json({
    name: data?.workout.name ?? "Workout",
    hasActiveSession: !!activeSessionInfo,
    activeSession: activeSessionInfo,
  });
}
