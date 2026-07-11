import { prisma } from "@/backend/prisma";
import { Document, renderToBuffer } from "@react-pdf/renderer";
import { LetterPdfTemplate } from "@/backend/pdf/letter-template";
import QRCode from "qrcode";
import React from "react";

const noteQrOpts = {
  errorCorrectionLevel: "M" as const,
  type: "image/png" as const,
  width: 120,
  margin: 1,
};

export async function renderLetterPdfBuffer(letterId: string, origin: string): Promise<Buffer | null> {
  const letter = await prisma.letter.findUnique({
    where: { id: letterId },
    select: {
      id: true,
      language: true,
      companyEntity: true,
      addressee: true,
      title: true,
      paragraph1: true,
      paragraph2: true,
      paragraph3: true,
      closing: true,
      includeSignature: true,
      signerName: true,
      signerPosition: true,
      createdAt: true,
    },
  });

  if (!letter) return null;

  const verifyUrl = `${origin}/letters/verify/${letter.id}`;
  const qrDataUri = await QRCode.toDataURL(verifyUrl, noteQrOpts).catch(() => null);

  const buffer = await renderToBuffer(
    React.createElement(LetterPdfTemplate, {
      letter,
      qrDataUri,
    }) as React.ReactElement<React.ComponentProps<typeof Document>>,
  );

  return Buffer.from(buffer);
}
