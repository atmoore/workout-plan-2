import { getUserId, isSingleUserMode } from "@/lib/auth";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { userApiKeys } from "@/db/schema";
import { eq } from "drizzle-orm";
import { SettingsClient } from "./settings-client";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const userId = await getUserId();
  if (!userId) redirect("/sign-in");

  const [keyRow] = await db
    .select({
      hasKey: userApiKeys.id,
      createdAt: userApiKeys.createdAt,
      lastUsedAt: userApiKeys.lastUsedAt,
    })
    .from(userApiKeys)
    .where(eq(userApiKeys.userId, userId))
    .limit(1);

  return (
    <SettingsClient
      hasKey={!!keyRow}
      createdAt={keyRow?.createdAt?.toISOString() ?? null}
      lastUsedAt={keyRow?.lastUsedAt?.toISOString() ?? null}
      singleUserMode={isSingleUserMode()}
    />
  );
}
