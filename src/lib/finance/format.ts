export function formatIdr(amount: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount).replace(/\s/g, " ");
}

function dateLocale() {
  if (typeof document === "undefined") return "en-US";
  return document.documentElement.lang === "id" ? "id-ID" : "en-US";
}

export function formatShortDate(date: string) {
  return new Intl.DateTimeFormat(dateLocale(), { day: "numeric", month: "short" }).format(new Date(`${date}T00:00:00`));
}

export function formatFullDate(date: string) {
  return new Intl.DateTimeFormat(dateLocale(), { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(`${date}T00:00:00`));
}

export function getToday() {
  const date = new Date();
  return [date.getFullYear(), String(date.getMonth()+1).padStart(2,"0"), String(date.getDate()).padStart(2,"0")].join("-");
}
