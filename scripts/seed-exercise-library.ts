// Bulk-load the free-exercise-db (yuhonas/free-exercise-db) JSON into
// the exercise_library table. Idempotent — uses ON CONFLICT on external_id.

import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });

import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { sql } from "drizzle-orm";
import { exerciseLibrary } from "../src/db/schema";
import fs from "fs";
import path from "path";

type RawExercise = {
  id: string;
  name: string;
  force: string | null;
  level: string;
  mechanic: string | null;
  equipment: string | null;
  primaryMuscles: string[];
  secondaryMuscles: string[];
  instructions: string[];
  category: string;
  images: string[];
};

const dbClient = neon(process.env.DATABASE_URL!);
const db = drizzle(dbClient);

const IMAGE_BASE = "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/";

async function main() {
  const file = path.join(process.cwd(), "scripts/seed-data/free-exercise-db.json");
  const raw: RawExercise[] = JSON.parse(fs.readFileSync(file, "utf-8"));
  console.log(`Loaded ${raw.length} exercises from ${file}`);

  const rows = raw.map((e) => ({
    externalId: e.id,
    name: e.name,
    force: e.force ?? null,
    level: e.level ?? null,
    mechanic: e.mechanic ?? null,
    equipment: e.equipment ?? null,
    category: e.category ?? null,
    primaryMuscles: e.primaryMuscles ?? [],
    secondaryMuscles: e.secondaryMuscles ?? [],
    instructions: e.instructions ?? [],
    images: (e.images ?? []).map((img) => IMAGE_BASE + img),
  }));

  // Insert in chunks to keep request size sane.
  const CHUNK = 200;
  let inserted = 0;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const slice = rows.slice(i, i + CHUNK);
    await db
      .insert(exerciseLibrary)
      .values(slice)
      .onConflictDoUpdate({
        target: exerciseLibrary.externalId,
        set: {
          name: sql`excluded.name`,
          force: sql`excluded.force`,
          level: sql`excluded.level`,
          mechanic: sql`excluded.mechanic`,
          equipment: sql`excluded.equipment`,
          category: sql`excluded.category`,
          primaryMuscles: sql`excluded.primary_muscles`,
          secondaryMuscles: sql`excluded.secondary_muscles`,
          instructions: sql`excluded.instructions`,
          images: sql`excluded.images`,
        },
      });
    inserted += slice.length;
    console.log(`  → upserted ${inserted}/${rows.length}`);
  }

  console.log("\nExercise library seed complete.");
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
