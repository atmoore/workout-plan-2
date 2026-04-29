import { z } from "zod";
import { db } from "@/db";
import {
  setLogs,
  workoutSessions,
  exerciseMaxes,
  exercisePrescriptions,
  exerciseLibrary,
} from "@/db/schema";
import { ilike, or } from "drizzle-orm";
import { getActiveSession, type CurrentWorkoutData } from "@/db/queries";
import { advanceDay, getExerciseHistory } from "@/db/queries";
import { eq, and, desc, sql } from "drizzle-orm";

// ─── Session management ─────────────────────────────────────────────────────

export async function getOrCreateSession(userId: string, workoutData: CurrentWorkoutData | null) {
  const today = new Date().toISOString().split("T")[0];
  const existing = await db
    .select()
    .from(workoutSessions)
    .where(
      and(
        eq(workoutSessions.userId, userId),
        eq(workoutSessions.status, "active"),
        eq(workoutSessions.date, today),
      ),
    )
    .limit(1);
  if (existing[0]) return existing[0];

  // Mark any stale active sessions from previous days as skipped
  await db
    .update(workoutSessions)
    .set({ status: "skipped" })
    .where(
      and(
        eq(workoutSessions.userId, userId),
        eq(workoutSessions.status, "active"),
        sql`${workoutSessions.date} < ${today}`,
      ),
    );

  const [session] = await db.insert(workoutSessions).values({
    userId,
    workoutTemplateId: workoutData?.workout.id || null,
    date: today,
    startedAt: new Date(),
    status: "active",
  }).returning();
  return session;
}

// ─── Tool definitions ────────────────────────────────────────────────────────

