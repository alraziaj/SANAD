"use client";

import { createAuthClient } from "better-auth/react";

/**
 * Do not pin baseURL to localhost: when you open the site via a LAN IP (e.g.
 * http://172.20.10.5:3000), the client must call /api/auth on that same origin
 * so session cookies stay same-site. Omitting baseURL lets Better Auth use
 * `window.location.origin` in the browser.
 */
export const authClient = createAuthClient({
  basePath: "/api/auth",
});

export const { signIn, signUp, signOut, useSession } = authClient;
