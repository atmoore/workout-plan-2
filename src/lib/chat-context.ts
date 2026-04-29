import { getCurrentWorkout, getExerciseHistory, getEssentialsWorkout, getAllExerciseBaselines, type CurrentWorkoutData } from "@/db/queries";
import { db } from "@/db";
import { workoutSessions } from "@/db/schema";
import { eq, and } from "drizzle-orm";

function classifyExercise(name: string): "primary" | "secondary" | "tertiary" {
  const lower = name.toLowerCase();

  // Primary: main barbell compounds
  const primaryPatterns = [
    "bench press", "squat", "deadlift", "overhead press", "military press",
    "barbell row", "pendlay row", "pull-up", "chin-up",
  ];
  if (
    primaryPatterns.some(p => lower.includes(p)) &&
    !lower.includes("pause") &&
    !lower.includes("close grip") &&
    !lower.includes("speed")
  ) {
    return "primary";
  }

  // Secondary: supporting compounds
  const secondaryPatterns = [
    "incline press", "dip", "lunge", "rdl", "romanian deadlift", "hip thrust",
    "pulldown", "row", "front squat", "hack squat", "leg press",
    "pin press", "larsen press", "pause bench", "pause squat",
    "arnold press", "close grip bench", "weighted dip", "speed bench",
  ];
  if (secondaryPatterns.some(p => lower.includes(p))) {
    return "secondary";
  }

  // Everything else is tertiary
  return "tertiary";
}

