import QRCode from "qrcode";

/**
 * QR code for copying IBAN.
 *
 * Note: PDF viewers generally don't support a reliable "copy" button action.
 * A QR is widely supported and works on mobile + desktop cameras.
 */
export async function generateIbanQrDataUri(ibanRaw: string): Promise<string | null> {
  const iban = String(ibanRaw ?? "")
    .replace(/\s+/g, "")
    .trim()
    .toUpperCase();
  if (!iban) return null;

  try {
    return await QRCode.toDataURL(iban, {
      errorCorrectionLevel: "M",
      type: "image/png",
      width: 150,
      margin: 1,
      color: { dark: "#000000", light: "#FFFFFF" },
    });
  } catch {
    return null;
  }
}

export function formatIbanGroups(ibanRaw: string): string {
  const iban = String(ibanRaw ?? "")
    .replace(/\s+/g, "")
    .trim()
    .toUpperCase();
  if (!iban) return "";
  return iban.replace(/(.{4})/g, "$1 ").trim();
}

