// A verified session and restored workspace are required before this screen renders.
export const instant = false;

import { BudgetView } from "@/components/budget/budget-view";

export const metadata = { title: "Budget" };

export default function BudgetPage() { return <BudgetView />; }
