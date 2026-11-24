// A verified session and restored workspace are required before this screen renders.
export const instant = false;

import { redirect } from "next/navigation";

export const metadata = { title: "Categories" };
export default function CategoriesPage() { redirect("/settings/categories"); }
