import { PageHeader } from "@/components/page-header";
import { QrScannerPage } from "@/components/qr-scanner";

export const metadata = { title: "Scan card" };

export default function ScanPage() {
  return (
    <>
      <PageHeader
        title="Scan membership card"
        description="Scan a member's QR code to verify their card. The verify code on screen must match the code printed on the card."
      />
      <QrScannerPage />
    </>
  );
}
