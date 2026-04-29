import { db } from "../index";
import {
  userProfile,
  programs,
  phases,
  weeks,
  workoutTemplates,
  exerciseTemplates,
  substitutions,
  exercisePrescriptions,
  exerciseMaxes,
} from "../schema";
import { eq, and, sql } from "drizzle-orm";

// ─── Types ──────────────────────────────────────────────────────────────────

export type UserProfile = typeof userProfile.$inferSelect;
export type Program = typeof programs.$inferSelect;
export type Phase = typeof phases.$inferSelect;
export type Week = typeof weeks.$inferSelect;
export type WorkoutTemplate = typeof workoutTemplates.$inferSelect;
export type ExerciseTemplate = typeof exerciseTemplates.$inferSelect;
export type Substitution = typeof substitutions.$inferSelect;

export type Prescription = {
  id: number;
  prescribedWeight: number | null;
  prescribedReps: string | null;
  prescribedSets: number | null;
  prescribedRpe: string | null;
  source: string;
  reason: string | null;
};

export type ExerciseWithOverrides = ExerciseTemplate & {
  substitutions: Substitution[];
  prescription: Prescription | null;
  // Derived from exercise_maxes when no prescription exists. Coaching hint, not a hard target.
  suggestedWeight: number | null;
};

export type CurrentWorkoutData = {
  profile: UserProfile;
  program: Program;
  phase: Phase;
  week: Week;
  workout: WorkoutTemplate;
  exercises: ExerciseWithOverrides[];
  totalDaysInWeek: number;
};

// ─── Queries ────────────────────────────────────────────────────────────────

// Multi-tenant: every per-user query takes the Clerk userId. The chat route
// and server actions pull userId from auth() and pass it through.
//
// `getUserProfile` will return null if no profile exists yet for this userId
// — call sites should treat that as "needs onboarding."

export async function getUserProfile(userId: string): Promise<UserProfile | null> {
  const rows = await db.select().from(userProfile).where(eq(userProfile.userId, userId)).limit(1);
  return rows[0] ?? null;
}

// Ensure a userProfile row exists for this user. Called on first request after sign-in.
export async function ensureUserProfile(userId: string): Promise<UserProfile> {
  const existing = await getUserProfile(userId);
  if (existing) return existing;
  const [created] = await db
    .insert(userProfile)
    .values({ userId, units: "lbs", currentWeekNumber: 1, currentDayNumber: 1 })
    .returning();
  return created;
}

