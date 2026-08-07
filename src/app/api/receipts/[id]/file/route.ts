import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSettings } from "@/lib/settings";
import { buildReceiptData } from "@/lib/receipts/receipt-issue";
import { generateReceiptPng, generateReceiptPdf } from "@/lib/receipts/generate";
import type { Receipt } from "@/lib/types";

/**
 * GET /api/receipts/:id/file?format=png|pdf
 * Downloads the receipt. Requires an admin session.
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

  const { data: receipt } = await supabase
    .from("receipts")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!receipt) {
    return NextResponse.json({ error: "Receipt not found" }, { status: 404 });
  }

  try {
    const settings = await getSettings();
    const data = await buildReceiptData(receipt as Receipt, settings);

    // Resolve the linked member's membership ID for the receipt header.
    if (receipt.member_id) {
      const { data: member } = await supabase
        .from("members")
        .select("membership_id")
        .eq("id", receipt.member_id)
        .maybeSingle();
      data.memberMembershipId = member?.membership_id ?? null;
    }

    const png = await generateReceiptPng(data);

    if (format === "pdf") {
      const pdf = await generateReceiptPdf(png);
      return new NextResponse(new Uint8Array(pdf), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="Receipt-${receipt.receipt_number}.pdf"`,
          "Cache-Control": "no-store",
        },
      });
    }

    return new NextResponse(new Uint8Array(png), {
      headers: {
        "Content-Type": "image/png",
        "Content-Disposition": `attachment; filename="Receipt-${receipt.receipt_number}.png"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("Receipt generation failed:", err);
    return NextResponse.json(
      { error: "Failed to generate the receipt." },
      { status: 500 }
    );
  }
}
