"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Volume2, VolumeX, Mic, MicOff } from "lucide-react";
import { ChatMessage } from "@/components/chat-message";
import { ChatInput } from "@/components/chat-input";
import { WorkoutHeader } from "@/components/workout-header";
import { cancelSpeech, isMuted, setMuted, speak } from "@/lib/speak";

export default function ChatPage() {
  const { messages, sendMessage, status } = useChat({
    transport: new DefaultChatTransport({ api: "/api/chat" }),
  });

  const scrollRef = useRef<HTMLDivElement>(null);
  const initRef = useRef(false);
  const spokenIdsRef = useRef(new Set<string>());
  const [workoutName, setWorkoutName] = useState("Workout");
  const [workoutEnded, setWorkoutEnded] = useState(false);
  const [muted, setMutedState] = useState(false);
  const [voiceLoop, setVoiceLoop] = useState(false);
  const [autoListenTrigger, setAutoListenTrigger] = useState(0);
  const lastSentViaVoiceRef = useRef(false);

  useEffect(() => {
    setMutedState(isMuted());
    if (typeof window !== "undefined") {
      setVoiceLoop(window.localStorage.getItem("voice_loop_mode") === "1");
    }
  }, []);

  function toggleVoiceLoop() {
    setVoiceLoop((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        window.localStorage.setItem("voice_loop_mode", next ? "1" : "0");
      }
      return next;
    });
  }

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "instant" });
  }, [messages]);

  // Detect workout end from tool results in messages
  useEffect(() => {
    for (const msg of messages) {
      for (const part of msg.parts) {
        if (
          part.type === "tool-endWorkout" &&
          part.state === "output-available"
        ) {
          const result = part.output as { completed?: boolean };
          if (result?.completed) {
            setWorkoutEnded(true);
          }
        }
      }
    }
  }, [messages]);

  // Speak each completed assistant reply once. Also drive the continuous-voice loop:
  // when TTS ends and the last user turn came from the mic (and loop mode is on),
  // automatically reopen the mic so the user doesn't need to tap.
  const isStreaming = status === "streaming" || status === "submitted";
  useEffect(() => {
    const last = messages[messages.length - 1];
    if (!last || last.role !== "assistant") return;
    if (isStreaming) return;
    if (spokenIdsRef.current.has(last.id)) return;
    const text = last.parts
      .filter((p) => p.type === "text")
      .map((p) => (p.type === "text" ? p.text : ""))
      .join(" ")
      .trim();

    spokenIdsRef.current.add(last.id);
    const shouldRelisten = voiceLoop && lastSentViaVoiceRef.current && !workoutEnded;
    const onSpeechEnd = shouldRelisten
      ? () => setAutoListenTrigger((n) => n + 1)
      : undefined;

    if (muted || !text) {
      onSpeechEnd?.();
      return;
    }
    speak(text, onSpeechEnd);
  }, [messages, isStreaming, muted, voiceLoop, workoutEnded]);

  // Fetch workout name and auto-send greeting on mount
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
      .catch(() => {
        sendMessage({ text: "Let's go" });
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggleMute() {
    const next = !muted;
    setMutedState(next);
    setMuted(next);
    if (next) cancelSpeech();
  }

  return (
    <div className="flex h-[100dvh] flex-col">
      <WorkoutHeader workoutName={workoutName} />
      <div className="flex items-center justify-end gap-2 border-b border-zinc-900 px-4 py-1.5">
        <button
          onClick={toggleVoiceLoop}
          className={`flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs active:bg-zinc-800 ${
            voiceLoop ? "text-emerald-400" : "text-zinc-500"
          }`}
          aria-label={voiceLoop ? "Disable continuous voice" : "Enable continuous voice"}
          title="Continuous voice: assistant replies, then mic auto-resumes"
        >
          {voiceLoop ? (
            <Mic className="h-4 w-4" />
          ) : (
            <MicOff className="h-4 w-4" />
          )}
          <span>{voiceLoop ? "Hands-free" : "Tap-to-talk"}</span>
        </button>
        <button
          onClick={toggleMute}
          className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-zinc-500 active:bg-zinc-800"
          aria-label={muted ? "Unmute spoken replies" : "Mute spoken replies"}
        >
          {muted ? (
            <VolumeX className="h-4 w-4" />
          ) : (
            <Volume2 className="h-4 w-4" />
          )}
          <span>{muted ? "Muted" : "Speaking"}</span>
        </button>
      </div>
      <div ref={scrollRef} className="flex-1 overflow-y-auto overscroll-y-contain px-4 py-4 space-y-3">
        {messages
          .filter((m) => m.role !== "system")
          .map((message) => (
            <ChatMessage key={message.id} message={message} />
          ))}
        {isStreaming && messages[messages.length - 1]?.role !== "assistant" && (
          <div className="flex justify-start">
            <div className="rounded-2xl bg-zinc-800 px-4 py-3 text-sm text-zinc-400">
              <span className="inline-flex gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-zinc-500 animate-[pulse_1.4s_ease-in-out_infinite]" />
                <span className="h-1.5 w-1.5 rounded-full bg-zinc-500 animate-[pulse_1.4s_ease-in-out_0.2s_infinite]" />
                <span className="h-1.5 w-1.5 rounded-full bg-zinc-500 animate-[pulse_1.4s_ease-in-out_0.4s_infinite]" />
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Post-workout: show "Back to Today" instead of input */}
      {workoutEnded ? (
        <div className="border-t border-green-900/40 bg-gradient-to-t from-green-950/20 to-zinc-950 px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
          <Link
            href="/"
            className="block w-full rounded-xl bg-green-600 px-4 py-3.5 text-center text-base font-semibold text-white active:bg-green-700 active:scale-[0.98] transition-transform"
          >
            Back to Today
          </Link>
        </div>
      ) : (
        <ChatInput
          onSend={(text) => {
            lastSentViaVoiceRef.current = false;
            sendMessage({ text });
          }}
          disabled={isStreaming}
          autoListenTrigger={autoListenTrigger}
          onVoiceSend={() => {
            lastSentViaVoiceRef.current = true;
          }}
        />
      )}
    </div>
  );
}
