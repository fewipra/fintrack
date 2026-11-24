import { AuthForm } from "@/components/auth/auth-form";
import { AuthShell } from "@/components/auth/auth-shell";
import { Suspense } from "react";
import { PublicAuthEntry } from "@/components/auth/server-auth-gate";
import { LoadingSession } from "@/components/auth/auth-status";

export const metadata = { title: "Sign in" };

export default function LoginPage() {
  return <Suspense fallback={<LoadingSession />}><PublicAuthEntry><AuthShell eyebrow="WELCOME BACK" title="Sign in to your account" description="Continue tracking your finances from where you left off."><AuthForm mode="login" /></AuthShell></PublicAuthEntry></Suspense>;
}
