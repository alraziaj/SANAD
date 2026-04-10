import { auth } from "./auth";
import { headers } from "next/headers";

export async function getSession(requestHeaders?: Headers) {
  const session = await auth.api.getSession({
    headers: requestHeaders ?? (await headers()),
  });
  return session;
}

export async function requireSession(requestHeaders?: Headers) {
  const session = await getSession(requestHeaders);
  if (!session || !(session as unknown as { user?: { id?: string } }).user?.id) {
    throw new Error("Unauthorized");
  }
  return session;
}
