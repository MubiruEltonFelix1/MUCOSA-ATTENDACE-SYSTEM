import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { ReceiptForm } from "@/components/receipt-form";
import type { Member } from "@/lib/types";

export const metadata = { title: "Issue receipt" };

export default async function NewReceiptPage({
  searchParams,
}: {
  searchParams: Promise<{ member?: string }>;
}) {
  const { member: memberId } = await searchParams;

  let initial: React.ComponentProps<typeof ReceiptForm>["initial"];
  let linkedMemberLabel: string | null = null;

  if (memberId) {
    const supabase = await createClient();
    const { data } = await supabase
      .from("members")
      .select("*")
      .eq("id", memberId)
      .maybeSingle();
    const member = (data as Member | null) ?? null;

    if (member) {
      linkedMemberLabel = member.membership_id;
      initial = {
        payer_name: member.full_name,
        payer_email: member.email,
        payer_phone: member.phone_number,
        membership_id: member.membership_id,
        description: `Membership fee — ${member.membership_year}`,
      };
    }
  }

  return (
    <>
      <PageHeader
        title="Issue receipt"
        description="Create an e-receipt for any payment — membership fees, products, donations. Optionally link it to a member."
      />
      <div className="mx-auto max-w-2xl">
        <ReceiptForm initial={initial} linkedMemberLabel={linkedMemberLabel} />
      </div>
    </>
  );
}
