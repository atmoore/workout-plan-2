import { getWeekWorkouts, getAllPrograms, cleanupAbandonedSessions, ensureUserProfile } from "@/db/queries";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { TodayView } from "@/components/today-view";
import { Onboarding } from "@/components/onboarding";

export const dynamic = "force-dynamic";

export default async function Home() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  await ensureUserProfile(userId);
  await cleanupAbandonedSessions(userId);
  const data = await getWeekWorkouts(userId);

  if (!data) {
    const programs = await getAllPrograms();
    return (
      <Onboarding
        programs={programs.map(p => ({
          id: p.id,
          name: p.name,
          frequency: p.frequency,
          description: p.description,
        }))}
      />
    );
  }

  const { program, phase, weekNumber, workouts, currentDayNumber, todaySession, programComplete } = data;

  return (
    <TodayView
      programName={program.name}
      phaseName={phase.name ?? `Phase ${phase.phaseNumber}`}
      weekNumber={weekNumber}
      workouts={workouts.map(w => ({
        id: w.id,
        dayNumber: w.dayNumber,
        name: w.name,
        type: w.type,
        exercises: w.exercises.map(e => ({
          name: e.name,
          workingSets: e.prescription?.prescribedSets ?? e.workingSets,
          reps: e.prescription?.prescribedReps ?? e.reps,
          rpe: e.prescription?.prescribedRpe ?? e.rpe,
          prescription: e.prescription
            ? {
                id: e.prescription.id,
                prescribedWeight: e.prescription.prescribedWeight,
                source: e.prescription.source,
                reason: e.prescription.reason,
              }
            : null,
        })),
      }))}
      currentDayNumber={currentDayNumber}
      programComplete={programComplete}
      todaySession={todaySession ? {
        status: todaySession.status ?? "active",
        durationMinutes: todaySession.durationMinutes,
      } : null}
    />
  );
}
