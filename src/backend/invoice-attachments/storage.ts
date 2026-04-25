import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { mkdir, readFile, unlink, writeFile } from "fs/promises";
import path from "path";
import { fsPathForStorageKey } from "./paths";

let s3Client: S3Client | null = null;

function getS3Client(): S3Client {
  if (!s3Client) {
    const region = process.env.AWS_REGION?.trim();
    if (!region) {
      throw new Error("AWS_REGION is required when AWS_S3_BUCKET is set.");
    }
    s3Client = new S3Client({ region });
  }
  return s3Client;
}

/** Object key prefix inside the bucket (no leading/trailing slashes). */
function invoiceAttachmentsPrefix(): string {
  const raw = process.env.AWS_S3_INVOICE_ATTACHMENTS_PREFIX?.trim() || "invoice-attachments";
  return raw.replace(/^\/+|\/+$/g, "");
}

function s3ObjectKeyForStorageKey(storageKey: string): string {
  const p = invoiceAttachmentsPrefix();
  const key = storageKey.replace(/^\/+/, "").replace(/\\/g, "/");
  return `${p}/${key}`;
}

export function invoiceAttachmentsUseS3(): boolean {
  return Boolean(process.env.AWS_S3_BUCKET?.trim() && process.env.AWS_REGION?.trim());
}

export async function presignInvoiceAttachmentUrl(input: {
  storageKey: string;
  originalName: string;
  mimeType: string | null | undefined;
  download: boolean;
  expiresInSeconds?: number;
}): Promise<string | null> {
  if (!invoiceAttachmentsUseS3()) return null;
  const bucket = process.env.AWS_S3_BUCKET!.trim();
  const key = s3ObjectKeyForStorageKey(input.storageKey);
  const encoded = encodeURIComponent((input.originalName || "file").replace(/"/g, "_"));
  const disposition = input.download
    ? `attachment; filename*=UTF-8''${encoded}`
    : `inline; filename*=UTF-8''${encoded}`;
  const cmd = new GetObjectCommand({
    Bucket: bucket,
    Key: key,
    ResponseContentDisposition: disposition,
    ...(input.mimeType ? { ResponseContentType: input.mimeType } : {}),
  });
  return getSignedUrl(getS3Client(), cmd, { expiresIn: input.expiresInSeconds ?? 300 });
}

export async function saveInvoiceAttachment(
  storageKey: string,
  body: Buffer,
  contentType: string,
): Promise<void> {
  if (invoiceAttachmentsUseS3()) {
    const bucket = process.env.AWS_S3_BUCKET!.trim();
    await getS3Client().send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: s3ObjectKeyForStorageKey(storageKey),
        Body: body,
        ContentType: contentType,
      }),
    );
    return;
  }

  const full = fsPathForStorageKey(storageKey);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, body);
}

export async function readInvoiceAttachment(storageKey: string): Promise<Buffer> {
  if (invoiceAttachmentsUseS3()) {
    const bucket = process.env.AWS_S3_BUCKET!.trim();
    const response = await getS3Client().send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: s3ObjectKeyForStorageKey(storageKey),
      }),
    );
    const bytes = await response.Body?.transformToByteArray();
    if (!bytes) throw new Error("Empty S3 body");
    return Buffer.from(bytes);
  }

  return readFile(fsPathForStorageKey(storageKey));
}

export async function deleteInvoiceAttachmentFile(storageKey: string): Promise<void> {
  if (invoiceAttachmentsUseS3()) {
    const bucket = process.env.AWS_S3_BUCKET!.trim();
    await getS3Client().send(
      new DeleteObjectCommand({
        Bucket: bucket,
        Key: s3ObjectKeyForStorageKey(storageKey),
      }),
    );
    return;
  }

  try {
    await unlink(fsPathForStorageKey(storageKey));
  } catch {
    // missing file locally is not fatal
  }
}