export async function getCurrentWorkout(userId: string): Promise<CurrentWorkoutData | null> {
  const profile = await getUserProfile(userId);
  if (!profile) return null;
  if (!profile.currentProgramId || !profile.currentPhaseId) return null;

  const weekRows = await db
    .select()
    .from(weeks)
    .where(eq(weeks.phaseId, profile.currentPhaseId));

  const currentWeekNumber = profile.currentWeekNumber ?? 1;
  const week = weekRows.find((w) => w.weekNumber === currentWeekNumber);
  if (!week) return null;

  const allWorkoutsInWeek = await db
    .select()
    .from(workoutTemplates)
    .where(eq(workoutTemplates.weekId, week.id));

  const currentDayNumber = profile.currentDayNumber ?? 1;
  const workout = allWorkoutsInWeek.find((wt) => wt.dayNumber === currentDayNumber);
  if (!workout) return null;

  const exerciseRows = await db
    .select()
    .from(exerciseTemplates)
    .where(eq(exerciseTemplates.workoutTemplateId, workout.id))
    .orderBy(exerciseTemplates.order);

  // Batch substitutions in one query
  const exerciseIds = exerciseRows.map(e => e.id);
  const allSubs = exerciseIds.length > 0
    ? await db.select().from(substitutions).where(sql`${substitutions.exerciseTemplateId} IN (${sql.join(exerciseIds.map(id => sql`${id}`), sql`, `)})`)
    : [];
  const subsByExercise = new Map<number, typeof allSubs>();
  for (const sub of allSubs) {
    if (!subsByExercise.has(sub.exerciseTemplateId)) subsByExercise.set(sub.exerciseTemplateId, []);
    subsByExercise.get(sub.exerciseTemplateId)!.push(sub);
  }

  // Active prescriptions for this (program, week, day) — scoped to this user.
  const prescriptionRows = await db
    .select()
    .from(exercisePrescriptions)
    .where(
      and(
        eq(exercisePrescriptions.userId, userId),
        eq(exercisePrescriptions.programId, profile.currentProgramId!),
        eq(exercisePrescriptions.weekNumber, currentWeekNumber),
        eq(exercisePrescriptions.dayNumber, currentDayNumber),
        eq(exercisePrescriptions.active, true),
      ),
    );
  // Lowercase index — exercise names sometimes vary in casing across templates.
  const prescriptionsByName = new Map<string, typeof prescriptionRows[number]>();
  for (const p of prescriptionRows) {
    prescriptionsByName.set(p.exerciseName.toLowerCase(), p);
  }

  // Pull exercise maxes (scoped to this user) so we can suggest weights when no prescription exists.
  const allMaxes = await db.select().from(exerciseMaxes).where(eq(exerciseMaxes.userId, userId));
  const maxesByName = new Map<string, number>();
  for (const m of allMaxes) {
    if (m.weight !== null) maxesByName.set(m.exerciseName.toLowerCase(), Number(m.weight));
  }

  const exercisesWithSubs: ExerciseWithOverrides[] = exerciseRows.map(exercise => {
    const presc = prescriptionsByName.get(exercise.name.toLowerCase()) ?? null;
    const max = maxesByName.get(exercise.name.toLowerCase()) ?? null;
    return {
      ...exercise,
      substitutions: subsByExercise.get(exercise.id) || [],
      prescription: presc
        ? {
            id: presc.id,
            prescribedWeight: presc.prescribedWeight !== null ? Number(presc.prescribedWeight) : null,
            prescribedReps: presc.prescribedReps,
            prescribedSets: presc.prescribedSets,
            prescribedRpe: presc.prescribedRpe,
            source: presc.source ?? "ai",
            reason: presc.reason,
          }
        : null,
      // If the user has lifted this before, that becomes the day's anchor weight.
      // The AI is the one that adjusts up/down based on history + readiness.
      suggestedWeight: presc ? null : max,
    };
  });

  const programRows = await db.select().from(programs).where(eq(programs.id, profile.currentProgramId!));
  const program = programRows[0];
  if (!program) return null;

  const phaseRows = await db.select().from(phases).where(eq(phases.id, profile.currentPhaseId!));
  const phase = phaseRows[0];
  if (!phase) return null;

  return {
    profile,
    program,
    phase,
    week,
    workout,
    exercises: exercisesWithSubs,
    totalDaysInWeek: allWorkoutsInWeek.length,
  };
}

