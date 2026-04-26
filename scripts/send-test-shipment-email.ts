/**
 * End-to-end test: POSTs a real shipment request through the public API
 * (same code path as the website form). The API validates, persists the order,
 * saves the uploaded images to local storage, and triggers the notification email.
 *
 * Requires dev server running on http://localhost:2000.
 *
 * Usage: npx tsx scripts/send-test-shipment-email.ts
 */
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";

const SITE_URL = process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:2000";

function fileToBlobPart(filePath: string): { blob: Blob; name: string } {
  const buf = fs.readFileSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const mime =
    ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
  return {
    blob: new Blob([new Uint8Array(buf)], { type: mime }),
    name: path.basename(filePath),
  };
}

async function main() {
  const projectRoot = path.resolve(__dirname, "..");
  const sampleImages = [
    path.join(projectRoot, "public", "Full Truck.png"),
    path.join(projectRoot, "public", "Giza Egypt.png"),
  ];

  // Same payload shape the WebsiteOrderRequestForm sends — validated by websiteOrderRequestSchema.
  const payload = {
    fullName: "محمد أحمد · Mohammed Ahmed",
    whatsapp: "+966500000000",
    email: "test@example.com",
    clientKind: "INDIVIDUAL",
    requestType: "SHIPPING",
    shipmentScope: "INTERNATIONAL",
    shippingClientRole: "SENDER",
    senderPhone: "",
    receiverName: "Receiver Test",
    receiverPhone: "+201000000000",
    cargoCategory: "ELECTRONICS",
    cargoOtherDetail:
      "أجهزة لابتوب وملحقاتها — صناديق مغلفة\nLaptops and accessories — sealed cartons",
    weightKg: "120",
    pieceCount: "5",
    totalVolume: "1.5 m³",
    fromCountry: "Saudi Arabia",
    fromCity: "Riyadh",
    toCountry: "Egypt",
    toCity: "Cairo",
    itemOrigin: "China",
    declaredPrice: "5000",
  };

  const form = new FormData();
  form.append("payload", JSON.stringify(payload));
  for (const imgPath of sampleImages) {
    if (!fs.existsSync(imgPath)) {
      console.warn(`[skip] image not found: ${imgPath}`);
      continue;
    }
    const { blob, name } = fileToBlobPart(imgPath);
    form.append("images", blob, name);
  }

  const apiUrl = `${SITE_URL.replace(/\/$/, "")}/api/public/website-order-request`;
  console.log(`POST ${apiUrl}`);

  const res = await fetch(apiUrl, {
    method: "POST",
    body: form,
  });

  const json = (await res.json()) as { success?: boolean; id?: string; error?: string };
  if (!res.ok || !json.success) {
    console.error(`Request failed (${res.status}):`, json);
    process.exit(1);
  }

  const orderId = json.id ?? "(unknown)";
  console.log("✓ Order created:", orderId);
  console.log("  Public page :", `${SITE_URL.replace(/\/$/, "")}/o/${orderId}`);
  console.log("  Notification email queued via Resend (check info@tamayozline.com).");
}

main().catch((e) => {
  console.error("Test failed:", e);
  process.exit(1);
});
