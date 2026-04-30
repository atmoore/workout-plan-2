"use client";

// Refcounted MediaSession wrapper. We "own" the audio session whenever the mic
// is listening or TTS is speaking; once both stop, we release so the OS can
// resume background music (Spotify, Apple Music, etc.).
//
// Caveat: this is best-effort. iOS Safari doesn't reliably hand audio focus
// back to third-party apps after speechSynthesis. Android Chrome honors it
// more consistently. For a reliable handoff, integrate the Spotify Web API.

let activeCount = 0;

export function acquireAudioSession() {
  activeCount += 1;
  applyState();
}

export function releaseAudioSession() {
  activeCount = Math.max(0, activeCount - 1);
  applyState();
}

function applyState() {
  if (typeof navigator === "undefined") return;
  if (!("mediaSession" in navigator)) return;
  try {
    if (activeCount > 0) {
      navigator.mediaSession.playbackState = "playing";
    } else {
      navigator.mediaSession.playbackState = "none";
      navigator.mediaSession.metadata = null;
    }
  } catch {
    // mediaSession not fully supported — noop
  }
}
