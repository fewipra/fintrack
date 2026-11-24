// A verified session and restored workspace are required before this screen renders.
export const instant = false;

import { FinancialCycleSettingsView } from "@/components/settings/settings-view";
export const metadata = { title: "Financial Cycle" };
export default function CycleSettingsPage() { return <FinancialCycleSettingsView />; }
