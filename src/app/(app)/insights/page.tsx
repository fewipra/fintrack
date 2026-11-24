// A verified session and restored workspace are required before this screen renders.
export const instant = false;

import { InsightsView } from "@/components/insights/insights-view";

export const metadata = { title: "Insights" };
export default function InsightsPage() { return <InsightsView />; }
