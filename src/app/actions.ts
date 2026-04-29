"use server";

import { db } from "@/db";
import { exercisePrescriptions, userApiKeys } from "@/db/schema";
import { requireUserId } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { encryptString } from "@/lib/crypto";

export async function revertPrescriptionAction(prescriptionId: number) {
  const userId = await requireUserId();
  // Scope by userId so a request can't deactivate another user's prescription.
  await db
    .update(exercisePrescriptions)
    .set({ active: false })
    .where(and(eq(exercisePrescriptions.id, prescriptionId), eq(exercisePrescriptions.userId, userId)));
  revalidatePath("/");
}

export async function saveApiKeyAction(plaintextKey: string) {
  const userId = await requireUserId();
  const trimmed = plaintextKey.trim();
  if (!trimmed.startsWith("sk-ant-")) {
    throw new Error("That doesn't look like an Anthropic API key (should start with sk-ant-).");
  }
  const encrypted = await encryptString(trimmed);
  const existing = await db
    .select()
    .from(userApiKeys)
    .where(eq(userApiKeys.userId, userId))
    .limit(1);
  if (existing[0]) {
    await db
      .update(userApiKeys)
      .set({ encryptedKey: encrypted, createdAt: new Date() })
      .where(eq(userApiKeys.id, existing[0].id));
  } else {
    await db.insert(userApiKeys).values({ userId, encryptedKey: encrypted });
  }
  revalidatePath("/settings");
}

export async function removeApiKeyAction() {
  const userId = await requireUserId();
  await db.delete(userApiKeys).where(eq(userApiKeys.userId, userId));
  revalidatePath("/settings");
}