export function createChatTools(userId: string, workoutData: CurrentWorkoutData | null) {
  return {
    logSets: {
      description: "Log one or more sets for an exercise. Call this whenever the user reports what they did.",
      inputSchema: z.object({
        exerciseName: z.string().describe("The full exercise name from today's workout"),
        weight: z.number().describe("Weight used (lbs)"),
        reps: z.array(z.number()).describe("Reps completed per set, e.g. [5, 5, 4]"),
        substitutedFor: z.string().optional().describe("If this was a substitution, the original exercise name"),
      }),
      execute: async ({ exerciseName, weight, reps, substitutedFor }: { exerciseName: string; weight: number; reps: number[]; substitutedFor?: string }) => {
        const session = await getOrCreateSession(userId, workoutData);
        const existing = await db
          .select({ maxSet: sql<number>`coalesce(max(${setLogs.setNumber}), 0)` })
          .from(setLogs)
          .where(and(eq(setLogs.sessionId, session.id), eq(setLogs.exerciseName, exerciseName)));
        const startSet = (existing[0]?.maxSet ?? 0) + 1;
        await db.insert(setLogs).values(
          reps.map((r: number, i: number) => ({
            sessionId: session.id,
            exerciseName,
            setNumber: startSet + i,
            setType: "working" as const,
            weight: String(weight),
            reps: r,
            substitutedFor: substitutedFor || null,
          }))
        );
        // Update exercise max — scoped to this user.
        const [existingMax] = await db
          .select()
          .from(exerciseMaxes)
          .where(and(eq(exerciseMaxes.userId, userId), eq(exerciseMaxes.exerciseName, exerciseName)))
          .limit(1);
        if (existingMax) {
          if (Number(existingMax.weight) < weight) {
            await db.update(exerciseMaxes).set({ weight: String(weight), updatedAt: new Date() }).where(eq(exerciseMaxes.id, existingMax.id));
          }
        } else {
          await db.insert(exerciseMaxes).values({ userId, exerciseName, weight: String(weight) });
        }
        return { logged: true, exerciseName, weight, sets: reps.map((r: number, idx: number) => ({ set: idx + 1, reps: r })) };
      },
    },

    calculatePlates: {
      description: "Calculate what plates to put on each side of a barbell for a given weight. Call this when the user asks about plates, loading, or what to put on the bar.",
      inputSchema: z.object({
        targetWeight: z.number().describe("The total target weight in lbs"),
        barWeight: z.number().default(45).describe("Bar weight in lbs, default 45"),
      }),
      execute: async ({ targetWeight, barWeight }: { targetWeight: number; barWeight: number }) => {
        const plates = [45, 35, 25, 10, 5, 2.5];
        let remaining = (targetWeight - barWeight) / 2;

        if (remaining < 0) {
          return { error: `Target weight ${targetWeight} lbs is less than the bar (${barWeight} lbs)` };
        }

        const perSide: { plate: number; count: number }[] = [];
        for (const plate of plates) {
          if (remaining >= plate) {
            const count = Math.floor(remaining / plate);
            perSide.push({ plate, count });
            remaining -= plate * count;
          }
        }

        if (remaining > 0) {
          return { targetWeight, barWeight, perSide, note: `Cannot make exact weight. ${remaining * 2} lbs remaining.` };
        }

        return { targetWeight, barWeight, perSide };
      },
    },

    endWorkout: {
      description: "End the current workout session. Call when user says 'done', 'finished', or 'that's it'.",
      inputSchema: z.object({
        notes: z.string().optional().describe("Any summary notes"),
      }),
      execute: async ({ notes }: { notes?: string }) => {
        const session = await getActiveSession(userId);
        if (!session) return { completed: false, error: "No active session" };
        const startedAt = session.startedAt ? new Date(session.startedAt) : new Date();
        const duration = Math.round((Date.now() - startedAt.getTime()) / 60000);
        await db.update(workoutSessions).set({
          status: "completed", completedAt: new Date(), durationMinutes: duration, notes: notes || null,
        }).where(eq(workoutSessions.id, session.id));
        await advanceDay(userId);
        const sets = await db.select().from(setLogs).where(eq(setLogs.sessionId, session.id));
        const exercises = new Set(sets.map((s) => s.exerciseName));
        return { completed: true, duration, totalSets: sets.length, exercisesLogged: exercises.size };
      },
    },

    findExerciseInfo: {
      description: "Look up reference info for any exercise: equipment, primary/secondary muscle groups, form cues, and category. Backed by an 873-exercise library. Call when the user asks 'how do I do X', 'what muscles does X work', 'what equipment for X', or when you need to suggest substitutions and want a clean equipment-matched alternative.",
      inputSchema: z.object({
        query: z.string().describe("Exercise name or partial match (e.g. 'rdl', 'romanian deadlift', 'lat pulldown')"),
        limit: z.number().int().optional().describe("Max results, default 3"),
      }),
      execute: async ({ query, limit }: { query: string; limit?: number }) => {
        const cap = Math.min(Math.max(limit ?? 3, 1), 8);
        const q = `%${query.trim()}%`;
        // Word-level fuzzy: match the query as a substring against the exercise name.
        const rows = await db
          .select({
            name: exerciseLibrary.name,
            equipment: exerciseLibrary.equipment,
            level: exerciseLibrary.level,
            mechanic: exerciseLibrary.mechanic,
            category: exerciseLibrary.category,
            primaryMuscles: exerciseLibrary.primaryMuscles,
            secondaryMuscles: exerciseLibrary.secondaryMuscles,
            instructions: exerciseLibrary.instructions,
          })
          .from(exerciseLibrary)
          .where(or(ilike(exerciseLibrary.name, q), ilike(exerciseLibrary.externalId, q)))
          .limit(cap);
        if (rows.length === 0) {
          return { query, matches: [], message: "No exercises matched that query in the library." };
        }
        return {
          query,
          matches: rows.map((r) => ({
            name: r.name,
            equipment: r.equipment,
            level: r.level,
            mechanic: r.mechanic,
            category: r.category,
            primaryMuscles: r.primaryMuscles ?? [],
            secondaryMuscles: r.secondaryMuscles ?? [],
            instructions: r.instructions ?? [],
          })),
        };
      },
    },

    lookupExerciseHistory: {
      description: "Pull deeper history (more than 4 sessions) for a specific exercise. Call when the user asks 'how have I been progressing on X', 'what's my best on X', 'when did I last do X', or whenever the compact baseline in the prompt isn't enough detail to answer.",
      inputSchema: z.object({
        exerciseName: z.string().describe("Exercise name (match the names from the prompt's history sections)"),
        limit: z.number().int().optional().describe("How many recent sessions to return (default 8, max 30)"),
      }),
      execute: async ({ exerciseName, limit }: { exerciseName: string; limit?: number }) => {
        const cap = Math.min(Math.max(limit ?? 8, 1), 30);
        const history = await getExerciseHistory(userId, exerciseName, cap);
        if (history.length === 0) {
          return { exerciseName, sessions: [], message: "No history logged for this exercise." };
        }
        return {
          exerciseName,
          sessions: history.map(h => ({
            date: h.date,
            sets: h.sets.map(s => ({ weight: Number(s.weight) || 0, reps: s.reps ?? 0 })),
          })),
        };
      },
    },

    setReadiness: {
      description: "Record how the user is feeling today (low/normal/high). Call when they say things like 'I'm beat', 'feeling great', 'tired', 'fired up', 'meh', etc. — at the start of the workout. This shapes how aggressive the rest of the session should be.",
      inputSchema: z.object({
        readiness: z.enum(["low", "normal", "high"]).describe("low = cut volume / drop weight; normal = run as prescribed; high = push the top set"),
        note: z.string().optional().describe("Brief note (e.g., 'slept 4 hours', 'pre-workout hit')"),
      }),
      execute: async ({ readiness, note }: { readiness: "low" | "normal" | "high"; note?: string }) => {
        const session = await getOrCreateSession(userId, workoutData);
        const newNotes = note
          ? session.notes
            ? `${session.notes}\nReadiness: ${readiness} — ${note}`
            : `Readiness: ${readiness} — ${note}`
          : session.notes;
        await db
          .update(workoutSessions)
          .set({ readiness, notes: newNotes })
          .where(eq(workoutSessions.id, session.id));
        return { saved: true, readiness };
      },
    },

    setNextPrescription: {
      description: "Write a target for a specific exercise on a future day. Call this at the end of a workout to autoregulate the next session, OR mid-conversation when the user asks to bump/cut a future weight ('drop next week's bench by 5'). The prescription overlays the seeded program template for that (week, day, exercise).",
      inputSchema: z.object({
        exerciseName: z.string().describe("Full exercise name as written in the program"),
        weekNumber: z.number().int().describe("Target week number within the current phase"),
        dayNumber: z.number().int().describe("Target day number within that week"),
        prescribedWeight: z.number().optional().describe("Target weight (lbs)"),
        prescribedReps: z.string().optional().describe("Target rep range, e.g. '5' or '4-6'"),
        prescribedSets: z.number().int().optional().describe("Target working set count"),
        prescribedRpe: z.string().optional().describe("Target RPE, e.g. '8' or '7-9'"),
        reason: z.string().describe("One-line rationale shown to the user, e.g. 'Last bench was RPE 9 with reps in reserve — bumping 5 lbs'"),
      }),
      execute: async (args: {
        exerciseName: string;
        weekNumber: number;
        dayNumber: number;
        prescribedWeight?: number;
        prescribedReps?: string;
        prescribedSets?: number;
        prescribedRpe?: string;
        reason: string;
      }) => {
        if (!workoutData?.program) {
          return { success: false, error: "No active program — cannot write prescription." };
        }
        const session = await getActiveSession(userId);

        // Deactivate any existing prescription for the same target (program/week/day/exercise).
        // We only support one active override at a time per slot.
        await db
          .update(exercisePrescriptions)
          .set({ active: false })
          .where(
            and(
              eq(exercisePrescriptions.userId, userId),
              eq(exercisePrescriptions.programId, workoutData.program.id),
              eq(exercisePrescriptions.weekNumber, args.weekNumber),
              eq(exercisePrescriptions.dayNumber, args.dayNumber),
              eq(exercisePrescriptions.exerciseName, args.exerciseName),
              eq(exercisePrescriptions.active, true),
            ),
          );

        const [row] = await db
          .insert(exercisePrescriptions)
          .values({
            userId,
            programId: workoutData.program.id,
            weekNumber: args.weekNumber,
            dayNumber: args.dayNumber,
            exerciseName: args.exerciseName,
            prescribedWeight: args.prescribedWeight !== undefined ? String(args.prescribedWeight) : null,
            prescribedReps: args.prescribedReps ?? null,
            prescribedSets: args.prescribedSets ?? null,
            prescribedRpe: args.prescribedRpe ?? null,
            reason: args.reason,
            source: "ai",
            createdFromSessionId: session?.id ?? null,
            active: true,
          })
          .returning();
        return {
          success: true,
          id: row.id,
          exerciseName: args.exerciseName,
          weekNumber: args.weekNumber,
          dayNumber: args.dayNumber,
          prescribedWeight: args.prescribedWeight ?? null,
          prescribedReps: args.prescribedReps ?? null,
          prescribedSets: args.prescribedSets ?? null,
          prescribedRpe: args.prescribedRpe ?? null,
          reason: args.reason,
        };
      },
    },

    revertPrescription: {
      description: "Undo a future-session adjustment, falling back to the seeded program template. Call when the user says 'undo that change', 'revert next week's bench', 'go back to the original'.",
      inputSchema: z.object({
        exerciseName: z.string(),
        weekNumber: z.number().int(),
        dayNumber: z.number().int(),
      }),
      execute: async ({ exerciseName, weekNumber, dayNumber }: { exerciseName: string; weekNumber: number; dayNumber: number }) => {
        if (!workoutData?.program) {
          return { success: false, error: "No active program." };
        }
        const updated = await db
          .update(exercisePrescriptions)
          .set({ active: false })
          .where(
            and(
              eq(exercisePrescriptions.userId, userId),
              eq(exercisePrescriptions.programId, workoutData.program.id),
              eq(exercisePrescriptions.weekNumber, weekNumber),
              eq(exercisePrescriptions.dayNumber, dayNumber),
              eq(exercisePrescriptions.exerciseName, exerciseName),
              eq(exercisePrescriptions.active, true),
            ),
          )
          .returning();
        if (updated.length === 0) {
          return { success: false, error: `No active override for ${exerciseName} on week ${weekNumber} day ${dayNumber}.` };
        }
        return { success: true, exerciseName, weekNumber, dayNumber };
      },
    },

    editLastLog: {
      description: "Edit or delete the most recently logged sets for an exercise. Call when user says they made a mistake, logged wrong weight/reps, or wants to undo the last entry.",
      inputSchema: z.object({
        exerciseName: z.string().describe("The exercise to correct"),
        action: z.enum(["edit", "delete"]).describe("Whether to edit or delete"),
        newWeight: z.number().optional().describe("New weight if editing"),
        newReps: z.array(z.number()).optional().describe("New reps if editing"),
      }),
      execute: async ({ exerciseName, action, newWeight, newReps }: { exerciseName: string; action: "edit" | "delete"; newWeight?: number; newReps?: number[] }) => {
        const session = await getActiveSession(userId);
        if (!session) return { success: false, error: "No active session" };

        const allSets = await db
          .select()
          .from(setLogs)
          .where(and(eq(setLogs.sessionId, session.id), eq(setLogs.exerciseName, exerciseName)))
          .orderBy(desc(setLogs.id));

        if (allSets.length === 0) {
          return { success: false, error: `No logged sets found for ${exerciseName}` };
        }

        const lastWeight = allSets[0].weight;
        const lastBatch = allSets.filter(s => s.weight === lastWeight);
        const batchIds = lastBatch.map(s => s.id);

        if (action === "delete") {
          await db.delete(setLogs).where(sql`${setLogs.id} IN (${sql.join(batchIds.map(id => sql`${id}`), sql`, `)})`);
          return { success: true, action: "deleted", exerciseName, setsRemoved: lastBatch.length };
        }

        if (action === "edit" && newWeight !== undefined && newReps) {
          const startSetNumber = Math.min(...lastBatch.map(s => s.setNumber ?? 1));
          await db.delete(setLogs).where(sql`${setLogs.id} IN (${sql.join(batchIds.map(id => sql`${id}`), sql`, `)})`);
          await db.insert(setLogs).values(
            newReps.map((r: number, i: number) => ({
              sessionId: session.id,
              exerciseName,
              setNumber: startSetNumber + i,
              setType: "working" as const,
              weight: String(newWeight),
              reps: r,
            }))
          );
          return { success: true, action: "edited", exerciseName, newWeight, newReps };
        }

        return { success: false, error: "Missing weight or reps for edit" };
      },
    },
  };
}
