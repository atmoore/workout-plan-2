import { convertToModelMessages, streamText, UIMessage } from "ai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { auth } from "@clerk/nextjs/server";
import { buildSystemMessages } from "@/lib/chat-context";
import { db } from "@/db";
import { chatMessages, userApiKeys } from "@/db/schema";
import { getCurrentWorkout, ensureUserProfile } from "@/db/queries";
import { createChatTools, getOrCreateSession } from "@/lib/chat-tools";
import { decryptString } from "@/lib/crypto";
import { eq } from "drizzle-orm";

export const maxDuration = 60;

export async function POST(req: Request) {
  const { userId } = await auth();
  if (!userId) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }

  await ensureUserProfile(userId);

  const { messages }: { messages: UIMessage[] } = await req.json();

  let systemMessages: Awaited<ReturnType<typeof buildSystemMessages>>;
  let workoutData: Awaited<ReturnType<typeof getCurrentWorkout>>;
  try {
    workoutData = await getCurrentWorkout(userId);
    systemMessages = await buildSystemMessages(userId, workoutData);
  } catch (e) {
    console.error("Chat setup failed:", e);
    return Response.json({ error: "Failed to load workout data" }, { status: 500 });
  }

  // Save user message to DB
  const lastUserMsg = messages[messages.length - 1];
  if (lastUserMsg?.role === "user") {
    const session = await getOrCreateSession(userId, workoutData);
    const textPart = lastUserMsg.parts?.find((p: { type: string }) => p.type === "text");
    const textContent = textPart && "text" in textPart ? (textPart as { text: string }).text : "";
    if (textContent) {
      await db.insert(chatMessages).values({
        sessionId: session.id,
        role: "user",
        content: textContent,
      });
    }
  }

  // Pick the model: prefer the user's own Anthropic key if they've set one,
  // otherwise fall back to the AI Gateway billing on the platform.
  const [keyRow] = await db
    .select()
    .from(userApiKeys)
    .where(eq(userApiKeys.userId, userId))
    .limit(1);

  let model: Parameters<typeof streamText>[0]["model"];
  if (keyRow) {
    try {
      const apiKey = await decryptString(keyRow.encryptedKey);
      const anthropic = createAnthropic({ apiKey });
      model = anthropic("claude-sonnet-4-6");
      // Update lastUsedAt asynchronously — not awaited.
      db.update(userApiKeys)
        .set({ lastUsedAt: new Date() })
        .where(eq(userApiKeys.id, keyRow.id))
        .catch(() => {});
    } catch (e) {
      console.error("Failed to use user API key, falling back to gateway:", e);
      model = "anthropic/claude-sonnet-4.6";
    }
  } else {
    model = "anthropic/claude-sonnet-4.6";
  }

  const result = streamText({
    model,
    system: systemMessages,
    messages: await convertToModelMessages(messages),
    onFinish: async ({ text }) => {
      if (text) {
        try {
          const session = await getOrCreateSession(userId, workoutData);
          await db.insert(chatMessages).values({
            sessionId: session.id,
            role: "assistant",
            content: text,
          });
        } catch (e) {
          console.error("Failed to save assistant message:", e);
        }
      }
    },
    tools: createChatTools(userId, workoutData),
  });

  return result.toUIMessageStreamResponse({ originalMessages: messages });
}
