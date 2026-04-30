"use client";

import { useState, useTransition } from "react";
import dynamic from "next/dynamic";
import { Key, Check, AlertTriangle, ExternalLink } from "lucide-react";
import { saveApiKeyAction, removeApiKeyAction } from "@/app/actions";

// Lazy-load Clerk's UserButton — never instantiated in single-user mode,
// avoids hitting Clerk's env validation on import.
const UserButton = dynamic(() => import("@clerk/nextjs").then((m) => m.UserButton), {
  ssr: false,
});

interface SettingsClientProps {
  hasKey: boolean;
  createdAt: string | null;
  lastUsedAt: string | null;
  singleUserMode: boolean;
}

export function SettingsClient({ hasKey, createdAt, lastUsedAt, singleUserMode }: SettingsClientProps) {
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleSave() {
    setError(null);
    if (!input.trim()) return;
    startTransition(async () => {
      try {
        await saveApiKeyAction(input.trim());
        setInput("");
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to save key.");
      }
    });
  }

  function handleRemove() {
    if (!confirm("Remove your API key? Future chats will fall back to the platform's billing.")) return;
    startTransition(async () => {
      try {
        await removeApiKeyAction();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to remove key.");
      }
    });
  }

  return (
    <div className="flex flex-col gap-6 px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom,0px))]">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-zinc-50 tracking-tight">Settings</h1>
        {!singleUserMode && <UserButton />}
      </div>

      {/* API Key section */}
      <section className="flex flex-col gap-3 rounded-xl border border-zinc-800 bg-zinc-900 p-4">
        <div className="flex items-center gap-2">
          <Key className="h-4 w-4 text-zinc-400" />
          <h2 className="text-sm font-semibold text-zinc-100">Anthropic API Key (BYOK)</h2>
        </div>

        <p className="text-xs text-zinc-400 leading-relaxed">
          Provide your own Anthropic API key to bill Claude usage to your account
          instead of the shared platform pool. Your key is encrypted at rest with
          AES-GCM and only decrypted when sending requests to Claude.
        </p>

        <a
          href="https://console.anthropic.com/settings/keys"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-xs text-violet-400 hover:underline"
        >
          Get a key from console.anthropic.com
          <ExternalLink className="h-3 w-3" />
        </a>

        {hasKey ? (
          <div className="flex flex-col gap-2 rounded-lg border border-emerald-900/40 bg-emerald-950/20 p-3">
            <div className="flex items-center gap-2 text-xs text-emerald-300">
              <Check className="h-3.5 w-3.5" />
              Key on file{createdAt ? ` · added ${new Date(createdAt).toLocaleDateString()}` : ""}
            </div>
            {lastUsedAt && (
              <div className="text-[10px] text-emerald-400/70">
                Last used {new Date(lastUsedAt).toLocaleString()}
              </div>
            )}
            <button
              onClick={handleRemove}
              disabled={pending}
              className="self-start rounded-md border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs text-zinc-300 active:bg-zinc-700 disabled:opacity-50"
            >
              {pending ? "Removing…" : "Remove key"}
            </button>
          </div>
        ) : null}

        <div className="flex flex-col gap-2">
          <label className="text-xs text-zinc-400">
            {hasKey ? "Replace key" : "Paste your key"}
          </label>
          <input
            type="password"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="sk-ant-..."
            autoComplete="off"
            spellCheck={false}
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none"
          />
          <button
            onClick={handleSave}
            disabled={pending || !input.trim()}
            className="rounded-lg bg-zinc-100 px-4 py-2 text-sm font-semibold text-zinc-900 active:bg-zinc-300 disabled:opacity-40"
          >
            {pending ? "Saving…" : hasKey ? "Replace key" : "Save key"}
          </button>
          {error && (
            <div className="flex items-start gap-1.5 text-xs text-red-400">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
