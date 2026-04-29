"use client";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { ArrowUp, Check, SkipForward, ChevronRight, HelpCircle } from "lucide-react";

interface ChatInputProps {
  onSend: (text: string) => void;
  disabled: boolean;
}

const chips = [
  { label: "done", icon: Check },
  { label: "skip exercise", icon: SkipForward },
  { label: "what's next", icon: ChevronRight },
  { label: "help", icon: HelpCircle },
] as const;

export function ChatInput({ onSend, disabled }: ChatInputProps) {
  const [input, setInput] = useState("");
  const [showHelp, setShowHelp] = useState(true);
  const [hasSent, setHasSent] = useState(false);

  function handleSend(text: string) {
    onSend(text);
    if (!hasSent) {
      setHasSent(true);
      setShowHelp(false);
    }
  }

  return (
    <div className="border-t border-zinc-800 bg-zinc-950 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]">
      {/* Format help hint — dismissible */}
      {showHelp && (
        <div className="mb-2.5 rounded-lg bg-zinc-800/50 border border-zinc-700/50 px-3 py-2 flex items-center justify-between gap-2">
          <p className="text-xs text-zinc-400">
            Type: <span className="text-zinc-200 font-mono">bench 225 5 5 4</span>
            <span className="text-zinc-500"> = exercise, weight, reps per set</span>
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
            disabled={disabled}
            className="shrink-0 flex items-center gap-1.5 rounded-full border border-zinc-700/80 bg-zinc-900 pl-3 pr-4 py-2 min-h-[40px] text-sm text-zinc-300 active:bg-zinc-700 active:scale-[0.97] transition-transform disabled:opacity-40"
          >
            <Icon className="h-3.5 w-3.5 text-zinc-500" />
            {label}
          </button>
        ))}
      </div>
      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (input.trim() && !disabled) {
            handleSend(input.trim());
            setInput("");
          }
        }}
        className="flex items-center gap-2"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="bench 225 5 5 4..."
          disabled={disabled}
          enterKeyHint="send"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          className="flex-1 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-base text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-500 focus:outline-none disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={disabled || !input.trim()}
          className={cn(
            "flex h-12 w-12 shrink-0 items-center justify-center rounded-xl transition-all active:scale-95",
            input.trim() && !disabled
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
