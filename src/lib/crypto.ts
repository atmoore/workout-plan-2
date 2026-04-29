// AES-GCM encryption for user-supplied API keys.
// Uses Web Crypto (available in Node 20+, Edge, and the browser).
// The master secret comes from env: WEB_CRYPTO_SECRET — base64-encoded 32-byte key.

const ALG = "AES-GCM" as const;
const IV_LEN = 12;

let cachedKey: Promise<CryptoKey> | null = null;

function getKey(): Promise<CryptoKey> {
  if (cachedKey) return cachedKey;
  const secret = process.env.WEB_CRYPTO_SECRET;
  if (!secret) {
    throw new Error("WEB_CRYPTO_SECRET env var is required for API-key encryption.");
  }
  const raw = Uint8Array.from(Buffer.from(secret, "base64"));
  if (raw.length !== 32) {
    throw new Error("WEB_CRYPTO_SECRET must be base64-encoded 32 bytes (256 bits).");
  }
  cachedKey = crypto.subtle.importKey(
    "raw",
    raw,
    { name: ALG },
    false,
    ["encrypt", "decrypt"],
  );
  return cachedKey;
}

export async function encryptString(plaintext: string): Promise<string> {
  const key = await getKey();
  const iv = crypto.getRandomValues(new Uint8Array(IV_LEN));
  const enc = new TextEncoder().encode(plaintext);
  const cipher = await crypto.subtle.encrypt({ name: ALG, iv }, key, enc);
  const out = new Uint8Array(iv.length + cipher.byteLength);
  out.set(iv, 0);
  out.set(new Uint8Array(cipher), iv.length);
  return Buffer.from(out).toString("base64");
}

export async function decryptString(payload: string): Promise<string> {
  const key = await getKey();
  const buf = Buffer.from(payload, "base64");
  const iv = buf.subarray(0, IV_LEN);
  const cipher = buf.subarray(IV_LEN);
  const plain = await crypto.subtle.decrypt({ name: ALG, iv }, key, cipher);
  return new TextDecoder().decode(plain);
}

// Simple last-4-chars preview for the settings UI.
export function maskKey(key: string): string {
  if (key.length <= 8) return "•".repeat(key.length);
  return "•".repeat(8) + key.slice(-4);
}
