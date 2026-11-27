"use client";

import Link from "next/link";
import { ArrowLeft, ChevronRight, X, type LucideIcon } from "lucide-react";
import { useEffect, useId, useRef, type FormEvent, type PointerEvent, type ReactNode } from "react";

export const primaryButton = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600";
export const secondaryButton = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-200";
export const dangerButton = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-bold text-rose-600 hover:bg-rose-100";

export function SettingsPage({ title, description, action, children, back = true, embedded = false }: { title: string; description?: string; action?: ReactNode; children: ReactNode; back?: boolean; embedded?: boolean }) {
  if (embedded) return <section className="min-w-0"><header className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-extrabold">{title}</h2>{action}</header>{description && <p className="mt-2 text-sm leading-6 text-slate-500">{description}</p>}<div className="mt-5 min-w-0 space-y-5">{children}</div></section>;
  return <div className="mx-auto w-full min-w-0 max-w-4xl px-4 py-5 sm:px-6 lg:px-10 lg:py-8">
    {back && <Link href="/settings" className="mb-4 inline-flex min-h-11 items-center gap-2 rounded-xl pr-3 text-sm font-semibold text-slate-500 hover:text-emerald-700"><ArrowLeft size={18} />Settings</Link>}
    <header className="flex min-w-0 flex-wrap items-center justify-between gap-3"><h1 className="min-w-0 text-2xl font-extrabold tracking-[-0.045em] text-slate-950">{title}</h1>{action}</header>
    {description && <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500">{description}</p>}
    <div className="mt-6 min-w-0 space-y-5">{children}</div>
  </div>;
}

export function SettingsMenuRow({ href, icon: Icon, title, detail }: { href: string; icon: LucideIcon; title: string; detail: string }) {
  return <Link href={href} className="flex min-w-0 items-center gap-3 px-4 py-4 transition hover:bg-emerald-50/50"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><Icon size={19} /></span><span className="min-w-0 flex-1"><span className="block text-sm font-bold text-slate-900">{title}</span><span className="mt-1 block break-words text-xs leading-5 text-slate-500">{detail}</span></span><ChevronRight size={18} className="shrink-0 text-slate-400" /></Link>;
}

export function SettingsField({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="block min-w-0 text-sm font-bold text-slate-700">{label}<span className="mt-2 block min-w-0 [&_input]:min-h-11 [&_input]:w-full [&_input]:min-w-0 [&_input]:rounded-xl [&_input]:border [&_input]:border-slate-200 [&_input]:bg-white [&_input]:px-3 [&_input]:text-base [&_select]:min-h-11 [&_select]:w-full [&_select]:min-w-0 [&_select]:max-w-full [&_select]:rounded-xl [&_select]:border [&_select]:border-slate-200 [&_select]:bg-white [&_select]:px-3 [&_select]:text-base">{children}</span>{hint && <span className="mt-1.5 block text-xs font-normal leading-5 text-slate-500">{hint}</span>}</label>;
}

export function ResponsiveDialog({ title, onClose, onSubmit, children, footer, pending = false }: { title: string; onClose: () => void; onSubmit?: (event: FormEvent<HTMLFormElement>) => void; children: ReactNode; footer: ReactNode; pending?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLElement>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);

  function startDrag(event: PointerEvent<HTMLElement>) {
    if (pending || !event.isPrimary || event.button !== 0 || window.matchMedia("(min-width: 40rem)").matches) return;
    if ((event.target as Element).closest("button")) return;
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
    if (panel.current) panel.current.style.transitionDuration = "0s";
  }

  function dragDistance(event: PointerEvent<HTMLElement>) {
    const start = drag.current;
    if (!start || start.id !== event.pointerId || pending) return 0;
    const dy = event.clientY - start.y;
    return dy > Math.abs(event.clientX - start.x) ? dy : 0;
  }

  function moveDrag(event: PointerEvent<HTMLElement>) {
    if (drag.current?.id === event.pointerId && panel.current) {
      panel.current.style.transform = `translateY(${dragDistance(event)}px)`;
    }
  }

  function finishDrag(event: PointerEvent<HTMLElement>) {
    if (drag.current?.id !== event.pointerId) return;
    const dismiss = event.type === "pointerup" && dragDistance(event) >= 64;
    drag.current = null;
    if (panel.current) {
      panel.current.style.removeProperty("transition-duration");
      panel.current.style.removeProperty("transform");
    }
    if (dismiss) onClose();
  }
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const updateViewport = () => {
      dialog.style.height = `${window.visualViewport?.height ?? window.innerHeight}px`;
      dialog.style.top = `${window.visualViewport?.offsetTop ?? 0}px`;
    };
    updateViewport();
    dialog.showModal();
    window.visualViewport?.addEventListener("resize", updateViewport);
    window.visualViewport?.addEventListener("scroll", updateViewport);
    window.addEventListener("resize", updateViewport);
    return () => {
      window.visualViewport?.removeEventListener("resize", updateViewport);
      window.visualViewport?.removeEventListener("scroll", updateViewport);
      window.removeEventListener("resize", updateViewport);
      dialog.close();
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, []);
  return <dialog ref={ref} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); if (!pending) onClose(); }} className="fixed inset-x-0 bottom-auto m-0 h-dvh max-h-none w-full max-w-none bg-transparent p-0 text-slate-950 backdrop:bg-slate-950/40">
    <div className="flex h-full w-full items-end justify-center sm:items-center sm:p-5" onClick={(event) => { if (!pending && event.target === event.currentTarget) onClose(); }}>
      <section ref={panel} className="motion-safe:transition-transform motion-safe:duration-150 flex max-h-full w-full min-w-0 flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-h-[min(48rem,100%)] sm:max-w-lg sm:rounded-3xl">
        <header onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={finishDrag} onPointerCancel={finishDrag} onLostPointerCapture={finishDrag}
          className="shrink-0 touch-none border-b border-slate-100 px-5 pb-3 pt-2 sm:touch-auto sm:pt-3">
          <div aria-hidden="true" className="mx-auto mb-1 h-1 w-9 rounded-full bg-slate-300 sm:hidden" />
          <div className="flex items-center justify-between gap-3"><h2 id={titleId} className="min-w-0 break-words text-lg font-extrabold">{title}</h2><button disabled={pending} type="button" onClick={onClose} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-slate-500 hover:bg-slate-100" aria-label="Close dialog"><X size={20} /></button></div>
        </header>
        <form aria-busy={pending} className="flex min-h-0 flex-col" onSubmit={onSubmit ?? ((event) => event.preventDefault())}>
          <div className="min-h-0 overflow-y-auto overscroll-contain px-5 py-5"><fieldset disabled={pending} className="min-w-0 space-y-4">{children}</fieldset></div>
          <footer className="border-t border-slate-100 bg-white px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4"><fieldset disabled={pending} className="grid min-w-0 shrink-0 grid-cols-2 gap-3">{footer}</fieldset>{pending && <p role="status" className="mt-2 text-center text-xs text-slate-500">Saving changes…</p>}</footer>
        </form>
      </section>
    </div>
  </dialog>;
}
