import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/supabase/server";
import { ConfigurationRequired, ConnectionProblem } from "@/components/auth/auth-status";

export async function ServerAuthGate({ children }: { children: React.ReactNode }) {
  const session = await getServerSession();
  if (session.kind === "unconfigured") return <main className="mx-auto max-w-lg px-5 py-20"><ConfigurationRequired /></main>;
  if (session.kind === "error") return <ConnectionProblem message={session.message} />;
  if (session.kind === "signed-out") redirect("/login");
  return children;
}

export async function PublicAuthEntry({ children }: { children: React.ReactNode }) {
  const session = await getServerSession();
  if (session.kind === "authenticated") redirect(session.completed ? "/dashboard" : "/setup");
  if (session.kind === "error") return <ConnectionProblem message={session.message} />;
  return children;
}
