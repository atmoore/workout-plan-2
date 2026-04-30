"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { acquireAudioSession, releaseAudioSession } from "./audio-session";

type SpeechRecognitionEventLike = {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
};

type SpeechRecognitionInstance = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  }
}

const NUMBER_WORDS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const SCALES: Record<string, number> = { hundred: 100, thousand: 1000 };

const EXERCISE_ALIASES: Array<[RegExp, string]> = [
  [/\br\.?\s*d\.?\s*l\.?s?\b/gi, "rdl"],
  [/\bromanian\s+deadlift(s)?\b/gi, "rdl"],
  [/\bo\.?\s*h\.?\s*p\.?\b/gi, "ohp"],
  [/\boverhead\s+press\b/gi, "ohp"],
  [/\bd\.?\s*b\.?\b/gi, "db"],
  [/\bb\.?\s*b\.?\b/gi, "bb"],
];

// Parse spoken number sequences ("two hundred twenty five" → 225, "two twenty five" → 225).
// Limited to a single contiguous run; preserves original token spacing.
function wordsToNumbers(text: string): string {
  const tokens = text.split(/\s+/);
  const out: string[] = [];
  let i = 0;
  while (i < tokens.length) {
    const buf: number[] = [];
    let j = i;
    while (j < tokens.length) {
      const t = tokens[j].toLowerCase().replace(/[.,!?]/g, "");
      if (t in NUMBER_WORDS) {
        buf.push(NUMBER_WORDS[t]);
        j++;
      } else if (t in SCALES) {
        buf.push(-SCALES[t]); // marker for scale
        j++;
      } else if (t === "and" && buf.length > 0) {
        j++;
      } else {
        break;
      }
    }
    if (buf.length === 0) {
      out.push(tokens[i]);
      i++;
      continue;
    }

    // Heuristic combine. Two passes:
    //   1) apply scales (hundred, thousand) — the value before scale multiplies it.
    //   2) sum remaining parts that are decreasing in magnitude; otherwise emit separate numbers.
    const withScales: number[] = [];
    let k = 0;
    while (k < buf.length) {
      const v = buf[k];
      if (v < 0) {
        const scale = -v;
        const prev = withScales.pop() ?? 1;
        withScales.push(prev * scale);
        k++;
      } else {
        withScales.push(v);
        k++;
      }
    }

    const numbers: number[] = [];
    let acc = withScales[0];
    for (let m = 1; m < withScales.length; m++) {
      const v = withScales[m];
      if (v < acc) {
        acc += v;
      } else {
        numbers.push(acc);
        acc = v;
      }
    }
    numbers.push(acc);

    out.push(...numbers.map((n) => String(n)));
    i = j;
  }
  return out.join(" ");
}

export function normalizeTranscript(raw: string): string {
  let s = raw.trim();
  if (!s) return s;
  for (const [re, replacement] of EXERCISE_ALIASES) {
    s = s.replace(re, replacement);
  }
  s = wordsToNumbers(s);
  // Collapse "x" between numbers (e.g., "225 x 5") → just spaces, since chat parses space-separated.
  s = s.replace(/(\d)\s*[x×]\s*(\d)/gi, "$1 $2");
  s = s.replace(/[.,!?]+$/g, "");
  s = s.replace(/\s+/g, " ").trim();
  return s;
}

export type SpeechStatus = "idle" | "listening" | "unsupported" | "error";

const NEVER_CHANGES = () => () => {};
const getSupportedClient = () =>
  typeof window !== "undefined" &&
  Boolean(window.SpeechRecognition ?? window.webkitSpeechRecognition);
const getSupportedServer = () => true;

export function useSpeechRecognition(opts?: { continuous?: boolean }) {
  const supported = useSyncExternalStore(
    NEVER_CHANGES,
    getSupportedClient,
    getSupportedServer,
  );
  const [runtimeStatus, setRuntimeStatus] = useState<SpeechStatus>("idle");
  const status: SpeechStatus = supported ? runtimeStatus : "unsupported";
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<SpeechRecognitionInstance | null>(null);
  const finalHandlerRef = useRef<((text: string) => void) | null>(null);
  const wantsListeningRef = useRef(false);
  // Tracks whether we currently hold the shared audio session. Decoupled from
  // wantsListeningRef so we can release on errors/cleanup without losing the
  // user's intent, and re-acquire cleanly on retry.
  const heldSessionRef = useRef(false);
  const acquire = () => {
    if (!heldSessionRef.current) {
      heldSessionRef.current = true;
      acquireAudioSession();
    }
  };
  const release = () => {
    if (heldSessionRef.current) {
      heldSessionRef.current = false;
      releaseAudioSession();
    }
  };

  useEffect(() => {
    if (!supported) return;
    const Ctor =
      typeof window !== "undefined"
        ? window.SpeechRecognition ?? window.webkitSpeechRecognition
        : undefined;
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = "en-US";
    rec.continuous = opts?.continuous ?? false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onstart = () => setRuntimeStatus("listening");
    rec.onerror = (e) => {
      setError(e.error || "speech_error");
      setRuntimeStatus("error");
      release();
    };
    rec.onend = () => {
      setInterim("");
      if (wantsListeningRef.current) {
        try {
          rec.start();
          return;
        } catch {
          // fallthrough to idle
        }
      }
      setRuntimeStatus("idle");
      release();
    };
    rec.onresult = (event) => {
      let interimText = "";
      let finalText = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const r = event.results[i];
        const t = r[0].transcript;
        if (r.isFinal) finalText += t;
        else interimText += t;
      }
      if (interimText) setInterim(interimText);
      if (finalText) {
        setInterim("");
        const normalized = normalizeTranscript(finalText);
        if (normalized) finalHandlerRef.current?.(normalized);
      }
    };

    recRef.current = rec;
    return () => {
      wantsListeningRef.current = false;
      try { rec.abort(); } catch { /* noop */ }
      recRef.current = null;
      release();
    };
  }, [supported, opts?.continuous]);

  const start = useCallback((onFinal: (text: string) => void) => {
    if (!supported) return;
    finalHandlerRef.current = onFinal;
    setError(null);
    wantsListeningRef.current = true;
    acquire();
    try {
      recRef.current?.start();
    } catch {
      // already started — ignore
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supported]);

  const stop = useCallback(() => {
    wantsListeningRef.current = false;
    try {
      recRef.current?.stop();
    } catch {
      // noop
    }
    release();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { status, interim, error, start, stop };
}
