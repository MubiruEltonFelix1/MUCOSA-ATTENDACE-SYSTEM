import type { PaymentMethod } from "@/lib/types";

export interface ReceiptEmailOptions {
  associationName: string;
  logoUrl?: string | null;
  signature?: string | null;
  receipt: {
    receiptNumber: string;
    payerName: string;
    description: string;
    amount: number;
    paymentMethod: PaymentMethod;
    paymentDate: string; // formatted
    currency: string;
  };
}

const METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "Cash",
  mobile_money: "Mobile Money",
  bank_transfer: "Bank Transfer",
  other: "Other",
};

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderReceiptEmailHtml(opts: ReceiptEmailOptions): string {
  const { associationName, logoUrl, signature, receipt } = opts;
  const code = (receipt.currency ?? "").trim().toUpperCase();
  const amount = `${code ? `${code} ` : ""}${new Intl.NumberFormat("en", { minimumFractionDigits: 2 }).format(receipt.amount)}`;

  const logo = logoUrl
    ? `<img src="${esc(logoUrl)}" alt="" width="44" height="44" style="border-radius:10px;display:block;" />`
    : `<div style="width:44px;height:44px;border-radius:10px;background:#0f172a;color:#ffffff;font-weight:800;font-size:20px;line-height:44px;text-align:center;font-family:Arial,sans-serif;">${esc((associationName.trim()[0] ?? "A").toUpperCase())}</div>`;

  const rows = [
    ["Receipt Number", receipt.receiptNumber],
    ["Description", receipt.description],
    ["Amount", amount],
    ["Payment Method", METHOD_LABELS[receipt.paymentMethod]],
    ["Payment Date", receipt.paymentDate],
  ]
    .map(
      ([k, v]) => `
      <tr>
        <td style="padding:9px 0;border-bottom:1px solid #eef0f3;color:#667085;font-size:13px;font-family:Arial,sans-serif;width:180px;">${esc(k)}</td>
        <td style="padding:9px 0;border-bottom:1px solid #eef0f3;color:#101828;font-size:13px;font-weight:600;font-family:Arial,sans-serif;">${esc(v)}</td>
      </tr>`
    )
    .join("");

  const signatureHtml = signature
    ? `<div style="margin-top:28px;padding-top:20px;border-top:1px solid #eef0f3;color:#667085;font-size:13px;line-height:1.7;font-family:Arial,sans-serif;white-space:pre-line;">${esc(signature)}</div>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:0;background-color:#f2f4f7;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f2f4f7;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e4e7ec;">
          <tr>
            <td style="padding:28px 32px 24px;border-bottom:1px solid #eef0f3;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="vertical-align:middle;">${logo}</td>
                  <td style="padding-left:14px;vertical-align:middle;">
                    <div style="color:#101828;font-size:16px;font-weight:700;font-family:Arial,sans-serif;">${esc(associationName)}</div>
                    <div style="color:#667085;font-size:12px;font-family:Arial,sans-serif;">E-Receipt</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h1 style="margin:0 0 8px;color:#101828;font-size:22px;font-weight:700;font-family:Arial,sans-serif;">Receipt ${esc(receipt.receiptNumber)}</h1>
              <p style="margin:0 0 24px;color:#475467;font-size:14px;line-height:1.6;font-family:Arial,sans-serif;">
                Dear <strong>${esc(receipt.payerName)}</strong>, thank you for your payment. Your official
                e-receipt is attached to this email in both <strong>PDF</strong> and <strong>PNG</strong>
                format.
              </p>

              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f9fafb;border:1px solid #eef0f3;border-radius:12px;padding:4px 16px;">
                ${rows}
              </table>

              <div style="margin-top:24px;text-align:center;background:#f0f4ff;border:1px solid #d6e0ff;border-radius:12px;padding:16px;">
                <div style="color:#344054;font-size:12px;font-family:Arial,sans-serif;margin-bottom:8px;">YOUR RECEIPT</div>
                <img src="cid:receipt-preview" alt="Receipt" width="100%" style="max-width:420px;border-radius:10px;display:block;margin:0 auto;" />
              </div>

              ${signatureHtml}

              <p style="margin:28px 0 0;color:#98a2b3;font-size:12px;font-family:Arial,sans-serif;">
                This is an automated message from ${esc(associationName)}. Please do not reply to this email.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
