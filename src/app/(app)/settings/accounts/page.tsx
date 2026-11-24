// A verified session and restored workspace are required before this screen renders.
export const instant = false;

import { AccountsSettingsView } from "@/components/settings/accounts-settings-view";
export const metadata = { title: "Manage Accounts" };
export default function AccountsSettingsPage() { return <AccountsSettingsView />; }
