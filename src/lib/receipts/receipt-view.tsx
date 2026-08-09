/**
 * A5 portrait e-receipt rendered with satori (text → vector paths).
 * Flat, professional layout using the association's accent color.
 * Design space: A5 at 300 DPI → 1748×2480.
 */
import type { PaymentMethod } from "@/lib/types";

export interface ReceiptData {
  associationName: string;
  logoUrl: string | null;
  receiptNumber: string;
  payerName: string;
  payerEmail: string | null;
  payerPhone: string | null;
  memberMembershipId: string | null;
  description: string;
  amount: number;
  paymentMethod: PaymentMethod;
  paymentDate: string; // YYYY-MM-DD
  notes: string | null;
  accentColor: string;
  signatureUrl: string | null;
  signatoryName: string | null;
  signatoryTitle: string;
  currency: string;
}

const W = 1748;
const H = 2480;
const FONT = "InterCard";

const METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "Cash",
  mobile_money: "Mobile Money",
  bank_transfer: "Bank Transfer",
  other: "Other",
};

function formatDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" }).format(d);
}

function formatAmount(amount: number, currency: string): string {
  const n = new Intl.NumberFormat("en", { minimumFractionDigits: 2 }).format(amount);
  const code = (currency ?? "").trim().toUpperCase();
  return code ? `${code} ${n}` : n;
}

