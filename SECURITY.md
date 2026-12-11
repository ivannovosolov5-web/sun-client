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

Before accepting production credentials, verify the release checks on the actual HTTPS host. Payments require a separately configured provider and server-side confirmation.

## Run the HTTPS application

Use Python 3.11 or later with SQLite support. On a development machine with
OpenSSL, run `./dev.sh` from the checkout and open `https://localhost:3443`.
The script creates a local certificate and database outside the checkout.
For command-line checks, trust the specific certificate with
`curl --cacert /workspace/.sun-client-dev/localhost.crt https://localhost:3443/api/me`.
Set `SUN_DEV_STATE` to an absolute directory you own if `/workspace` is unavailable.

For deployment, run `python3 server.py` on a host with a persistent volume.
Configure the following in hosting settings:

| Name | Purpose |
| --- | --- |
| `SUN_ORIGIN` | Exact public HTTPS origin, without a trailing slash. Serves both the site and API. |
| `SUN_DB_PATH` | Absolute SQLite file path on a private, writable persistent volume outside the checkout. |
| `SUN_TLS_CERT`, `SUN_TLS_KEY` | Paths to the certificate chain and private key for the public hostname. |
| `SUN_BIND`, `SUN_PORT` | Listener address and port. Expose HTTPS only and preserve the public Host header if routing through a proxy. |
| `SUN_ADMIN_TOTP_SECRET` | Optional unpadded Base32 encoding of at least 20 random bytes. Store it in the host's secret store. Required before granting admin access. |

Register the administrator through the HTTPS site, configure the same TOTP
secret in their authenticator (SHA-1, six digits, 30 seconds), and run
`python3 server.py --promote-admin USERNAME` with the same database and secret.
This command revokes that account's existing sessions. Admin route and API
checks require a new login with the password and a fresh authenticator code.
Keep the host clock synchronized. Back up the database using SQLite's backup
mechanism and protect the backup as account data.

Browser requests that change state must send the exact site Origin, JSON, and
`X-Sun-Request: 1`. The server sends no cross-origin access grants. Display
prices are informational. The server returns quotes from its own catalog, and
the application accepts no payments. Media submissions are reviewed manually.
Subscription activation keys are shown once at creation and stored as hashes.

The static Vercel configuration supplies browser headers for a static copy.
Deploy the Python application itself for accounts and administration. Vercel's
serverless filesystem cannot serve as this application's persistent SQLite volume.

For Vercel, the Python function in `api/index.py` serves the same API using a
persistent Turso libSQL database. Connect a database in the hosting dashboard
and bind `TURSO_DATABASE_URL` (libsql://) and `TURSO_AUTH_TOKEN` to the function.
Set `SUN_ORIGIN` to the exact production HTTPS origin in the Production scope.
Use a separate preview database and the preview origin for preview deployments.
Vercel manages the TLS certificate. Tables are initialized on first use.
