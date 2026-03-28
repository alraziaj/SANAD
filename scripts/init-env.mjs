import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const envPath = path.join(root, ".env");
const examplePath = path.join(root, ".env.example");

if (!fs.existsSync(examplePath)) {
  console.error("Missing .env.example");
  process.exit(1);
}
if (fs.existsSync(envPath)) {
  console.log(".env already exists — edit DATABASE_URL if you still see P1000.");
  process.exit(0);
}
fs.copyFileSync(examplePath, envPath);
console.log("Created .env from .env.example");
console.log("Edit DATABASE_URL: replace YOUR_POSTGRES_PASSWORD_HERE with your real PostgreSQL password.");
console.log('The DB user is usually `postgres` — not the literal word "user".');
console.log("Then: npm.cmd run db:migrate   and   npm.cmd run db:seed");
