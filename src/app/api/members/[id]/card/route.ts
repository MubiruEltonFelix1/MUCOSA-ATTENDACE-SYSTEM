import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSettings } from "@/lib/settings";
import { buildCardData } from "@/lib/member-card";
import { generateCardPng, generateCardPdf } from "@/lib/cards/generate";

/**
 * GET /api/members/:id/card?format=png|pdf
 * Downloads the member's membership card. Requires an admin session.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const format = new URL(request.url).searchParams.get("format") ?? "png";

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: member } = await supabase
    .from("members")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!member) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 });
  }

  try {
    const settings = await getSettings();
    const cardData = await buildCardData(member, settings);
    const png = await generateCardPng(cardData);

    if (format === "pdf") {
      const pdf = await generateCardPdf(png);
      return new NextResponse(new Uint8Array(pdf), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="Membership-Card-${member.membership_id}.pdf"`,
          "Cache-Control": "no-store",
        },
      });
    }

    // A PNG has been produced — stamp the card as generated.
    await supabase
      .from("members")
      .update({ card_generated_at: new Date().toISOString() })
      .eq("id", id);

    return new NextResponse(new Uint8Array(png), {
      headers: {
        "Content-Type": "image/png",
        "Content-Disposition": `attachment; filename="Membership-Card-${member.membership_id}.png"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("Card generation failed:", err);
    return NextResponse.json(
      { error: "Failed to generate the membership card." },
      { status: 500 }
    );
  }
}
