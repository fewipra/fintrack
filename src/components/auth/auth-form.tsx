"use client";

import Link from "next/link";
import { ArrowRight, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { type FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

import { useAuth } from "@/lib/auth";
import { ConfigurationRequired } from "@/components/auth/auth-status";

type Mode = "login" | "register";
const isValidEmail = (email: string) => /^\S+@\S+\.\S+$/.test(email);

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const { signIn, register, configured, error: sessionError } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const isRegister = mode === "register";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;
    setError(null);
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") || "").trim();
    const email = String(data.get("email") || "").trim();
    const password = String(data.get("password") || "");
    const confirmation = String(data.get("confirmation") || "");
    if (isRegister && !name) return setError("Enter a display name.");
    if (!isValidEmail(email)) return setError("Enter a valid email address.");
    if (!password) return setError("Enter a password to continue.");
    if (isRegister && password.length < 8) return setError("Use a password with at least 8 characters.");
    if (isRegister && password !== confirmation) return setError("Password confirmation does not match.");
    setIsSubmitting(true);
    try {
      const user = isRegister ? await register(name, email, password) : await signIn(email, password);
      if (user) { router.replace(user.onboarding.completed ? "/dashboard" : "/setup"); router.refresh(); }
      else if (isRegister) setMessage("Check your email to confirm your account, then sign in.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Authentication failed. Please try again."); }
    finally { setIsSubmitting(false); }
  }

  if (!configured) return <div className="mt-6"><ConfigurationRequired /></div>;
  return (
    <form action="#" className="mt-8 space-y-5" onSubmit={handleSubmit} noValidate>
      {isRegister && <Field label="Name" name="name" placeholder="Your name" autoComplete="name" />}
      <Field label="Email" name="email" type="email" placeholder="name@email.com" autoComplete="email" />
      <div>
        <label className="mb-2 block text-sm font-bold text-slate-700" htmlFor="password">Password</label>
        <div className="relative">
          <input id="password" name="password" type={showPassword ? "text" : "password"} autoComplete={isRegister ? "new-password" : "current-password"} placeholder="Enter your password" className="h-13 w-full rounded-2xl border border-slate-200 bg-white px-4 pr-12 text-base text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-50" />
          <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-2xl text-slate-400 transition hover:text-emerald-700" aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={19} /> : <Eye size={19} />}</button>
        </div>
      </div>
      {isRegister && <Field label="Confirm password" name="confirmation" type="password" placeholder="Repeat your password" autoComplete="new-password" />}
      {(error || sessionError) && <p role="alert" className="rounded-xl bg-rose-50 px-3.5 py-3 text-sm font-medium text-rose-700">{error || sessionError}</p>}
      {message && <p role="status" className="rounded-xl bg-emerald-50 px-3.5 py-3 text-sm text-emerald-800">{message}</p>}
      <button type="submit" disabled={isSubmitting} className="inline-flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-5 text-base font-bold text-white shadow-[0_12px_24px_-12px_rgba(4,120,87,0.7)] transition hover:bg-emerald-800 disabled:cursor-wait disabled:opacity-75">
        {isSubmitting ? <LoaderCircle className="animate-spin" size={19} /> : <>{isRegister ? "Create account" : "Sign in to FinTrack"} <ArrowRight size={18} strokeWidth={2.5} /></>}
      </button>
      <p className="pt-1 text-center text-sm text-slate-500">{isRegister ? "Already have an account?" : "Don't have an account?"}{" "}<Link href={isRegister ? "/login" : "/register"} className="font-bold text-emerald-700 hover:text-emerald-800">{isRegister ? "Sign in" : "Sign up"}</Link></p>
      {isRegister && <p className="text-center text-xs leading-5 text-slate-400">Your financial data is saved privately to your account.</p>}
    </form>
  );
}

function Field({ label, name, type = "text", placeholder, autoComplete }: { label: string; name: string; type?: string; placeholder: string; autoComplete: string }) {
  return <div><label className="mb-2 block text-sm font-bold text-slate-700" htmlFor={name}>{label}</label><input id={name} name={name} type={type} placeholder={placeholder} autoComplete={autoComplete} className="h-13 w-full rounded-2xl border border-slate-200 bg-white px-4 text-base text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-50" /></div>;
}
