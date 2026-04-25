import React from "react";
import { renderToBuffer } from "@react-pdf/renderer";
import { InvoicePdfTemplate, NoteQrEntry } from "@/backend/pdf/invoice-template";

export async function renderInvoicePdfBuffer(input: {
  invoice: unknown;
  settings: unknown;
  zatcaQrDataUri: string | null;
  ibanQrDataUri: string | null;
  draft: boolean;
  noteQrs?: NoteQrEntry[];
}): Promise<Uint8Array> {
  const buffer = await renderToBuffer(
    <InvoicePdfTemplate
      invoice={input.invoice as never}
      settings={input.settings as never}
      zatcaQrDataUri={input.zatcaQrDataUri}
      ibanQrDataUri={input.ibanQrDataUri}
      draft={input.draft}
      noteQrs={input.noteQrs}
    />,
  );
  return new Uint8Array(buffer as unknown as Uint8Array);
}

