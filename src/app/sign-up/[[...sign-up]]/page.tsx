import { SignUp } from "@clerk/nextjs";
import { SINGLE_USER_MODE } from "@/lib/auth";
import { redirect } from "next/navigation";

export default function Page() {
  if (SINGLE_USER_MODE) redirect("/");
  return (
    <div className="flex min-h-[100dvh] items-center justify-center px-4 py-8">
      <SignUp />
    </div>
  );
}
