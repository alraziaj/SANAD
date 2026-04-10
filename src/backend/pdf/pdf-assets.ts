import fs from "node:fs";
import path from "node:path";

function guessMime(filename: string): string {
  const ext = filename.split(".").pop()?.toLowerCase();
  if (ext === "png") return "image/png";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "svg") return "image/svg+xml";
  return "application/octet-stream";
}

/**
 * React-PDF is most reliable with data URIs for local images on Windows.
 */
export function publicImageDataUri(filename: string): string | null {
  const p = path.resolve(process.cwd(), "public", filename);
  if (!fs.existsSync(p)) return null;
  const mime = guessMime(filename);
  const b64 = fs.readFileSync(p).toString("base64");
  return `data:${mime};base64,${b64}`;
}

