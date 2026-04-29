// Compact generator for the Lean Bulk program JSON.
// Each phase's workouts are identical week-to-week, so we declare them once
// and expand 8x. Writes scripts/seed-data/lean-bulk.json.

import fs from "fs";
import path from "path";

type Sub = { option_number: number; name: string; notes?: string };
type Exercise = {
  order: number;
  name: string;
  warmup_sets?: string;
  working_sets?: number | string;
  reps?: string;
  rpe?: string;
  rest?: string;
  notes?: string;
  substitutions?: Sub[];
};

type Workout = {
  name: string;
  type: string;
  day_number: number;
  exercises: Exercise[];
};

// Compact spec helper — splits "5x5", "4x12-15", "3xfailure" into sets/reps.
function parse(spec: string): { sets: number; reps: string } {
  const [s, ...rest] = spec.split("x");
  const setsNum = parseInt(s, 10);
  const reps = rest.join("x").trim();
  return { sets: isNaN(setsNum) ? 1 : setsNum, reps };
}

// Build an exercise from a tuple-like compact form.
function ex(
  order: number,
  name: string,
  spec: string,
  notes?: string,
): Exercise {
  const { sets, reps } = parse(spec);
  return {
    order,
    name,
    working_sets: sets,
    reps,
    rest: "~90 sec",
    notes: notes ?? "",
  };
}

// ─── Phase 1: Weeks 1-8 ─────────────────────────────────────────────────

const phase1Workouts: Workout[] = [
  {
    name: "Chest / Triceps",
    type: "push",
    day_number: 1,
    exercises: [
      ex(1, "Rope Rows (Warm-up)", "2x20", "Light weight; focus on contraction."),
      ex(2, "Bent Over Rear Delt Single Arm Cable Raise (Warm-up)", "2x12"),
      ex(3, "Flat Bench", "5x5"),
      ex(4, "Low Incline DB Bench", "5x5"),
      ex(5, "Incline DB Fly", "4x15", "Superset with cable fly."),
      ex(6, "Cable Fly", "4x15", "Superset with incline DB fly."),
      ex(7, "Standing Cable Front Raise", "4x15", "Focus on squeezing upper chest. Superset with hammer press machine."),
      ex(8, "Hammer Press Machine", "4x15", "Superset with standing cable front raise."),
      ex(9, "Dips", "5xFailure"),
      ex(10, "Close Grip BB Bench", "6x8-10"),
      ex(11, "EZ-bar Skull Crushers", "4x10"),
      ex(12, "Seated Overhead DB Press", "4x10"),
      ex(13, "Cable Rope Extensions", "4x14-18"),
      ex(14, "Bosu Ball / Medicine Ball Pushups", "4xFailure"),
    ],
  },
  {
    name: "Back / Biceps",
    type: "pull",
    day_number: 2,
    exercises: [
      ex(1, "Bike or Walk (Warm-up)", "1x10-15min"),
      ex(2, "Wide Grip Pullups", "2xFailure"),
      ex(3, "Deadlift", "5x5"),
      ex(4, "Seated Cable Row", "4x12"),
      ex(5, "Standing Cable Rope Rows", "3x14-18", "Superset with bent-arm rope pulls."),
      ex(6, "Bent-arm Rope Pulls", "3x14-18", "Superset with standing cable rope rows."),
      ex(7, "Lat Pull-downs", "4x10"),
      ex(8, "Bent Over DB Rows", "4x10"),
      ex(9, "Straight Bar Curl", "4x10"),
      ex(10, "EZ-bar Curl", "4x15", "Superset with EZ-bar curl centered close grip."),
      ex(11, "EZ-bar Curl Centered Close Grip", "4x15", "Superset with EZ-bar curl."),
      ex(12, "Hammer Curls", "4x15", "Run the rack on last set."),
      ex(13, "Assisted Machine Pullups", "4xFailure", "No less than 10 reps."),
    ],
  },
  {
    name: "Active Rest / Abs",
    type: "full",
    day_number: 3,
    exercises: [
      ex(1, "Incline Walking", "1x20min"),
      ex(2, "Hanging Leg Raises (Seated)", "4x20"),
      ex(3, "Cable Rope Crunches", "4x20"),
      ex(4, "Decline Crunches", "4x25"),
      ex(5, "Lying Leg Raises", "3x20", "Superset with V-ups and planks."),
      ex(6, "V-ups", "3x20", "Superset with lying leg raises and planks."),
      ex(7, "Planks", "1x1min", "Superset with lying leg raises and V-ups."),
    ],
  },
  {
    name: "Hamstrings / Quads / Calves",
    type: "legs",
    day_number: 4,
    exercises: [
      ex(1, "Bike (Warm-up)", "1x5-10min"),
      ex(2, "Back Squat", "8x5-8"),
      ex(3, "Leg Extension", "5x10"),
      ex(4, "Walking Lunges", "4x20", "10 steps each leg."),
      ex(5, "Seated Calf Raises", "4x15"),
      ex(6, "Standing Calf Raises", "4x15"),
      ex(7, "Stiff Legged Deadlift", "4x6-8"),
      ex(8, "Single Leg Curl", "3x15"),
      ex(9, "Leg Press", "3x20", "Superset with bosu ball squats."),
      ex(10, "Bosu Ball Squats", "3x20", "Superset with leg press."),
    ],
  },
  {
    name: "Shoulders",
    type: "push",
    day_number: 5,
    exercises: [
      ex(1, "BB Shrugs", "4x15"),
      ex(2, "Standing Overhead BB Press", "5x5"),
      ex(3, "Seated DB Press", "4x10"),
      ex(4, "Standing DB Front Raise", "3x15"),
      ex(5, "Bent Over BB Front Raise", "3x15"),
      ex(6, "Seated DB Side Raise", "4x20"),
      ex(7, "Standing Single Arm Side Raise", "3x12"),
      ex(8, "Peck Deck Rear Delt Fly", "4x20"),
      ex(9, "Face Pulls", "4x20"),
    ],
  },
  {
    name: "Arms / Cardio",
    type: "upper",
    day_number: 6,
    exercises: [
      ex(1, "Close Grip Bench", "5x5"),
      ex(2, "Straight Bar Pushdown", "4x15", "Superset with reverse grip pushdown."),
      ex(3, "Reverse Grip Pushdown", "4x15", "Superset with straight bar pushdown."),
      ex(4, "Standing Overhead Rope Extensions", "4x20"),
      ex(5, "Single Arm DB Kickbacks", "4x15"),
      ex(6, "Dips", "3xFailure", "Superset with triangle pushups."),
      ex(7, "Triangle Pushups", "3xFailure", "Superset with dips."),
      ex(8, "Seated EZ-bar Preacher Curl", "5x5", "Go heavy."),
      ex(9, "Seated EZ-bar Preacher Curl Centered Grip", "4x15"),
      ex(10, "Seated DB Curls", "4x12"),
      ex(11, "DB Hammer Curls", "3x10", "Each arm. Superset with cable rope curls."),
      ex(12, "Cable Rope Curls", "3x20", "Superset with DB hammer curls."),
    ],
  },
  {
    name: "Rest Day",
    type: "full",
    day_number: 7,
    exercises: [],
  },
];