export function ReceiptView({
  data,
  logoUri,
  signatureUri,
  qrUri,
}: {
  data: ReceiptData;
  logoUri: string | null;
  signatureUri: string | null;
  qrUri: string | null;
}) {
  const accent = data.accentColor;
  const label: React.CSSProperties = {
    fontSize: 25,
    fontWeight: 600,
    letterSpacing: "4px",
    textTransform: "uppercase",
    color: "#64748b",
  };
  const logoLetter = (data.associationName.trim()[0] ?? "A").toUpperCase();

  return (
    <div
      style={{
        width: W,
        height: H,
        position: "relative",
        display: "flex",
        background: "#ffffff",
        fontFamily: FONT,
      }}
    >
      {/* Header band */}
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: W,
          height: 220,
          background: accent,
          display: "flex",
          alignItems: "center",
          paddingLeft: 110,
          paddingRight: 110,
        }}
      >
        <div
          style={{
            width: 150,
            height: 150,
            borderRadius: 36,
            background: "#ffffff",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
          }}
        >
          {logoUri ? (
            <img src={logoUri} width={110} height={110} style={{ objectFit: "contain" }} />
          ) : (
            <span style={{ fontSize: 78, fontWeight: 800, color: accent }}>{logoLetter}</span>
          )}
        </div>
        <div style={{ marginLeft: 44, display: "flex", flexDirection: "column" }}>
          <div
            style={{
              fontSize: 50,
              fontWeight: 800,
              color: "#ffffff",
              whiteSpace: "nowrap",
              maxWidth: 880,
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {data.associationName}
          </div>
          <div
            style={{
              marginTop: 10,
              fontSize: 25,
              fontWeight: 600,
              letterSpacing: "7px",
              textTransform: "uppercase",
              color: "rgba(255,255,255,0.85)",
            }}
          >
            Official Receipt
          </div>
        </div>
        <div style={{ marginLeft: "auto", display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
          <div style={{ fontSize: 22, fontWeight: 600, letterSpacing: "3px", textTransform: "uppercase", color: "rgba(255,255,255,0.75)" }}>
            Receipt No.
          </div>
          <div style={{ marginTop: 6, fontSize: 40, fontWeight: 800, color: "#ffffff" }}>{data.receiptNumber}</div>
          <div style={{ marginTop: 14, fontSize: 22, fontWeight: 600, letterSpacing: "3px", textTransform: "uppercase", color: "rgba(255,255,255,0.75)" }}>
            Date
          </div>
          <div style={{ marginTop: 6, fontSize: 30, fontWeight: 600, color: "#ffffff" }}>{formatDate(data.paymentDate)}</div>
        </div>
      </div>

      {/* Issued to */}
      <div style={{ position: "absolute", left: 110, top: 320, ...label }}>Issued to</div>
      <div
        style={{
          position: "absolute",
          left: 110,
          top: 375,
          fontSize: 56,
          fontWeight: 800,
          color: "#0f172a",
          whiteSpace: "nowrap",
          maxWidth: 1000,
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {data.payerName}
      </div>
      {(data.payerPhone || data.payerEmail) && (
        <div style={{ position: "absolute", left: 110, top: 460, fontSize: 32, fontWeight: 500, color: "#64748b" }}>
          {[data.payerPhone, data.payerEmail].filter(Boolean).join("  •  ")}
        </div>
      )}
      {data.memberMembershipId && (
        <div style={{ position: "absolute", left: 110, top: 530, fontSize: 28, fontWeight: 700, color: accent }}>
          {`MEMBER: ${data.memberMembershipId}`}
        </div>
      )}

      {/* Payment table */}
      <div
        style={{
          position: "absolute",
          left: 110,
          right: 110,
          top: 650,
          height: 96,
          background: "#f8fafc",
          border: `2px solid #e2e8f0`,
          borderRadius: 16,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          paddingLeft: 40,
          paddingRight: 40,
        }}
      >
        <div style={label}>Description</div>
        <div style={label}>Amount</div>
      </div>

      <div
        style={{
          position: "absolute",
          left: 110,
          right: 110,
          top: 746,
          height: 150,
          border: "2px solid #e2e8f0",
          borderTop: "none",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          paddingLeft: 40,
          paddingRight: 40,
        }}
      >
        <div
          style={{
            fontSize: 34,
            fontWeight: 600,
            color: "#334155",
            whiteSpace: "nowrap",
            maxWidth: 1050,
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {data.description}
        </div>
        <div style={{ fontSize: 36, fontWeight: 700, color: "#0f172a" }}>{formatAmount(data.amount, data.currency)}</div>
      </div>

      <div
        style={{
          position: "absolute",
          left: 110,
          right: 110,
          top: 896,
          height: 130,
          border: "2px solid #e2e8f0",
          borderTop: `3px solid ${accent}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          paddingLeft: 40,
          paddingRight: 40,
        }}
      >
        <div style={{ fontSize: 38, fontWeight: 800, color: "#0f172a" }}>TOTAL</div>
        <div style={{ fontSize: 38, fontWeight: 800, color: accent }}>{formatAmount(data.amount, data.currency)}</div>
      </div>

      {/* Payment method + date */}
      <div style={{ position: "absolute", left: 110, right: 110, top: 1100, display: "flex", justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={label}>Payment Method</div>
          <div style={{ marginTop: 12, fontSize: 36, fontWeight: 700, color: "#0f172a" }}>
            {METHOD_LABELS[data.paymentMethod]}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
          <div style={label}>Payment Date</div>
          <div style={{ marginTop: 12, fontSize: 36, fontWeight: 700, color: "#0f172a" }}>{formatDate(data.paymentDate)}</div>
        </div>
      </div>

      {/* Notes */}
      {data.notes && (
        <div style={{ position: "absolute", left: 110, right: 520, top: 1280, display: "flex", flexDirection: "column" }}>
          <div style={label}>Notes</div>
          <div style={{ marginTop: 12, fontSize: 30, fontWeight: 500, color: "#475569" }}>{data.notes}</div>
        </div>
      )}

      {/* Verification QR */}
      {qrUri && (
        <div
          style={{
            position: "absolute",
            right: 110,
            top: 1340,
            width: 320,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
          }}
        >
          <div style={{ width: 300, height: 300, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
            <img src={qrUri} width={300} height={300} />
          </div>
          <div style={{ marginTop: 14, fontSize: 24, fontWeight: 600, letterSpacing: "4px", textTransform: "uppercase", color: "#94a3b8" }}>
            Scan to verify
          </div>
        </div>
      )}

      {/* Footer */}
      <div style={{ position: "absolute", left: 110, right: 110, bottom: 350, height: 2, background: "#e2e8f0" }} />

      {signatureUri && (
        <div
          style={{
            position: "absolute",
            left: 110,
            bottom: 250,
            width: 500,
            height: 90,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
          }}
        >
          <img src={signatureUri} width={240} height={90} style={{ objectFit: "contain" }} />
        </div>
      )}

      <div style={{ position: "absolute", left: 110, bottom: 200, width: 500, height: 2, background: "#cbd5e1" }} />
      <div style={{ position: "absolute", left: 110, bottom: 145, width: 500, textAlign: "center", fontSize: 24, fontWeight: 600, letterSpacing: "3px", textTransform: "uppercase", color: "#94a3b8" }}>
        Authorised signature
      </div>
      {(data.signatoryName || data.signatoryTitle) && (
        <div style={{ position: "absolute", left: 110, bottom: 95, width: 500, textAlign: "center", fontSize: 26, fontWeight: 600, color: "#0f172a" }}>
          {[data.signatoryName, data.signatoryTitle].filter(Boolean).join(" — ")}
        </div>
      )}
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 45,
          textAlign: "center",
          fontSize: 24,
          fontWeight: 500,
          color: "#94a3b8",
        }}
      >
        {`Thank you! This e-receipt was generated electronically by ${data.associationName}.`}
      </div>
    </div>
  );
}
