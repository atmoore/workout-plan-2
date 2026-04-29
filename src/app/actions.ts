"use server";

import { db } from "@/db";
import { exercisePrescriptions } from "@/db/schema";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";

export async function revertPrescriptionAction(prescriptionId: number) {
  await db
    .update(exercisePrescriptions)
    .set({ active: false })
    .where(eq(exercisePrescriptions.id, prescriptionId));
  revalidatePath("/");
}