// ─── Phase 2: Weeks 9-16 ─────────────────────────────────────────────────

const phase2Workouts: Workout[] = [
  {
    name: "Chest / Triceps",
    type: "push",
    day_number: 1,
    exercises: [
      ex(1, "Rope Pulls (Warm-up)", "2x20"),
      ex(2, "Incline BB Bench", "5x10"),
      ex(3, "Flat DB Bench", "5x10"),
      ex(4, "Incline Hammer Press", "4x12-15"),
      ex(5, "Peck Deck", "4x12-15"),
      ex(6, "Decline Bench", "5x10"),
      ex(7, "Weighted Dips", "4xFailure"),
      ex(8, "DB Pullovers", "3x15"),
      ex(9, "Rope Extensions", "4x12-15"),
      ex(10, "Single Arm Rope Kickbacks", "4x12-15"),
      ex(11, "Standing Skull Crushers", "4x12-15"),
      ex(12, "Close Grip Bench", "5x10"),
      ex(13, "Medicine Ball Pushups", "3xFailure"),
    ],
  },
  {
    name: "Back / Biceps",
    type: "pull",
    day_number: 2,
    exercises: [
      ex(1, "Back Extensions (Warm-up)", "3x15"),
      ex(2, "Weighted Pullups", "4xFailure"),
      ex(3, "Deadlift", "5x10"),
      ex(4, "Machine Pulldowns", "3x15"),
      ex(5, "T-bar Row", "4x12-15"),
      ex(6, "Single Arm Cable Rows", "3x15"),
      ex(7, "BB Rows", "5x12"),
      ex(8, "Single Arm Smith Machine Row", "4x12"),
      ex(9, "Seated Preacher Curl", "3x15"),
      ex(10, "Standing Alternating Curls", "3x15"),
      ex(11, "Seated Hammer Curl", "3x15"),
      ex(12, "Straight Bar Curl", "4x12", "Negative on way down each rep."),
    ],
  },
  {
    name: "Shoulders",
    type: "push",
    day_number: 3,
    exercises: [
      ex(1, "High Face Pulls", "3x15"),
      ex(2, "Bent Over DB Flys", "3x15"),
      ex(3, "Seated DB Press", "5x5"),
      ex(4, "Lying Front DB Raise", "4x15"),
      ex(5, "Side Cable Raise", "4x15", "Each arm."),
      ex(6, "Machine Side Raise", "4x15"),
      ex(7, "Standing BB Overhead Press", "5x10"),
      ex(8, "DB Shrugs", "4x20"),
      ex(9, "Incline Walk", "1x15-20min"),
    ],
  },
  {
    name: "Rest Day",
    type: "full",
    day_number: 4,
    exercises: [],
  },
  {
    name: "Hamstrings / Quads / Calves",
    type: "legs",
    day_number: 5,
    exercises: [
      ex(1, "Standing Calf Raise", "4x20"),
      ex(2, "Seated Calf Raise", "4x20"),
      ex(3, "Standing BB Calf Raise", "4x20"),
      ex(4, "Stiff Leg Deadlift", "4x10"),
      ex(5, "Single Leg Curl", "4x12"),
      ex(6, "Back Squat", "6x8"),
      ex(7, "Leg Extensions (Single Leg)", "4x15"),
      ex(8, "Leg Press", "3x15"),
      ex(9, "Front Squats", "4x15", "Superset with weighted bosu ball squats."),
      ex(10, "Weighted Bosu Ball Squats", "4x15", "Superset with front squats."),
    ],
  },
  {
    name: "Arms / Traps",
    type: "upper",
    day_number: 6,
    exercises: [
      ex(1, "SM Shrugs (Bar In Front)", "3x20", "Superset with SM shrugs bar behind."),
      ex(2, "SM Shrugs (Bar Behind)", "3x20", "Superset with SM shrugs bar in front."),
      ex(3, "Close Grip Bench", "5x5"),
      ex(4, "Rope Extensions", "4x12-15"),
      ex(5, "Decline Skull Crushers", "4x12-15"),
      ex(6, "Single Arm Overhead Rope Extensions", "4x15"),
      ex(7, "BB Curl", "5x5", "Partial cheat curls."),
      ex(8, "Seated Close Grip Preacher Curl", "4x12-15"),
      ex(9, "Cable Straight Bar Curl", "4x15", "Superset with cable reverse grip curl."),
      ex(10, "Cable Reverse Grip Curl", "4x15", "Superset with cable straight bar curl."),
      ex(11, "Dips", "3xFailure", "Superset with close grip pullups."),
      ex(12, "Close Grip Pullups", "3xFailure", "Superset with dips."),
    ],
  },
  {
    name: "Cardio / Abs",
    type: "full",
    day_number: 7,
    exercises: [
      ex(1, "Cardio", "1x15-20min"),
      ex(2, "Decline Weighted Crunches", "4x25"),
      ex(3, "Hanging Leg Raises", "4x20"),
      ex(4, "Rope Crunches", "4x25"),
      ex(5, "Weighted Russian Twists", "4x20", "Superset with lying leg lifts."),
      ex(6, "Lying Leg Lifts", "4x20", "Superset with weighted Russian twists."),
      ex(7, "Planks", "3x1-2min"),
    ],
  },
];

