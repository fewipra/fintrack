import { useSyncExternalStore } from "react";
import { getToday } from "@/lib/finance/format";

function subscribeToLocalDay(notify: () => void) {
  let timer: number;
  const schedule = () => {
    clearTimeout(timer);
    notify();
    const midnight = new Date();
    midnight.setHours(24, 0, 0, 0);
    timer = window.setTimeout(schedule, Math.max(1, midnight.getTime() - Date.now()));
  };
  schedule();
  document.addEventListener("visibilitychange", schedule);
  return () => {
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", schedule);
  };
}

export function useLocalDay(referenceDate = "1970-01-01") {
  return useSyncExternalStore(subscribeToLocalDay, getToday, () => referenceDate);
}
