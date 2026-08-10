/**
 * Membership card layout rendered with satori (text → vector paths, no
 * runtime font lookup). Flat, professional design — no gradients.
 * Design space is 2100×1320 (2× the 1050×660 card) for crisp downloads.
 */

export interface CardData {
  associationName: string;
  logoUrl: string | null;
  memberName: string;
  registrationNumber: string;
  membershipId: string;
  phoneNumber: string;
  membershipYear: number;
  paymentDate: string; // YYYY-MM-DD
  status: "active" | "inactive";
  verifyCode: string | null;
  qrContent: string;
  template: "modern" | "classic";
  accentColor: string;
}

const W = 2100;
const H = 1320;
const FONT = "InterCard";

interface CardViewProps {
  data: CardData;
  qrUri: string | null;
  logoUri: string | null;
}

export function CardView({ data, qrUri, logoUri }: CardViewProps) {
  const dark = data.template === "modern";
  const accent = data.accentColor;

  const bg = dark ? "#0f172a" : "#ffffff";
  const fg = dark ? "#ffffff" : "#0f172a";
  const muted = dark ? "rgba(255,255,255,0.55)" : "rgba(15,23,42,0.55)";
  const divider = dark ? "rgba(255,255,255,0.14)" : "rgba(15,23,42,0.12)";
  const tileBg = dark ? "#ffffff" : "#f8fafc";
  const tileBorder = dark ? "none" : `3px solid ${divider}`;
  const statusColor =
    data.status === "active"
      ? dark
        ? "#4ade80"
        : "#15803d"
      : dark
        ? "#f87171"
        : "#dc2626";

  const logoLetter = (data.associationName.trim()[0] ?? "A").toUpperCase();
  const paymentDate = formatCardDate(data.paymentDate);

  const labelStyle: React.CSSProperties = {
    fontSize: 23,
    fontWeight: 600,
    letterSpacing: "4px",
    textTransform: "uppercase",
    color: muted,
  };

  const bottomCells = [
    { label: "Membership Year", value: String(data.membershipYear), color: fg },
    { label: "Payment Date", value: paymentDate, color: fg },
    { label: "Status", value: data.status === "active" ? "Active" : "Inactive", color: statusColor },
  ];

  return (
    <div
      style={{
        width: W,
        height: H,
        position: "relative",
        display: "flex",
        background: bg,
        fontFamily: FONT,
      }}
    >
      {/* Solid accent bar (left edge) */}
      <div style={{ position: "absolute", left: 0, top: 0, width: 18, height: H, background: accent }} />

      {/* Inner frame */}
      <div
        style={{
          position: "absolute",
          left: 44,
          top: 44,
          right: 44,
          bottom: 44,
          border: `3px solid ${divider}`,
          borderRadius: 44,
        }}
      />

      {/* Logo tile */}
      <div
        style={{
          position: "absolute",
          left: 150,
          top: 150,
          width: 190,
          height: 190,
          borderRadius: 40,
          background: tileBg,
          border: tileBorder,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
        }}
      >
        {logoUri ? (
          <img src={logoUri} width={140} height={140} style={{ objectFit: "contain" }} />
        ) : (
          <span style={{ fontSize: 96, fontWeight: 800, color: accent }}>{logoLetter}</span>
        )}
      </div>

      {/* Association name + tagline */}
      <div
        style={{
          position: "absolute",
          left: 410,
          top: 165,
          maxWidth: 900,
          fontSize: 62,
          fontWeight: 800,
          color: fg,
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {data.associationName}
      </div>
      <div
        style={{
          position: "absolute",
          left: 414,
          top: 268,
          fontSize: 27,
          fontWeight: 600,
          letterSpacing: "7px",
          textTransform: "uppercase",
          color: accent,
        }}
      >
        Membership Card
      </div>

      {/* Verification code — printed on the card AND shown on the verify
          page. Not part of the QR, so a copied QR alone never matches. */}
      <div
        style={{
          position: "absolute",
          left: 1450,
          top: 150,
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div style={{ fontSize: 20, fontWeight: 600, letterSpacing: "4px", textTransform: "uppercase", color: muted }}>
          Verify Code
        </div>
        <div style={{ marginTop: 14, fontSize: 58, fontWeight: 800, letterSpacing: "8px", color: accent }}>
          {data.verifyCode || "------"}
        </div>
      </div>

      {/* Divider */}
      <div style={{ position: "absolute", left: 150, top: 400, right: 150, height: 3, background: divider }} />

      {/* Details column */}
      <div style={{ position: "absolute", left: 150, top: 490, ...labelStyle }}>Member Name</div>
      <div
        style={{
          position: "absolute",
          left: 150,
          top: 548,
          maxWidth: 1280,
          fontSize: 74,
          fontWeight: 800,
          color: fg,
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {data.memberName}
      </div>

      <div style={{ position: "absolute", left: 150, top: 690, ...labelStyle }}>Registration Number</div>
      <div style={{ position: "absolute", left: 150, top: 748, fontSize: 46, fontWeight: 600, color: fg }}>
        {data.registrationNumber}
      </div>

      <div style={{ position: "absolute", left: 150, top: 862, ...labelStyle }}>Membership ID</div>
      <div style={{ position: "absolute", left: 150, top: 920, fontSize: 56, fontWeight: 800, color: accent }}>
        {data.membershipId}
      </div>

      <div style={{ position: "absolute", left: 150, top: 1040, ...labelStyle }}>Phone</div>
      <div style={{ position: "absolute", left: 150, top: 1098, fontSize: 42, fontWeight: 600, color: fg }}>
        {data.phoneNumber}
      </div>

      {/* QR tile */}
      <div
        style={{
          position: "absolute",
          left: 1450,
          top: 420,
          width: 500,
          height: 500,
          borderRadius: 44,
          background: tileBg,
          border: tileBorder,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
        }}
      >
        {qrUri && <img src={qrUri} width={440} height={440} />}
      </div>
      <div
        style={{
          position: "absolute",
          left: 1450,
          top: 968,
          width: 500,
          textAlign: "center",
          fontSize: 26,
          fontWeight: 600,
          letterSpacing: "5px",
          textTransform: "uppercase",
          color: muted,
        }}
      >
        Scan to verify
      </div>

      {/* Bottom row */}
      <div style={{ position: "absolute", left: 150, top: 1160, right: 150, height: 3, background: divider }} />
      {bottomCells.map((cell, i) => {
        const x = 150 + i * 700;
        return (
          <div
            key={cell.label}
            style={{
              position: "absolute",
              left: x,
              top: 1218,
              width: 650,
              display: "flex",
              flexDirection: "column",
            }}
          >
            <div style={labelStyle}>{cell.label}</div>
            <div style={{ marginTop: 26, fontSize: 46, fontWeight: 800, color: cell.color }}>
              {cell.value}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function formatCardDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" }).format(d);
}
