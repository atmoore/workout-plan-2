import { db } from "../index";
import { exerciseMaxes, setLogs, workoutSessions } from "../schema";
import { eq, desc, and, sql } from "drizzle-orm";

export async function getExerciseMaxes(userId: string) {
  return db
    .select()
    .from(exerciseMaxes)
    .where(eq(exerciseMaxes.userId, userId))
    .orderBy(desc(exerciseMaxes.updatedAt));
}

export async function getExerciseProgressData(userId: string, exerciseName: string) {
  const logs = await db
    .select({
      date: workoutSessions.date,
      weight: setLogs.weight,
      reps: setLogs.reps,
    })
    .from(setLogs)
    .innerJoin(workoutSessions, eq(setLogs.sessionId, workoutSessions.id))
    .where(
      and(
        eq(workoutSessions.userId, userId),
        eq(setLogs.exerciseName, exerciseName),
      ),
    )
    .orderBy(workoutSessions.date);

  // Group by date, take max weight per date
  const byDate = new Map<string, number>();
  for (const log of logs) {
    const date = log.date ?? "";
    const weight = Number(log.weight) || 0;
    if (!byDate.has(date) || weight > byDate.get(date)!) {
      byDate.set(date, weight);
    }
  }

  return Array.from(byDate.entries()).map(([date, weight]) => ({ date, weight }));
}

export async function getTopExercises(userId: string, limit: number = 8) {
  const result = await db
    .select({ exerciseName: setLogs.exerciseName })
    .from(setLogs)
    .innerJoin(workoutSessions, eq(setLogs.sessionId, workoutSessions.id))
    .where(eq(workoutSessions.userId, userId))
    .groupBy(setLogs.exerciseName)
    .orderBy(desc(sql`count(*)`))
    .limit(limit);

  return result.map(r => r.exerciseName).filter(Boolean) as string[];
}

export async function getWeeklyInsights(userId: string) {
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const dateStr = sevenDaysAgo.toISOString().split("T")[0];

  const [result] = await db
    .select({
      workouts: sql<number>`count(distinct ${workoutSessions.id})`,
      totalSets: sql<number>`count(${setLogs.id})`,
      totalVolume: sql<number>`coalesce(sum(cast(${setLogs.weight} as numeric) * ${setLogs.reps}), 0)`,
      totalMinutes: sql<number>`coalesce(sum(distinct ${workoutSessions.durationMinutes}), 0)`,
      uniqueExercises: sql<number>`count(distinct ${setLogs.exerciseName})`,
    })
    .from(workoutSessions)
    .leftJoin(setLogs, eq(setLogs.sessionId, workoutSessions.id))
    .where(
      and(
        eq(workoutSessions.userId, userId),
        eq(workoutSessions.status, "completed"),
        sql`${workoutSessions.date} >= ${dateStr}`,
      ),
    );

  return {
    workouts: Number(result?.workouts) || 0,
    totalSets: Number(result?.totalSets) || 0,
    totalVolume: Number(result?.totalVolume) || 0,
    totalMinutes: Number(result?.totalMinutes) || 0,
    uniqueExercises: Number(result?.uniqueExercises) || 0,
  };
}

// Compact one-line-per-exercise summary for every lift the user has ever logged.
// Used so the chat assistant has weight context for any exercise the user mentions —
// not just today's prescribed list. Bounded by `limit` (most-recently-touched first).
// `excludeDate` filters out an in-progress day so prompt-caching stays valid through the workout.
export async function getAllExerciseBaselines(userId: string, limit: number = 40, excludeDate?: string) {
  const whereClause = excludeDate
    ? and(
        eq(workoutSessions.userId, userId),
        sql`${setLogs.exerciseName} IS NOT NULL`,
        sql`${workoutSessions.date} < ${excludeDate}`,
      )
    : and(
        eq(workoutSessions.userId, userId),
        sql`${setLogs.exerciseName} IS NOT NULL`,
      );
  const rows = await db
    .select({
      date: workoutSessions.date,
      sessionId: setLogs.sessionId,
      exerciseName: setLogs.exerciseName,
      weight: setLogs.weight,
      reps: setLogs.reps,
      setNumber: setLogs.setNumber,
    })
    .from(setLogs)
    .innerJoin(workoutSessions, eq(setLogs.sessionId, workoutSessions.id))
    .where(whereClause)
    .orderBy(desc(workoutSessions.date), desc(setLogs.sessionId), setLogs.setNumber);

  const grouped = new Map<
    string,
    {
      lastDate: string;
      lastSessionId: number;
      lastSets: Array<{ weight: string | null; reps: number | null }>;
      sessionCount: number;
      bestWeight: number;
    }
  >();
  const sessionsSeenByEx = new Map<string, Set<number>>();

  for (const r of rows) {
    if (!r.exerciseName) continue;
    const existing = grouped.get(r.exerciseName);
    const w = Number(r.weight) || 0;
    if (!existing) {
      grouped.set(r.exerciseName, {
        lastDate: r.date ?? "",
        lastSessionId: r.sessionId,
        lastSets: [{ weight: r.weight, reps: r.reps }],
        sessionCount: 1,
        bestWeight: w,
      });
      sessionsSeenByEx.set(r.exerciseName, new Set([r.sessionId]));
    } else {
      if (r.sessionId === existing.lastSessionId) {
        existing.lastSets.push({ weight: r.weight, reps: r.reps });
      }
      const seen = sessionsSeenByEx.get(r.exerciseName)!;
      if (!seen.has(r.sessionId)) {
        seen.add(r.sessionId);
        existing.sessionCount += 1;
      }
      if (w > existing.bestWeight) existing.bestWeight = w;
    }
  }

  return Array.from(grouped.entries())
    .sort((a, b) => (b[1].lastDate || "").localeCompare(a[1].lastDate || ""))
    .slice(0, limit)
    .map(([exerciseName, info]) => ({
      exerciseName,
      lastDate: info.lastDate,
      lastSets: info.lastSets,
      sessionCount: info.sessionCount,
      bestWeight: info.bestWeight,
    }));
}

export async function getExerciseHistory(userId: string, exerciseName: string, limit: number = 4, excludeDate?: string) {
  const whereClause = excludeDate
    ? and(
        eq(workoutSessions.userId, userId),
        eq(setLogs.exerciseName, exerciseName),
        sql`${workoutSessions.date} < ${excludeDate}`,
      )
    : and(
        eq(workoutSessions.userId, userId),
        eq(setLogs.exerciseName, exerciseName),
      );
  const logs = await db
    .select({
      date: workoutSessions.date,
      weight: setLogs.weight,
      reps: setLogs.reps,
      setNumber: setLogs.setNumber,
      sessionId: setLogs.sessionId,
    })
    .from(setLogs)
    .innerJoin(workoutSessions, eq(setLogs.sessionId, workoutSessions.id))
    .where(whereClause)
    .orderBy(desc(workoutSessions.date), setLogs.setNumber);

  const sessions = new Map<number, { date: string; sets: Array<{ weight: string | null; reps: number | null }> }>();
  for (const log of logs) {
    if (!sessions.has(log.sessionId)) {
      sessions.set(log.sessionId, { date: log.date || "", sets: [] });
    }
    sessions.get(log.sessionId)!.sets.push({ weight: log.weight, reps: log.reps });
  }
  return Array.from(sessions.values()).slice(0, limit);
}
