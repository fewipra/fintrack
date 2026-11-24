import { Landmark } from "lucide-react";

export function FinTrackMark({ dark = false }: { dark?: boolean }) {
  return (
    <div className={`inline-flex items-center gap-2.5 ${dark ? "text-white" : "text-slate-950"}`}>
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-700 text-white shadow-[0_8px_18px_-8px_rgba(4,120,87,0.85)]"><Landmark size={19} strokeWidth={2.4} /></span>
      <span className="text-lg font-extrabold tracking-[-0.055em]">FinTrack</span>
    </div>
  );
}
