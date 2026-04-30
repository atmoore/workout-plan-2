import { redirect } from "next/navigation";

export default async function Page() {
  if (process.env.SINGLE_USER_MODE === "true") redirect("/");
  const { SignUp } = await import("@clerk/nextjs");
  return (
    <div className="flex min-h-[100dvh] items-center justify-center px-4 py-8">
      <SignUp />
    </div>
  );
}