export async function getWeekWorkouts(userId: string) {
  const profile = await getUserProfile(userId);
  if (!profile?.currentProgramId || !profile.currentPhaseId) return null;

  const currentWeeks = await db
    .select()
    .from(weeks)
    .where(eq(weeks.phaseId, profile.currentPhaseId));

  const currentWeek = currentWeeks.find(w => w.weekNumber === profile.currentWeekNumber);
  if (!currentWeek) return null;

  const workoutRows = await db
    .select()
    .from(workoutTemplates)
    .where(eq(workoutTemplates.weekId, currentWeek.id))
    .orderBy(workoutTemplates.dayNumber);

  // Active prescriptions for this whole week — lets the Today tab badge upcoming days.
  const weekPrescriptions = await db
    .select()
    .from(exercisePrescriptions)
    .where(
      and(
        eq(exercisePrescriptions.userId, userId),
        eq(exercisePrescriptions.programId, profile.currentProgramId),
        eq(exercisePrescriptions.weekNumber, currentWeek.weekNumber),
        eq(exercisePrescriptions.active, true),
      ),
    );
  const prescByDayAndName = new Map<string, typeof weekPrescriptions[number]>();
  for (const p of weekPrescriptions) {
    prescByDayAndName.set(`${p.dayNumber}::${p.exerciseName.toLowerCase()}`, p);
  }

  const workoutsWithExercises = await Promise.all(
    workoutRows.map(async (workout) => {
      const exercisesRaw = await db
        .select()
        .from(exerciseTemplates)
        .where(eq(exerciseTemplates.workoutTemplateId, workout.id))
        .orderBy(exerciseTemplates.order);
      const exercises = exercisesRaw.map(e => {
        const p = prescByDayAndName.get(`${workout.dayNumber}::${e.name.toLowerCase()}`) ?? null;
        return {
          ...e,
          prescription: p
            ? {
                id: p.id,
                prescribedWeight: p.prescribedWeight !== null ? Number(p.prescribedWeight) : null,
                prescribedReps: p.prescribedReps,
                prescribedSets: p.prescribedSets,
                prescribedRpe: p.prescribedRpe,
                source: p.source ?? "ai",
                reason: p.reason,
              }
            : null,
        };
      });
      return { ...workout, exercises };
    })
  );

  const [program] = await db.select().from(programs).where(eq(programs.id, profile.currentProgramId!));
  const [phase] = await db.select().from(phases).where(eq(phases.id, profile.currentPhaseId!));

  const { getTodaySession } = await import("./sessions");
  const todaySession = await getTodaySession(userId);

  return {
    profile,
    program,
    phase,
    weekNumber: currentWeek.weekNumber,
    workouts: workoutsWithExercises,
    currentDayNumber: profile.currentDayNumber ?? 1,
    todaySession,
    programComplete: profile.currentDayNumber === 0,
  };
}

export async function advanceDay(userId: string): Promise<void> {
  const profile = await getUserProfile(userId);
  if (!profile) return;
  if (!profile.currentPhaseId) return;

  const currentWeekNumber = profile.currentWeekNumber ?? 1;
  const currentDayNumber = profile.currentDayNumber ?? 1;

  const weekRows = await db
    .select()
    .from(weeks)
    .where(eq(weeks.phaseId, profile.currentPhaseId));

  const currentWeek = weekRows.find((w) => w.weekNumber === currentWeekNumber);
  if (!currentWeek) return;

  const workoutsInWeek = await db
    .select()
    .from(workoutTemplates)
    .where(eq(workoutTemplates.weekId, currentWeek.id));

  const totalDaysInWeek = workoutsInWeek.length;

  let nextDayNumber = currentDayNumber + 1;
  let nextWeekNumber = currentWeekNumber;
  let nextPhaseId = profile.currentPhaseId;

  if (nextDayNumber > totalDaysInWeek) {
    nextDayNumber = 1;
    nextWeekNumber = currentWeekNumber + 1;

    const maxWeekNumber = Math.max(...weekRows.map((w) => w.weekNumber));
    if (nextWeekNumber > maxWeekNumber) {
      nextWeekNumber = 1;

      if (!profile.currentProgramId) return;

      const allPhases = await db
        .select()
        .from(phases)
        .where(eq(phases.programId, profile.currentProgramId));

      const currentPhase = allPhases.find((p) => p.id === profile.currentPhaseId);
      if (!currentPhase) return;

      const nextPhaseNumber = currentPhase.phaseNumber + 1;
      const nextPhase = allPhases.find((p) => p.phaseNumber === nextPhaseNumber);

      if (nextPhase) {
        nextPhaseId = nextPhase.id;
      } else {
        // Program complete
        await db
          .update(userProfile)
          .set({ currentDayNumber: 0 })
          .where(eq(userProfile.id, profile.id));
        return;
      }
    }
  }

  await db
    .update(userProfile)
    .set({
      currentDayNumber: nextDayNumber,
      currentWeekNumber: nextWeekNumber,
      currentPhaseId: nextPhaseId,
    })
    .where(eq(userProfile.id, profile.id));
}
