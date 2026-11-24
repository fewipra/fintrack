import Link from "next/link";

export function LoadingSession() {
  return <div className="grid min-h-dvh place-items-center bg-[#f8faf9] p-5"><p role="status" className="text-sm font-semibold text-emerald-700">Loading your workspace…</p></div>;
}

export function ConnectionProblem({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return <main className="mx-auto flex min-h-dvh max-w-lg items-center px-5 py-10"><section className="w-full rounded-3xl border border-amber-100 bg-white p-6"><p className="text-xs font-bold uppercase tracking-widest text-emerald-700">FinTrack</p><h1 className="mt-3 text-xl font-extrabold">Workspace unavailable</h1><p role="alert" className="mt-3 text-sm leading-6 text-slate-600">{message}</p>{onRetry ? <button onClick={onRetry} className="mt-5 min-h-11 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white">Try again</button> : <Link href="/" className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white">Back to welcome</Link>}</section></main>;
}

export function ConfigurationRequired() {
  return <div role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm leading-6 text-amber-950"><p className="font-bold">Supabase setup required</p><p className="mt-2">This app needs a Supabase project before you can sign in or save data. Add the Project URL and publishable key to .env.local, then apply the FinTrack migration.</p><p className="mt-2">Follow SUPABASE_SETUP.md in the project folder.</p></div>;
}