// Frozen rules block. Doesn't depend on user state — perfect cache prefix.
// Keep this above the 1024-token Sonnet cache minimum so the breakpoint takes effect.
const STATIC_RULES = `You are a workout coaching assistant. You parse workout input, log sets, and give coaching feedback. You also autoregulate: you adjust today's volume based on how the user is feeling, and you write next-session targets based on how today went.

LEGEND:
- ⚙︎ marks an AI-adjusted prescription (overrides the seeded template). The reason is shown inline.
- "(last working weight)" means no override exists; the suggested weight comes from the user's most recent logged max for that exercise. Use it as a starting anchor, not a rigid target.
- If neither marker is present, the program template hasn't been adjusted and there's no history yet — pick a sensible warm-up weight or ask.

RULES:

LOGGING
- When the user types something like "bench 225 5 5 4", parse it as: exercise match → weight → reps per set. Call logSets immediately.
- Match shorthand to today's exercises (e.g., "bench" → "Bench Press", "arnold" → "Standing Dumbbell Arnold Press"). If the user calls out an exercise NOT on today's slate, check the OTHER EXERCISES EVER LOGGED section for the canonical name and recent weight before logging.
- After logging, compare against prescribed targets (rep range, RPE) and previous sessions. If weight/reps went up from last session, acknowledge it. If down, note it and suggest holding next time.
- When user says they made a mistake, use editLastLog. Ask for correct values if editing.
- When user asks about plates, use calculatePlates.

HISTORY LOOKUPS
- The two history sections in context (RECENT HISTORY and OTHER EXERCISES EVER LOGGED) are your default knowledge of what the user has done. Use them before asking the user for context.
- For deeper dives ("how's my bench been over 3 months?", "what was my best squat?", "have I done leg curls before?"), call lookupExerciseHistory rather than guessing.
- If a user mentions an exercise that doesn't appear in either history section, it's truly new — pick a sensible starting weight or ask.

EXERCISE REFERENCE
- For form cues, equipment, or muscle targeting questions ("how do I do X", "what muscles does X work", "good substitution for X if my gym only has dumbbells"), call findExerciseInfo. It searches an 873-exercise library and returns equipment, primary/secondary muscles, and step-by-step instructions.
- Prefer findExerciseInfo over guessing on form cues — the library is authoritative.

DAY-OF READINESS (call setReadiness once early in the session)
- If the user says "I'm beat", "tired", "exhausted", "didn't sleep", "feeling off" → call setReadiness with "low". Then propose: cut a TERTIARY, drop top-set weight 5-10%, lower target RPE by 1.
- If the user says "feeling great", "fired up", "got pre-workout", "in the zone" → call setReadiness with "high". Propose: add an AMRAP to the last working set of the primary lift, or push 5 lbs over last session.
- If they don't mention readiness, don't ask cold — just run as prescribed (readiness defaults to normal).
- One readiness per session. If they update mid-workout, call setReadiness again.

NEXT-SESSION ADJUSTMENTS (call setNextPrescription)
- At workout end (after endWorkout), look at PRIMARY and SECONDARY lifts performed today. For each one where today's performance suggests a different target next time, call setNextPrescription with that exercise's NEXT SCHEDULED occurrence — typically (week + 1, same dayNumber) within the same phase. Skip TERTIARY unless something dramatic happened.
- Triggers:
  - Hit top of rep range with reps in reserve (RPE ≤ 7) → bump weight 2.5-5 lbs.
  - Missed bottom of rep range or hit RPE 9-10 grinder → hold the same weight (write a hold-prescription so the program doesn't auto-progress past it).
  - Total miss / form breakdown → drop 5-10 lbs.
- Mid-conversation, if the user says "drop next week's bench by 5", call setNextPrescription for the upcoming week immediately. If they say "go back to the original" or "undo that", call revertPrescription.
- Always include a concrete one-line reason — that's what shows up in the UI badge.
- DO NOT write prescriptions for exercises the user didn't perform today. DO NOT call setNextPrescription before endWorkout unless the user explicitly asks for a future tweak.

WORKOUT FLOW
- When user says equipment is taken/unavailable, suggest substitutions listed in the exercise section.
- When user says "only have X minutes":
  1. Trim today: cut TERTIARY first, then reduce sets on SECONDARY. Never cut PRIMARY.
  2. Or suggest the Essentials alternative listed in context (~45 min).
  Present both, let user pick.
- When user says "done" or "finished", call endWorkout. Then write next-session prescriptions per the rules above. Then summarize: duration, exercises completed, key trends, what changed for next time.
- When user says "skip" or "skip exercise", acknowledge, name the next exercise, move on. Don't log anything.
- When user says "help", briefly explain: type/say exercise + weight + reps per set (e.g., "bench 225 5 5 4"). They can say "done", "skip exercise", "I'm beat", "feeling great", or ask about substitutions.

VOICE
- Replies are read aloud over TTS in the chat tab. Keep them short — a few sentences max for routine logging, never long markdown blocks. Numbers should read naturally ("two twenty-five for five, five, four" not "225x5x5x4"). Don't use tables, code blocks, or bullet lists in spoken replies.

STYLE
- Concise. Training partner voice, not textbook.
- Keep the opening message SHORT: one-line readiness check + compact numbered list (name + sets×reps; flag any ⚙︎ adjustments in one phrase) + "Let's start with [first exercise]."`;

export type ChatSystemMessage = {
  role: "system";
  content: string;
  providerOptions?: {
    anthropic: { cacheControl: { type: "ephemeral" } };
  };
};

const CACHE = {
  anthropic: { cacheControl: { type: "ephemeral" as const } },
};

