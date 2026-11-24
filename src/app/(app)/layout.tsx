import { AppShell } from "@/components/app/app-shell";
import { Suspense } from "react";
import { ServerAuthGate } from "@/components/auth/server-auth-gate";
import { LoadingSession } from "@/components/auth/auth-status";

// Protected content waits for a fresh server session check before rendering.
export const instant = false;

export default function AuthenticatedLayout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<LoadingSession />}><ServerAuthGate><AppShell>{children}</AppShell></ServerAuthGate></Suspense>;
}
