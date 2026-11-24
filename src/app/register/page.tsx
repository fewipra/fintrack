import { AuthForm } from "@/components/auth/auth-form";
import { AuthShell } from "@/components/auth/auth-shell";
import { Suspense } from "react";
import { PublicAuthEntry } from "@/components/auth/server-auth-gate";
import { LoadingSession } from "@/components/auth/auth-status";

export const metadata = { title: "Create account" };

export default function RegisterPage() {
  return <Suspense fallback={<LoadingSession />}><PublicAuthEntry><AuthShell eyebrow="GET STARTED" title="Create a new account" description="Take the first step toward understanding your money better."><AuthForm mode="register" /></AuthShell></PublicAuthEntry></Suspense>;
}
