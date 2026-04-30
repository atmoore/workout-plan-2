// Reads env vars at request time. Bracket access + a string variable defeat
// Turbopack/Next's static replacement of `process.env.X` literals at build time.
//
// Use this for any boolean flag or secret that shouldn't be baked into the
// bundle.

export function readEnv(name: string): string | undefined {
  // Disable static analysis: dynamic property access against a runtime string.
  // Trim — Vercel CLI's `echo "x" | vercel env add` stored values with a
  // trailing newline, which silently broke equality checks.
  const v = process.env[name];
  return v?.trim();
}

export function readBoolEnv(name: string): boolean {
  return readEnv(name) === "true";
}
