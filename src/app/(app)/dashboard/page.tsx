// A verified session and restored workspace are required before this screen renders.
export const instant = false;

import { Suspense } from "react";
import { DashboardView } from "@/components/dashboard/dashboard-view";

export const metadata = { title: "Dashboard" };

export default function DashboardPage() { return <Suspense fallback={null}><DashboardView /></Suspense>; }
