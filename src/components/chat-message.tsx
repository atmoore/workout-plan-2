"use client";

import { cn } from "@/lib/utils";
import type { UIMessage } from "ai";
import { MessageResponse } from "@/components/ai-elements/message";

/* ── Tool result cards (rendered outside message bubble) ───────────── */

function LoggedCard({
  result,
}: {
  result: {
    exerciseName: string;
    weight: number;
    sets: Array<{ set: number; reps: number }>;
  };
}) {
  const totalReps = result.sets.reduce((s, r) => s + r.reps, 0);
  return (
    <div className="rounded-xl border border-green-800/60 bg-green-950/40 p-3">
      <div className="flex items-center gap-2 mb-1.5">
        <div className="flex h-5 w-5 items-center justify-center rounded-full bg-green-500/20">
          <span className="text-green-400 text-xs">✓</span>
        </div>
        <span className="text-[10px] font-semibold uppercase tracking-widest text-green-400/80">
          Logged
        </span>
      </div>
      <div className="text-sm font-semibold text-zinc-100">
        {result.exerciseName}
      </div>
      <div className="mt-1 flex items-baseline gap-1.5 text-xs text-zinc-400">
        <span className="font-mono text-zinc-200">{result.weight}</span> lbs
        <span className="text-zinc-600">·</span>
        <span className="font-mono text-zinc-200">{result.sets.map((s) => s.reps).join(", ")}</span> reps
        <span className="text-zinc-600">·</span>
        <span className="text-zinc-500">{totalReps} total</span>
      </div>
    </div>
  );
}

