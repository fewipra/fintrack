// A verified session and restored workspace are required before this screen renders.
export const instant = false;

import { DebtsView } from "@/components/debts/debts-view";

export const metadata = { title: "Debt" };
export default function DebtsPage() { return <DebtsView />; }
