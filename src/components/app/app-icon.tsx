import { Banknote, BriefcaseBusiness, Car, ChartNoAxesCombined, Heart, Landmark, ReceiptText, ShoppingBag, ShoppingCart, Utensils, WalletCards } from "lucide-react";

import type { Account, Category } from "@/lib/finance/types";

type IconName = Account["icon"] | Category["icon"];

const icons: Record<IconName, typeof WalletCards> = {
  landmark: Landmark,
  wallet: WalletCards,
  car: Car,
  chart: ChartNoAxesCombined,
  "bank-card": Banknote,
  utensils: Utensils,
  "shopping-cart": ShoppingCart,
  receipt: ReceiptText,
  heart: Heart,
  "shopping-bag": ShoppingBag,
  briefcase: BriefcaseBusiness,
};

const colors = {
  emerald: "bg-emerald-100 text-emerald-700",
  violet: "bg-violet-100 text-violet-700",
  amber: "bg-amber-100 text-amber-700",
  blue: "bg-blue-100 text-blue-700",
  rose: "bg-rose-100 text-rose-700",
};

export function AppIcon({ name, color, size = "md" }: { name: IconName; color: Account["color"] | Category["color"]; size?: "sm" | "md" | "lg" }) {
  const Icon = icons[name];
  const dimension = size === "sm" ? "h-9 w-9 rounded-xl" : size === "lg" ? "h-14 w-14 rounded-2xl" : "h-11 w-11 rounded-2xl";
  const iconSize = size === "sm" ? 17 : size === "lg" ? 25 : 20;
  return <span className={`grid shrink-0 place-items-center ${dimension} ${colors[color]}`}><Icon size={iconSize} strokeWidth={2.1} /></span>;
}
