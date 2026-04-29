"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Volume2, VolumeX, MessageSquare } from "lucide-react";
import { WorkoutHeader } from "@/components/workout-header";
import { VoiceButton } from "@/components/voice-button";
import {
  useSpeechRecognition,
  normalizeTranscript,
} from "@/lib/use-speech-recognition";
import { cancelSpeech, isMuted, setMuted, speak } from "@/lib/speak";

type LoggedSet = {
  exerciseName: string;
  weight: number;
  sets: Array<{ set: number; reps: number }>;
};

export default function VoicePage() {
  const { messages, sendMessage, status } = useChat({
    transport: new DefaultChatTransport({ api: "/api/chat" }),
  });

  const initRef = useRef(false);
  const spokenIdsRef = useRef(new Set<string>());
  const [workoutName, setWorkoutName] = useState("Workout");
  const [workoutEnded, setWorkoutEnded] = useState(false);
  const [muted, setMutedState] = useState(false);
  const [lastTranscript, setLastTranscript] = useState("");

  const { status: recStatus, interim, error, start, stop } =
    useSpeechRecognition({ continuous: false });

  // Hydrate mute toggle from localStorage on mount.
  useEffect(() => {
    setMutedState(isMuted());
  }, []);

  // Greet on mount (mirrors /chat so the model loads workout context).
  useEffect(() => {
    if (initRef.current) return;
    initRef.current = true;
    fetch("/api/current-workout")
      .then((r) => r.json())
      .then((data) => {
        if (data.name) setWorkoutName(data.name);
        if (data.hasActiveSession && data.activeSession?.setsLogged > 0) {
          const names = data.activeSession.exerciseNames.slice(0, 3).join(", ");
          sendMessage({
            text: `I'm back. I already logged ${data.activeSession.exercisesLogged} exercises (${names}). What's next?`,
          });
        } else {
          sendMessage({ text: "Let's go" });
        }
      })
      .catch(() => sendMessage({ text: "Let's go" }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isStreaming = status === "streaming" || status === "submitted";

  // Detect end-of-workout so we can swap the mic for "Back to Today".
  useEffect(() => {
    for (const msg of messages) {
      for (const part of msg.parts) {
        if (
          part.type === "tool-endWorkout" &&
          part.state === "output-available"
        ) {
          const result = part.output as { completed?: boolean };
          if (result?.completed) setWorkoutEnded(true);
        }
      }
    }
  }, [messages]);

  // Speak the latest assistant text reply, once.
  useEffect(() => {
    if (muted) return;
    const last = messages[messages.length - 1];
    if (!last || last.role !== "assistant") return;
    if (isStreaming) return;
    if (spokenIdsRef.current.has(last.id)) return;
    const text = last.parts
      .filter((p) => p.type === "text")
      .map((p) => (p.type === "text" ? p.text : ""))
      .join(" ")
      .trim();
    if (text) {
      spokenIdsRef.current.add(last.id);
      speak(text);
    }
  }, [messages, isStreaming, muted]);

  // Pull the most recent logSets results out of the message log for the on-screen confirmation strip.
  const recentLogs = useMemo<LoggedSet[]>(() => {
    const logs: LoggedSet[] = [];
    for (const msg of messages) {
      for (const part of msg.parts) {
        if (
          part.type === "tool-logSets" &&
          part.state === "output-available"
        ) {
          logs.push(part.output as LoggedSet);
        }
      }
    }
    return logs.slice(-3).reverse();
  }, [messages]);

  function handleMicPress() {
    if (recStatus === "listening") {
      stop();
      return;
    }
    cancelSpeech();
    start((text) => {
      const cleaned = normalizeTranscript(text);
      if (!cleaned) return;
      setLastTranscript(cleaned);
      sendMessage({ text: cleaned });
    });
  }

  function toggleMute() {
    const next = !muted;
    setMutedState(next);
    setMuted(next);
    if (next) cancelSpeech();
  }

  return (
    <div className="flex h-[100dvh] flex-col">
      <WorkoutHeader workoutName={workoutName} />

      {/* Top bar: mute + jump to chat */}
      <div className="flex items-center justify-between border-b border-zinc-900 px-4 py-2 text-xs text-zinc-500">
        <button
          onClick={toggleMute}
          className="flex items-center gap-1.5 rounded-lg px-2 py-1 active:bg-zinc-800"
          aria-label={muted ? "Unmute spoken replies" : "Mute spoken replies"}
        >
          {muted ? (
            <VolumeX className="h-4 w-4" />
          ) : (
            <Volume2 className="h-4 w-4" />
          )}
          <span>{muted ? "Muted" : "Speaking"}</span>
        </button>
        <Link
          href="/chat"
          className="flex items-center gap-1.5 rounded-lg px-2 py-1 active:bg-zinc-800"
        >
          <MessageSquare className="h-4 w-4" />
          <span>Chat</span>
        </Link>
      </div>

      {/* Main area */}
      <div className="flex flex-1 flex-col items-center justify-between px-6 py-6">
        {/* Recent confirmations */}
        <div className="w-full max-w-md space-y-2">
          {recentLogs.length === 0 ? (
            <p className="text-center text-xs text-zinc-600">
              Tap the mic and say something like
              <br />
              <span className="font-mono text-zinc-400">
                &ldquo;bench 225, 5 5 4&rdquo;
              </span>
            </p>
          ) : (
            recentLogs.map((log, i) => (
              <div
                key={i}
                className="flex items-center justify-between rounded-xl border border-green-800/50 bg-green-950/30 px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-zinc-100">
                    {log.exerciseName}
                  </div>
                  <div className="font-mono text-xs text-zinc-400">
                    {log.weight} lb · {log.sets.map((s) => s.reps).join(", ")}
                  </div>
                </div>
                <span className="ml-2 text-green-400">✓</span>
              </div>
            ))
          )}
        </div>

        {/* Mic */}
        <div className="flex flex-col items-center gap-4">
          {workoutEnded ? (
            <Link
              href="/"
              className="rounded-xl bg-green-600 px-6 py-4 text-base font-semibold text-white active:bg-green-700"
            >
              Back to Today
            </Link>
          ) : (
            <VoiceButton
              status={recStatus}
              busy={isStreaming}
              onPress={handleMicPress}
            />
          )}
          <div className="min-h-[44px] text-center text-sm">
            {recStatus === "unsupported" ? (
              <span className="text-zinc-500">
                Voice input isn&apos;t supported in this browser.
                <br />
                Use the{" "}
                <Link href="/chat" className="underline">
                  chat tab
                </Link>{" "}
                instead.
              </span>
            ) : recStatus === "listening" ? (
              <span className="text-zinc-300">
                {interim || "Listening…"}
              </span>
            ) : isStreaming ? (
              <span className="text-zinc-500">Logging…</span>
            ) : lastTranscript ? (
              <span className="font-mono text-zinc-500">
                &ldquo;{lastTranscript}&rdquo;
              </span>
            ) : (
              <span className="text-zinc-600">Tap to talk</span>
            )}
          </div>
          {error && recStatus === "error" && (
            <span className="text-xs text-red-400">Mic error: {error}</span>
          )}
        </div>

        {/* Spacer for layout balance above bottom-nav (page itself hides nav, so this just gives breathing room) */}
        <div className="h-2" />
      </div>
    </div>
  );
}
