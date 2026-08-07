import { Coins } from "lucide-react";
import { getSettings } from "@/lib/settings";
import { formatMoney } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { MemberForm } from "@/components/member-form";
import { Card, CardContent } from "@/components/ui/card";

export const metadata = { title: "Register member" };

export default async function NewMemberPage() {
  const settings = await getSettings();
  const fee = settings.membership_fee;

  return (
    <>
      <PageHeader
        title="Register member"
        description="Record a new member. The membership ID, payment date, year and status are assigned automatically."
      />
      <div className="mx-auto max-w-2xl space-y-4">
        {fee > 0 && (
          <Card className="border-dashed">
            <CardContent className="flex items-center gap-3 px-4 py-3">
              <Coins className="size-4 shrink-0 text-primary" />
              <p className="text-sm text-muted-foreground">
                Membership fee:{" "}
                <span className="font-semibold text-foreground">
                  {formatMoney(fee, settings.currency)}
                </span>{" "}
                — collect the payment manually (cash, mobile money or bank
                transfer) before saving the member.
              </p>
            </CardContent>
          </Card>
        )}
        <MemberForm mode="create" />
      </div>
    </>
  );
}