const program = {
  name: "16 Week Lean Bulk (Powerbuilding)",
  slug: "lean-bulk-16wk",
  frequency: 6,
  description:
    "16-week powerbuilding split focused on lean muscle gain. Phase 1 (weeks 1-8) emphasizes heavy compound work with chest/triceps, back/biceps, legs, shoulders, arms, and an active recovery day. Phase 2 (weeks 9-16) shifts to higher volume, more isolation, and dedicated cardio/abs.",
  source_file: "16 Week Lean Bulk (1) (1).pdf",
  phases: [
    {
      phase_number: 1,
      name: "Heavy Compound Block",
      description: "Weeks 1-8: lower-rep compound focus, 6 training days plus an active recovery day.",
      weeks: Array.from({ length: 8 }, (_, i) => ({
        week_number: i + 1,
        workouts: phase1Workouts,
      })),
    },
    {
      phase_number: 2,
      name: "Volume / Hypertrophy Block",
      description: "Weeks 9-16: higher-rep, more isolation work with a dedicated cardio/abs day.",
      weeks: Array.from({ length: 8 }, (_, i) => ({
        week_number: i + 1,
        workouts: phase2Workouts,
      })),
    },
  ],
};

const outPath = path.join(process.cwd(), "scripts/seed-data/lean-bulk-16wk.json");
fs.writeFileSync(outPath, JSON.stringify(program, null, 2));
console.log(`Wrote ${outPath} (${(fs.statSync(outPath).size / 1024).toFixed(1)} KB)`);
