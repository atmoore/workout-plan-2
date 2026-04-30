// Temporary debug endpoint — remove after diagnosis.
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const indirect = "SINGLE_USER_MODE";
  return Response.json({
    direct_literal: process.env.SINGLE_USER_MODE ?? null,
    indirect_bracket: process.env[indirect] ?? null,
    has_clerk_pub: !!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
    has_clerk_secret: !!process.env.CLERK_SECRET_KEY,
    has_crypto_secret: !!process.env.WEB_CRYPTO_SECRET,
    has_db: !!process.env.DATABASE_URL,
  });
}
