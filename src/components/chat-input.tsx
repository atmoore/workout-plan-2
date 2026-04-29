"use client";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { ArrowUp, Check, SkipForward, ChevronRight, HelpCircle, Mic } from "lucide-react";
import {
  normalizeTranscript,
  useSpeechRecognition,
} from "@/lib/use-speech-recognition";
import { cancelSpeech } from "@/lib/speak";

interface ChatInputProps {
  onSend: (text: string) => void;
  disabled: boolean;
  // Increment to imperatively start the mic. Pair with continuous-voice mode
  // in the parent so the assistant's TTS reply auto-hands the floor back.
  autoListenTrigger?: number;
  // Notifies parent when a send originated from voice — lets the parent decide
  // whether to keep looping the mic after the next assistant reply.
  onVoiceSend?: () => void;
}

const chips = [
  { label: "done", icon: Check },
  { label: "skip exercise", icon: SkipForward },
  { label: "what's next", icon: ChevronRight },
  { label: "help", icon: HelpCircle },
] as const;

export function ChatInput({ onSend, disabled, autoListenTrigger, onVoiceSend }: ChatInputProps) {
  const [input, setInput] = useState("");
  const [showHelp, setShowHelp] = useState(true);
  const [hasSent, setHasSent] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const { status: recStatus, interim, error, start, stop } =
    useSpeechRecognition({ continuous: false });
  const listening = recStatus === "listening";
  const recSupported = recStatus !== "unsupported";

  function handleSend(text: string) {
    onSend(text);
    if (!hasSent) {
      setHasSent(true);
      setShowHelp(false);
    }
  }

  function toggleMic() {
    if (disabled) return;
    if (listening) {
      stop();
      return;
    }
    cancelSpeech();
    setInput("");
    start((finalText) => {
      const cleaned = normalizeTranscript(finalText);
      if (!cleaned) return;
      onVoiceSend?.();
      handleSend(cleaned);
      setInput("");
    });
  }

  // External trigger: parent bumps autoListenTrigger to start the mic without a user tap.
  // Used for continuous-voice mode after the assistant's TTS finishes.
  useEffect(() => {
    if (autoListenTrigger === undefined || autoListenTrigger === 0) return;
    if (disabled || listening || recStatus === "unsupported") return;
    cancelSpeech();
    setInput("");
    start((finalText) => {
      const cleaned = normalizeTranscript(finalText);
      if (!cleaned) return;
      onVoiceSend?.();
      handleSend(cleaned);
      setInput("");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoListenTrigger]);

  // Keep cleanup-on-unmount tidy: stop recognition if input unmounts mid-listen.
  useEffect(() => {
    return () => {
      if (recStatus === "listening") stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const placeholder = listening
    ? interim || "Listening…"
    : "bench 225 5 5 4...";

  return (
    <div className="border-t border-zinc-800 bg-zinc-950 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]">
      {/* Format help hint — dismissible */}
      {showHelp && (
        <div className="mb-2.5 rounded-lg bg-zinc-800/50 border border-zinc-700/50 px-3 py-2 flex items-center justify-between gap-2">
          <p className="text-xs text-zinc-400">
            Type or tap{" "}
            <Mic className="inline h-3 w-3 -mt-0.5 text-zinc-300" />:{" "}
            <span className="text-zinc-200 font-mono">bench 225 5 5 4</span>
          </p>
          <button
            onClick={() => setShowHelp(false)}
            className="text-[10px] text-zinc-600 shrink-0 px-2 py-1.5 rounded active:bg-zinc-700/50"
          >
            ✕
          </button>
        </div>
      )}
      {/* Quick chips */}
      <div className="flex gap-2 mb-2.5 overflow-x-auto scrollbar-hide">
        {chips.map(({ label, icon: Icon }) => (
          <button
            key={label}
            onClick={() => handleSend(label)}
            disabled={disabled || listening}
            className="shrink-0 flex items-center gap-1.5 rounded-full border border-zinc-700/80 bg-zinc-900 pl-3 pr-4 py-2 min-h-[40px] text-sm text-zinc-300 active:bg-zinc-700 active:scale-[0.97] transition-transform disabled:opacity-40"
          >
            <Icon className="h-3.5 w-3.5 text-zinc-500" />
            {label}
          </button>
        ))}
      </div>
      {/* Mic error toast */}
      {recStatus === "error" && error && (
        <div className="mb-2 rounded-lg bg-red-950/40 border border-red-800/60 px-3 py-2 text-xs text-red-300">
          Mic error: {error}. Tap mic to retry.
        </div>
      )}
      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (input.trim() && !disabled && !listening) {
            handleSend(input.trim());
            setInput("");
          }
        }}
        className="flex items-center gap-2"
      >
        {recSupported && (
          <button
            type="button"
            onClick={toggleMic}
            disabled={disabled}
            aria-label={listening ? "Stop listening" : "Start voice input"}
            className={cn(
              "relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl transition-all active:scale-95",
              listening
                ? "bg-red-600 text-white"
                : "bg-zinc-800 text-zinc-300 active:bg-zinc-700",
              disabled && "opacity-40",
            )}
          >
            {listening && (
              <span className="absolute inset-0 rounded-xl bg-red-500/40 animate-ping" />
            )}
            <Mic className="h-5 w-5" />
          </button>
        )}
        <input
          ref={inputRef}
          value={listening ? interim : input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={placeholder}
          disabled={disabled || listening}
          enterKeyHint="send"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          className={cn(
            "flex-1 rounded-xl border px-4 py-3 text-base placeholder:text-zinc-500 focus:outline-none disabled:opacity-50",
            listening
              ? "border-red-700/60 bg-red-950/20 text-zinc-100"
              : "border-zinc-700 bg-zinc-900 text-zinc-100 focus:border-zinc-500",
          )}
        />
        <button
          type="submit"
          disabled={disabled || !input.trim() || listening}
          className={cn(
            "flex h-12 w-12 shrink-0 items-center justify-center rounded-xl transition-all active:scale-95",
            input.trim() && !disabled && !listening
              ? "bg-zinc-100 text-zinc-900"
              : "bg-zinc-800 text-zinc-500"
          )}
        >
          <ArrowUp className="h-5 w-5" />
        </button>
      </form>
    </div>
  );
}
