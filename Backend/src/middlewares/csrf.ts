import { doubleCsrf } from "csrf-csrf";
import type { Request } from "express";
import { env } from "../config/env.js";
import { CSRF_COOKIE_NAME, CSRF_HEADER_NAME, SESSION_COOKIE_NAME } from "../constants/auth.js";

// Double-submit CSRF protection from the maintained csrf-csrf package.
// The token is bound to the session cookie when one exists; before login it
// is bound to a stable anonymous identifier for this API.
const { generateCsrfToken, doubleCsrfProtection } = doubleCsrf({
  getSecret: () => env.CSRF_SECRET,
  getSessionIdentifier: (req: Request) =>
    (req.cookies?.[SESSION_COOKIE_NAME] as string | undefined) ?? "anonymous",
  cookieName: CSRF_COOKIE_NAME,
  cookieOptions: {
    httpOnly: true,
    sameSite: env.COOKIE_SAMESITE,
    secure: env.cookieSecure,
    path: "/",
  },
  size: 32,
  ignoredMethods: ["GET", "HEAD", "OPTIONS"],
  getCsrfTokenFromRequest: (req: Request) => req.headers[CSRF_HEADER_NAME] as string | undefined,
});

export { generateCsrfToken, doubleCsrfProtection as csrfProtection };
