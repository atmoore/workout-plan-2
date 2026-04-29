import { getExerciseProgressData } from "@/db/queries";
import { auth } from "@clerk/nextjs/server";
import { NextRequest } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return Response.json({ data: [] }, { status: 401 });
  const name = req.nextUrl.searchParams.get("name");
  if (!name) return Response.json({ data: [] });
  const data = await getExerciseProgressData(userId, name);
  return Response.json({ data });
}
