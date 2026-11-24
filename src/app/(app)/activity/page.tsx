// A verified session and restored workspace are required before this screen renders.
export const instant = false;

import { Suspense } from "react";
import { ActivityView } from "@/components/transactions/activity-view";

export const metadata = { title: "Activity" };
export default function ActivityPage() { return <Suspense fallback={null}><ActivityView /></Suspense>; }
