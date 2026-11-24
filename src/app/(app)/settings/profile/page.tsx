// A verified session and restored workspace are required before this screen renders.
export const instant = false;

import { ProfileSettingsView } from "@/components/settings/settings-view";
export const metadata = { title: "Profile" };
export default function ProfileSettingsPage() { return <ProfileSettingsView />; }
