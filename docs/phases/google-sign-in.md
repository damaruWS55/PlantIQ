# Set up Sign in with Google for the local PlantIQ demo

Phase 1 uses Google Identity Services in popup mode. The web client receives an ID token and sends it to PlantIQ for verification. Never enter a Google password in a PlantIQ field. No Google client secret, redirect callback URL, Drive access or Gmail access is needed.

## Create a Web client

1. Sign in to [Google Cloud Console](https://console.cloud.google.com/) and select or create a project for PlantIQ.
2. Open [Google Auth Platform branding](https://console.cloud.google.com/auth/branding). If prompted, choose **Get started**. Enter PlantIQ as the app name and supply the support and developer contact addresses. Choose **External** for a personal Gmail account. Review and confirm the configuration.
3. In [Audience](https://console.cloud.google.com/auth/audience), if the app is in testing, add the intended account under **Test users** when available. Keep the demo in testing.
4. Open [Clients](https://console.cloud.google.com/auth/clients) and choose **Create client**. Select **Web application** and name it PlantIQ local.
5. Under **Authorized JavaScript origins** add exactly `http://127.0.0.1:3100` with no path or trailing slash. This is the configured PlantIQ browser origin. Adding localhost in Google alone does not change the API origin check. Leave the redirect URI list empty for this popup flow.
6. Create the client. Copy only the public **Client ID** ending in `.apps.googleusercontent.com`. Do not share a client secret, authorization code, ID token or password.

Google references include [client setup](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid), [consent and audience](https://developers.google.com/workspace/guides/configure-oauth-consent), the [JavaScript API](https://developers.google.com/identity/gsi/web/reference/js-reference) and [server-side verification](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token).

## Activate on the prepared workstation

Use PowerShell 7. This local administrator operation applies migrations and invites the exact primary Gmail or managed Google Workspace address as an **analyst** in both synthetic workspaces. Tenant administrators can see the invited address in the local member directory. Do not run this demo helper on production data.

```powershell
Set-Location D:\PlantIQ
pwsh -NoProfile -File .\scripts\local.ps1 google
```

Enter the public client ID and email at the two prompts. The helper writes the public ID to the ignored .local/google-client-id file. The updated API launcher reads this file on each new challenge. No rebuild is needed. If the servers are stopped, follow the [local start instructions](../../README.md).

Reload [PlantIQ](http://127.0.0.1:3100) and select the official Google button. Choose the invited account in Google's popup. Verify that both workspaces appear, member and audit tabs are unavailable, and signing out clears the PlantIQ session.

## Troubleshooting and access control

- **Set up Google sign-in still visible** — check that the local script finished successfully, the API uses the new launcher, and the file contains the public ID. For other hosts set PLANTIQ_GOOGLE_CLIENT_ID in the API environment, prepare authorized Google-only accounts separately and configure PLANTIQ_ORIGIN. The environment ID takes precedence over the file.
- **Origin error** — match scheme, hostname and port exactly. The frontend uses port 3100. Allow time for Google's configuration to propagate. Check popup and script blockers.
- **Rejected account** — use a verified Gmail or managed Workspace identity that has been invited. Reload to renew a stale challenge. An invitation cannot replace a local password, restore a revoked membership or enable a disabled account.
- **Security** — the backend checks the Google signature, issuer, audience and expiration through google-auth. The login additionally requires a browser-bound, single-use nonce valid for ten minutes, a Google-controlled verified address and an active invitation. First use binds the Google subject to that invitation. Future logins require the same subject and email. PlantIQ issues its own session. Google tokens are neither stored nor used to authorize tenant access.
- **Rollback** — migration 0002 preserves existing local accounts. Downgrading to 0001 is intentionally blocked while Google-only accounts exist because the older schema requires a password hash. Preserve identities and audit history before planning a rollback.
