"use client";

import { Mic, MicOff, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SpeechStatus } from "@/lib/use-speech-recognition";

interface VoiceButtonProps {
  status: SpeechStatus;
  busy: boolean;
  onPress: () => void;
}

export function VoiceButton({ status, busy, onPress }: VoiceButtonProps) {
  const listening = status === "listening";
  const unsupported = status === "unsupported";

  return (
    <button
      onClick={onPress}
      disabled={unsupported}
      aria-label={listening ? "Stop listening" : "Start listening"}
      className={cn(
        "relative flex h-40 w-40 items-center justify-center rounded-full transition-all active:scale-95",
        listening
          ? "bg-red-600 shadow-[0_0_0_12px_rgba(220,38,38,0.18)]"
          : unsupported
          ? "bg-zinc-800 text-zinc-500"
          : "bg-zinc-100 text-zinc-900",
      )}
    >
      {listening && (
        <span className="absolute inset-0 rounded-full bg-red-500/40 animate-ping" />
      )}
      {busy ? (
        <Loader2 className="h-12 w-12 animate-spin text-zinc-100" />
      ) : unsupported ? (
        <MicOff className="h-12 w-12" />
      ) : (
        <Mic className={cn("h-12 w-12", listening && "text-white")} />
      )}
    </button>
  );
}
