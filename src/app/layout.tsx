import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";
import { cn } from "@/lib/utils";
import { BottomNav } from "@/components/bottom-nav";

export const metadata: Metadata = {
  title: "PPL Tracker",
  description: "AI-powered workout companion",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "PPL Tracker",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#09090b",
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const shell = (
    <html lang="en" className={cn("dark", GeistSans.variable, GeistMono.variable, "font-sans")}>
      <body className="font-sans antialiased bg-zinc-950 text-zinc-50">
        <main className="mx-auto max-w-md">
          {children}
        </main>
        <BottomNav />
      </body>
    </html>
  );

  // Read at request time via dynamic property access, not module load —
  // Turbopack inlines `process.env.X` literals during build, so we need an
  // indirection to keep this honest at runtime.
  const { isSingleUserMode } = await import("@/lib/auth");
  if (isSingleUserMode()) return shell;

  // Lazy-import Clerk only when we actually need it. Top-level imports of
  // @clerk/nextjs cause it to validate env vars at module load, which breaks
  // single-user deployments.
  const { ClerkProvider } = await import("@clerk/nextjs");
  return (
    <ClerkProvider
      appearance={{
        variables: {
          colorPrimary: "#fafafa",
          colorBackground: "#09090b",
          colorText: "#fafafa",
          colorTextSecondary: "#a1a1aa",
          colorInputBackground: "#18181b",
          colorInputText: "#fafafa",
        },
      }}
    >
      {shell}
    </ClerkProvider>
  );
}
