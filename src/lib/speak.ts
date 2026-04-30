"use client";

import { acquireAudioSession, releaseAudioSession } from "./audio-session";

const MUTE_KEY = "voice_tts_muted";

// Ranked preference for the highest-quality free voice we can find.
// Earlier keywords win. Names vary across platforms — these cover the common
// "good" voices on iOS (Siri/Premium/Enhanced), macOS (Premium/Enhanced),
// Android Chrome (Network/Wavenet/Online/Neural), and desktop Chrome.
const PREFERRED_VOICE_KEYWORDS = [
  "Siri",
  "Premium",
  "Enhanced",
  "Neural",
  "Wavenet",
  "Studio",
  "Network",
  "Online",
  "Natural",
];

let cachedVoice: SpeechSynthesisVoice | null | undefined = undefined;

function pickVoice(): SpeechSynthesisVoice | null {
  if (cachedVoice !== undefined) return cachedVoice;
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    cachedVoice = null;
    return null;
  }
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) return null; // not loaded yet — try again next call

  const enUs = voices.filter((v) => v.lang === "en-US");
  const en = voices.filter((v) => v.lang.startsWith("en"));
  const pool = enUs.length > 0 ? enUs : en.length > 0 ? en : voices;

  // Avoid the explicitly low-quality "Compact" iOS voices when better exist.
  const nonCompact = pool.filter((v) => !/compact/i.test(v.name));
  const ranked = nonCompact.length > 0 ? nonCompact : pool;

  for (const keyword of PREFERRED_VOICE_KEYWORDS) {
    const match = ranked.find((v) => v.name.toLowerCase().includes(keyword.toLowerCase()));
    if (match) {
      cachedVoice = match;
      return match;
    }
  }

  // Fallback: any local voice in our pool (avoids server/network voices in
  // some browsers that may add latency), else first available.
  const local = ranked.find((v) => v.localService);
  cachedVoice = local ?? ranked[0] ?? null;
  return cachedVoice;
}

if (typeof window !== "undefined" && "speechSynthesis" in window) {
  // Voices load async on most browsers; refresh the pick when they arrive.
  window.speechSynthesis.addEventListener?.("voiceschanged", () => {
    cachedVoice = undefined;
  });
}

export function isMuted(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(MUTE_KEY) === "1";
}

export function setMuted(muted: boolean) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
}

export function speak(text: string, onEnd?: () => void) {
  if (typeof window === "undefined") return;
  if (isMuted()) {
    onEnd?.();
    return;
  }
  if (!("speechSynthesis" in window)) {
    onEnd?.();
    return;
  }
  const trimmed = text.trim();
  if (!trimmed) {
    onEnd?.();
    return;
  }
  // Skip long replies — TTS is for confirmation, not coaching.
  if (trimmed.split(/\s+/).length > 40) {
    onEnd?.();
    return;
  }
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(trimmed);
  const voice = pickVoice();
  if (voice) utter.voice = voice;
  utter.rate = 1.0;
  utter.pitch = 1;

  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    releaseAudioSession();
  };

  utter.onstart = () => acquireAudioSession();
  utter.onend = () => {
    release();
    onEnd?.();
  };
  utter.onerror = () => {
    release();
    onEnd?.();
  };

  window.speechSynthesis.speak(utter);
}

export function cancelSpeech() {
  if (typeof window === "undefined") return;
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
}
