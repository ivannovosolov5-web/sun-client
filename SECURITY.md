# Security release checklist

Production release is blocked until the following are implemented and tested:

- Secrets only in server environment variables; never in client bundles. Scan all Git refs and rotate exposed credentials with their providers.
- Managed authentication with salted password hashing; no plaintext passwords.
- Server-managed sessions with Secure, HttpOnly, SameSite cookies, expiry and revocation.
- Server-side validation of all forms and authoritative prices; no trust in client roles or amounts.
- Parameterized database queries and deny-by-default row-level security.
- Contextual output encoding, strict CSP and CSRF protection for state-changing requests.
- HTTPS and security headers; same-origin API by default, exact origin allowlist if cross-origin is required.
- Server-enforced administrator roles and MFA; no reliance on hidden URLs.
- Disable production debug output; generic client errors, redacted server logs; audit dependencies and remove unused packages.
- Test unauthorized access, session expiry, input validation and security headers in preview before production deployment.

Current branch disables demo authentication and payment flows; this is containment, not a complete backend. Do not accept real credentials or payments until release gates pass.
