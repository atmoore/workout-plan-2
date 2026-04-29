"use client";

import { useState, useTransition } from "react";
import { Sparkles, Undo2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { revertPrescriptionAction } from "@/app/actions";

const typeColors: Record<string, string> = {
  push: "bg-red-900/50 text-red-300 border-red-800",
  pull: "bg-blue-900/50 text-blue-300 border-blue-800",
  legs: "bg-green-900/50 text-green-300 border-green-800",
  upper: "bg-purple-900/50 text-purple-300 border-purple-800",
  lower: "bg-amber-900/50 text-amber-300 border-amber-800",
  full: "bg-zinc-800/50 text-zinc-300 border-zinc-700",
};

interface Exercise {
  name: string;
  workingSets: number | null;
  reps: string | null;
  rpe: string | null;
  prescription: {
    id: number;
    prescribedWeight: number | null;
    source: string;
    reason: string | null;
  } | null;
}

interface WorkoutPreviewProps {
  name: string;
  type: string;
  exercises: Exercise[];
  isFuture: boolean;
}

export function WorkoutPreview({ name, type, exercises, isFuture }: WorkoutPreviewProps) {
  const badgeClass = typeColors[type?.toLowerCase() ?? "full"] ?? typeColors.full;
  const estimatedMinutes = exercises.length * 7;
  const adjustedCount = exercises.filter((ex) => ex.prescription).length;
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [reverting, startRevert] = useTransition();
  const [revertedIds, setRevertedIds] = useState<Set<number>>(new Set());

  function handleRevert(id: number) {
    setRevertedIds((prev) => new Set(prev).add(id));
    startRevert(async () => {
      await revertPrescriptionAction(id);
      setOpenIndex(null);
    });
  }

  return (
    <Card className="border-zinc-800 bg-zinc-900">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-zinc-50 text-lg">{name ?? "Workout"}</CardTitle>
          <Badge variant="outline" className={`capitalize text-xs ${badgeClass}`}>
            {type}
          </Badge>
        </div>
        <CardDescription className="text-zinc-400 text-sm">
          {exercises.length} exercises · ~{estimatedMinutes} min
          {adjustedCount > 0 && (
            <>
              {" · "}
              <span className="inline-flex items-center gap-1 text-violet-300">
                <Sparkles className="h-3 w-3" />
                {adjustedCount} adjusted
              </span>
            </>
          )}
          {isFuture && " · Coming up"}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-2">
          {exercises.map((ex, idx) => {
            const isAdjusted = !!ex.prescription;
            const isOpen = openIndex === idx;
            return (
              <div key={idx} className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => isAdjusted && setOpenIndex(isOpen ? null : idx)}
                  className={`flex w-full items-baseline justify-between gap-2 text-left text-sm ${
                    isAdjusted ? "active:opacity-70" : "cursor-default"
                  }`}
                >
                  <div className="flex items-baseline gap-2 min-w-0 flex-1">
                    <span className="font-mono text-xs text-zinc-500 w-5 shrink-0">{idx + 1}</span>
                    <span className="text-zinc-200 truncate">{ex.name}</span>
                    {isAdjusted && (
                      <Sparkles className="h-3 w-3 shrink-0 text-violet-400" aria-label="AI adjusted" />
                    )}
                  </div>
                  <span className="font-mono text-xs text-zinc-400 shrink-0">
                    {ex.prescription?.prescribedWeight !== null && ex.prescription?.prescribedWeight !== undefined
                      ? `${ex.prescription.prescribedWeight}× `
                      : ""}
                    {ex.workingSets}×{ex.reps || "?"}
                  </span>
                </button>
                {isAdjusted && isOpen && ex.prescription && (
                  <div className="ml-7 rounded-lg border border-violet-900/50 bg-violet-950/30 px-3 py-2 text-xs text-violet-200">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-1.5 text-violet-300/80 text-[10px] uppercase tracking-wider">
                        <Sparkles className="h-3 w-3" />
                        AI adjusted
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRevert(ex.prescription!.id);
                        }}
                        disabled={reverting || revertedIds.has(ex.prescription.id)}
                        className="flex items-center gap-1 rounded px-2 py-1 text-[10px] uppercase tracking-wider text-zinc-400 active:bg-zinc-800 disabled:opacity-40"
                      >
                        <Undo2 className="h-3 w-3" />
                        {revertedIds.has(ex.prescription.id) ? "Reverting…" : "Revert"}
                      </button>
                    </div>
                    {ex.prescription.reason ?? "Adjusted from the program template."}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
