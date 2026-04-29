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
  utter.rate = 1.05;
  utter.pitch = 1;
  if (onEnd) {
    utter.onend = onEnd;
    utter.onerror = onEnd;
  }
  window.speechSynthesis.speak(utter);
}

export function cancelSpeech() {
  if (typeof window === "undefined") return;
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
}
