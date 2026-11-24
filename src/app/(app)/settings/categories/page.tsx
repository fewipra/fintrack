// A verified session and restored workspace are required before this screen renders.
export const instant = false;

import { CategoriesView } from "@/components/categories/categories-view";
export const metadata = { title: "Categories" };
export default function CategoriesSettingsPage() { return <CategoriesView />; }
