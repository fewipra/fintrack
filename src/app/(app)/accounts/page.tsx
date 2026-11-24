// A verified session and restored workspace are required before this screen renders.
export const instant = false;

import { AccountsView } from "@/components/accounts/accounts-view";

export const metadata = { title: "Accounts" };
export default function AccountsPage() { return <AccountsView />; }
