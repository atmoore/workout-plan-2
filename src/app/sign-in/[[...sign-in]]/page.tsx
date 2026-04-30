import { redirect } from "next/navigation";
import { isSingleUserMode } from "@/lib/auth";

export default async function Page() {
  if (isSingleUserMode()) redirect("/");
  // Lazy-import Clerk only when actually needed.
  const { SignIn } = await import("@clerk/nextjs");
  return (
    <div className="flex min-h-[100dvh] items-center justify-center px-4 py-8">
      <SignIn />
    </div>
  );
}
