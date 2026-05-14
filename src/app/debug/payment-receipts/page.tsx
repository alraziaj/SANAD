import { PaymentReceiptDebugClient } from "./payment-receipt-debug-client";

/**
 * Debug-only sandbox — bypasses auth, mocks /api/invoices/.../receipts in the
 * browser and proxies PDFs to /api/public/payment-receipts/preview/pdf so the
 * dialog runs end-to-end without a real DB. Path: /debug/payment-receipts
 */
export default function PaymentReceiptsDebugPage() {
  return <PaymentReceiptDebugClient />;
}
