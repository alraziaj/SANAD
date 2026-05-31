import { NextResponse } from "next/server";
import { Document, renderToBuffer } from "@react-pdf/renderer";
import React from "react";
import { DevContractTemplate } from "@/backend/pdf/dev-contract-template";

/* Serves the static Arabic cooperation contract between Muhannad Badr and
 * Ahmed Jamal as a downloadable PDF. The content lives in
 * dev-contract-template.tsx — edit there, redeploy, refresh this URL. */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const buffer = await renderToBuffer(
      React.createElement(DevContractTemplate) as React.ReactElement<
        React.ComponentProps<typeof Document>
      >,
    );

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'inline; filename="dev-contract-tamayozline.pdf"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[dev-contract pdf]", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Internal server error",
      },
      { status: 500 },
    );
  }
}
