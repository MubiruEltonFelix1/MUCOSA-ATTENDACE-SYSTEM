import { getSettings } from "@/lib/settings";
import { PageHeader } from "@/components/page-header";
import { SettingsForm } from "@/components/settings-form";
import { SettingsTesting } from "@/components/settings-testing";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const settings = await getSettings();

  return (
    <>
      <PageHeader
        title="Settings"
        description="Configure how your association and membership cards look."
      />
      <div className="mx-auto max-w-2xl space-y-6">
        <SettingsForm settings={settings} />
        <SettingsTesting />
      </div>
    </>
  );
}