function EndWorkoutCard({
  result,
}: {
  result: {
    completed: boolean;
    duration: number;
    totalSets: number;
    exercisesLogged: number;
  };
}) {
  return (
    <div className="rounded-xl border border-green-700/60 bg-gradient-to-b from-green-950/60 to-green-950/30 p-4">
      <div className="text-base font-bold text-green-400 mb-2">
        Workout Complete
      </div>
      <div className="flex gap-4 text-center">
        {[
          { value: `${result.duration}`, label: "min" },
          { value: `${result.exercisesLogged}`, label: "exercises" },
          { value: `${result.totalSets}`, label: "sets" },
        ].map((stat) => (
          <div key={stat.label}>
            <div className="text-lg font-bold font-mono text-green-200">
              {stat.value}
            </div>
            <div className="text-[10px] uppercase tracking-wider text-green-400/60">
              {stat.label}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function EditLogCard({
  result,
}: {
  result: {
    success: boolean;
    action?: string;
    exerciseName?: string;
    error?: string;
    setsRemoved?: number;
    newWeight?: number;
    newReps?: number[];
  };
}) {
  if (!result.success) {
    return (
      <div className="rounded-xl border border-red-800/60 bg-red-950/30 p-3 text-sm text-red-200">
        {result.error}
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-amber-800/60 bg-amber-950/30 p-3">
      <div className="flex items-center gap-2 mb-1">
        <span className="text-amber-400 text-xs">
          {result.action === "deleted" ? "✕" : "✎"}
        </span>
        <span className="text-[10px] font-semibold uppercase tracking-widest text-amber-400/80">
          {result.action === "deleted" ? "Removed" : "Corrected"}
        </span>
      </div>
      <div className="text-sm text-amber-200">
        {result.exerciseName}
        {result.action === "deleted" &&
          ` — ${result.setsRemoved} set${result.setsRemoved !== 1 ? "s" : ""} removed`}
        {result.action === "edited" &&
          `: ${result.newWeight} lbs × ${result.newReps?.join(", ")}`}
      </div>
    </div>
  );
}

function PlateCard({
  result,
}: {
  result: {
    targetWeight?: number;
    barWeight?: number;
    perSide?: Array<{ plate: number; count: number }>;
    error?: string;
    note?: string;
  };
}) {
  if (result.error) {
    return (
      <div className="rounded-xl border border-red-800/60 bg-red-950/30 p-3 text-sm text-red-200">
        {result.error}
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-zinc-700/60 bg-zinc-900/80 p-3">
      <div className="text-[10px] font-semibold uppercase tracking-widest text-zinc-500 mb-1.5">
        Load each side
      </div>
      <div className="flex items-baseline gap-2 font-mono">
        <span className="text-lg font-bold text-zinc-100">
          {result.targetWeight}
        </span>
        <span className="text-xs text-zinc-500">lbs total</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {result.perSide?.map((p, j) => (
          <div
            key={j}
            className="rounded-lg border border-zinc-700/50 bg-zinc-800 px-2.5 py-1 font-mono text-xs text-zinc-200"
          >
            {p.count}×{p.plate}
          </div>
        ))}
      </div>
      {result.note && (
        <div className="mt-2 text-xs text-amber-400/80">{result.note}</div>
      )}
    </div>
  );
}

/* ── Main message component ────────────────────────────────────────── */

export function ChatMessage({ message }: { message: UIMessage }) {
  const isUser = message.role === "user";

  // Collapse all visible text parts into one string. Rendering multiple
  // <Streamdown> siblings was causing internal-key collisions during streaming
  // because each instance hashes its own AST nodes; one instance per message
  // sidesteps that.
  const text = message.parts
    .filter((p) => p.type === "text")
    .map((p) => (p.type === "text" ? p.text : ""))
    .join("\n\n")
    .trim();
  const hasText = text.replace(/\*+/g, "").trim().length > 0;
  const toolParts = message.parts.filter((p) => p.type !== "text");

  return (
    <div
      className={cn(
        "flex w-full flex-col gap-2",
        isUser ? "items-end" : "items-start"
      )}
    >
      {/* Text bubble */}
      {hasText && (
        <div
          className={cn(
            "max-w-[85%] rounded-2xl px-4 py-2.5 text-sm",
            isUser
              ? "bg-zinc-100 text-zinc-900"
              : "bg-zinc-800 text-zinc-100"
          )}
        >
          {isUser ? (
            <span className="whitespace-pre-wrap">{text}</span>
          ) : (
            <MessageResponse>{text}</MessageResponse>
          )}
        </div>
      )}

      {/* Tool result cards — rendered outside the bubble for breathing room */}
      {toolParts.map((part, i) => {
        // Use toolCallId when present so keys are stable across streaming
        // re-renders. Fall back to index for parts that don't carry one.
        const key =
          "toolCallId" in part && typeof part.toolCallId === "string"
            ? part.toolCallId
            : `part-${i}`;

        if (part.type === "tool-logSets" && part.state === "output-available") {
          return (
            <div key={key} className="w-[85%]">
              <LoggedCard
                result={
                  part.output as {
                    exerciseName: string;
                    weight: number;
                    sets: Array<{ set: number; reps: number }>;
                  }
                }
              />
            </div>
          );
        }
        if (
          part.type === "tool-endWorkout" &&
          part.state === "output-available"
        ) {
          return (
            <div key={key} className="w-[85%]">
              <EndWorkoutCard
                result={
                  part.output as {
                    completed: boolean;
                    duration: number;
                    totalSets: number;
                    exercisesLogged: number;
                  }
                }
              />
            </div>
          );
        }
        if (
          part.type === "tool-editLastLog" &&
          part.state === "output-available"
        ) {
          return (
            <div key={key} className="w-[85%]">
              <EditLogCard
                result={
                  part.output as {
                    success: boolean;
                    action?: string;
                    exerciseName?: string;
                    error?: string;
                    setsRemoved?: number;
                    newWeight?: number;
                    newReps?: number[];
                  }
                }
              />
            </div>
          );
        }
        if (
          part.type === "tool-calculatePlates" &&
          part.state === "output-available"
        ) {
          return (
            <div key={key} className="w-[85%]">
              <PlateCard
                result={
                  part.output as {
                    targetWeight?: number;
                    barWeight?: number;
                    perSide?: Array<{ plate: number; count: number }>;
                    error?: string;
                    note?: string;
                  }
                }
              />
            </div>
          );
        }
        return null;
      })}
    </div>
  );
}
