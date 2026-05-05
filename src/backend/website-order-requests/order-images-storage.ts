import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";
import { fsPathForOrderImageKey, WEBSITE_ORDER_REQUESTS_UPLOAD_ROOT } from "./paths";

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
function orderImagesPrefix(): string {
  const raw = process.env.AWS_S3_ORDER_IMAGES_PREFIX?.trim() || "website-order-requests";
  return raw.replace(/^\/+|\/+$/g, "");
}

export function s3ObjectKeyForStorageKey(storageKey: string): string {
  const p = orderImagesPrefix();
  const key = storageKey.replace(/^\/+/, "").replace(/\\/g, "/");
  return `${p}/${key}`;
}

export function websiteOrderImagesUseS3(): boolean {
  return Boolean(process.env.AWS_S3_BUCKET?.trim() && process.env.AWS_REGION?.trim());
}

export function websiteOrderImagesMustUseS3(): boolean {
  return Boolean(process.env.VERCEL) && !websiteOrderImagesUseS3();
}

export async function saveWebsiteOrderImage(
  storageKey: string,
  body: Buffer,
  contentType: string,
): Promise<void> {
  if (websiteOrderImagesUseS3()) {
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

  const full = fsPathForOrderImageKey(storageKey);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, body);
}

export async function readWebsiteOrderImage(storageKey: string): Promise<Buffer> {
  if (websiteOrderImagesUseS3()) {
    const bucket = process.env.AWS_S3_BUCKET!.trim();
    const response = await getS3Client().send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: s3ObjectKeyForStorageKey(storageKey),
      }),
    );
    const bytes = await response.Body?.transformToByteArray();
    if (!bytes) {
      throw new Error("Empty S3 body");
    }
    return Buffer.from(bytes);
  }

  return readFile(fsPathForOrderImageKey(storageKey));
}

export function resolveLocalOrderImagePathForRead(storageKey: string): string {
  return path.resolve(fsPathForOrderImageKey(storageKey));
}

export function localOrderImageRootResolved(): string {
  return path.resolve(WEBSITE_ORDER_REQUESTS_UPLOAD_ROOT);
}
