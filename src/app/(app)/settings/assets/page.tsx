export const instant = false;

import { AssetsView } from "@/components/assets/assets-view";

export const metadata = { title: "Personal assets" };

export default function PersonalAssetsSettingsPage() {
  return <AssetsView settings />;
}
