import { Suspense } from "react";
import { PublicAuthEntry } from "@/components/auth/server-auth-gate";
import { WelcomeCarousel } from "@/components/onboarding/welcome-carousel";

export default function WelcomePage() {
  return <Suspense fallback={<main className="grid min-h-dvh place-items-center bg-[#003f38] text-2xl font-extrabold text-white">FinTrack</main>}><PublicAuthEntry><WelcomeCarousel /></PublicAuthEntry></Suspense>;
}