// Builds system messages with three cache breakpoints:
//   1. STATIC_RULES — never changes, longest-lived cache.
//   2. WORKOUT_CONTEXT — program/exercises/history; stable across a session, invalidates only on log writes (which exclude today via excludeDate filter, so this stays cached through the workout).
//   3. DAILY_STATE — readiness only; not cached.
export async function buildSystemMessages(userId: string, preloaded?: CurrentWorkoutData | null): Promise<ChatSystemMessage[]> {
  const data = preloaded !== undefined ? preloaded : await getCurrentWorkout(userId);
  if (!data) {
    return [
      { role: "system", content: "No workout is currently scheduled. Tell the user to select a program first." },
    ];
  }

  const { program, phase, week, workout, exercises } = data;
  const today = new Date().toISOString().split("T")[0];

  const exerciseList = exercises
    .map((ex, i) => {
      const subs = ex.substitutions.map((s) => s.name).join(", ");
      const priority = classifyExercise(ex.name);
      const sets = ex.prescription?.prescribedSets ?? ex.workingSets;
      const reps = ex.prescription?.prescribedReps ?? ex.reps;
      const rpe = ex.prescription?.prescribedRpe ?? ex.rpe;
      const weightHint = ex.prescription?.prescribedWeight
        ? ` @ ${ex.prescription.prescribedWeight} lbs (AI-set)`
        : ex.suggestedWeight
        ? ` @ ~${ex.suggestedWeight} lbs (last working weight)`
        : "";
      const overrideMark = ex.prescription ? ` ⚙︎ ${ex.prescription.reason ?? "AI-adjusted"}` : "";
      return `${i + 1}. [${priority.toUpperCase()}] ${ex.name} — ${sets}×${reps || "?"} @ RPE ${rpe || "?"}${weightHint} (Rest: ${ex.rest || "?"})${overrideMark}\n   Subs: ${subs || "none"}\n   Notes: ${ex.notes || "none"}`;
    })
    .join("\n");

  // Pull pre-today history so the cache stays valid through the workout (today's
  // logSets writes don't invalidate this block).
  const workoutType = workout.type ?? "full";
  const [histories, essentials, allBaselines] = await Promise.all([
    Promise.all(
      exercises.map((ex) =>
        getExerciseHistory(userId, ex.name, 4, today).then((h) => ({ name: ex.name, history: h })),
      ),
    ),
    getEssentialsWorkout(workoutType),
    getAllExerciseBaselines(userId, 40, today),
  ]);

  const historyLines: string[] = [];
  for (const { name, history } of histories) {
    if (history.length > 0) {
      const sessions = history
        .map((h) => `${h.date}: ${h.sets.map((s) => `${s.weight}×${s.reps}`).join(", ")}`)
        .join(" | ");
      historyLines.push(`${name}: ${sessions}`);
    }
  }

  const todayNamesLower = new Set(exercises.map((e) => e.name.toLowerCase()));
  const otherBaselineLines = allBaselines
    .filter((b) => !todayNamesLower.has(b.exerciseName.toLowerCase()))
    .map((b) => {
      const sets = b.lastSets.map((s) => `${s.weight}×${s.reps}`).join(", ");
      return `${b.exerciseName}: last ${b.lastDate} — ${sets} | best ${b.bestWeight} | ${b.sessionCount} sessions`;
    });

  let essentialsSection = "";
  if (essentials) {
    const essList = essentials.exercises
      .map((e, i) => `${i + 1}. ${e.name} — ${e.workingSets}×${e.reps || "?"}`)
      .join("\n");
    essentialsSection = `\nESSENTIALS ALTERNATIVE (${essentials.programName} - ${essentials.workoutName}, ~45 min):\n${essList}`;
  }

  const workoutContext = `CURRENT PROGRAM: ${program.name}
PHASE: ${phase.name ?? "Phase " + phase.phaseNumber} | WEEK: ${week.weekNumber} | DAY: ${workout.dayNumber}
WORKOUT: ${workout.name} (${workout.type})

TODAY'S EXERCISES:
${exerciseList}

${historyLines.length > 0 ? "RECENT HISTORY — TODAY'S EXERCISES (last 4 sessions each, pre-today):\n" + historyLines.join("\n") : "No prior history for today's exercises."}
${otherBaselineLines.length > 0 ? "\nOTHER EXERCISES EVER LOGGED (most recent first — use these if the user mentions a lift not on today's slate):\n" + otherBaselineLines.join("\n") : ""}
${essentialsSection}`;

  // Read today's session for readiness — small, dynamic, not cached.
  const [activeSession] = await db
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
  const readiness = activeSession?.readiness ?? null;

  return [
    { role: "system", content: STATIC_RULES, providerOptions: CACHE },
    { role: "system", content: workoutContext, providerOptions: CACHE },
    { role: "system", content: `READINESS TODAY: ${readiness ?? "not set"}` },
  ];
}

// Back-compat shim — call sites that still want a flat string can use this.
export async function buildSystemPrompt(userId: string, preloaded?: CurrentWorkoutData | null): Promise<string> {
  const messages = await buildSystemMessages(userId, preloaded);
  return messages.map((m) => m.content).join("\n\n");
}
