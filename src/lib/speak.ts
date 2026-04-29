"use client";

const MUTE_KEY = "voice_tts_muted";

export function isMuted(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(MUTE_KEY) === "1";
}

export function setMuted(muted: boolean) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
}

export function speak(text: string) {
  if (typeof window === "undefined") return;
  if (isMuted()) return;
  if (!("speechSynthesis" in window)) return;
  const trimmed = text.trim();
  if (!trimmed) return;
  // Skip long replies — TTS is for confirmation, not coaching.
  if (trimmed.split(/\s+/).length > 20) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(trimmed);
  utter.rate = 1.05;
  utter.pitch = 1;
  window.speechSynthesis.speak(utter);
}

export function cancelSpeech() {
  if (typeof window === "undefined") return;
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
}
