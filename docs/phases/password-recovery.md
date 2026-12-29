# Local password recovery

PlantIQ can send recovery codes through a dedicated Gmail sender. The sender is optional and separate from Google sign-in. Missing settings disable recovery with a translated message. Never enter a Google password in a PlantIQ form.

## Configure the sender later

1. Use a dedicated sender approved for the pilot. Enable [Google 2-Step Verification and create an app password](https://support.google.com/accounts/answer/185833). Some managed accounts restrict app passwords. Keep the value private. Do not use a Google OAuth client secret.
2. Apply migration 0003 with the migration owner as described in the [setup guide](../../README.md). Keep the repository’s `locales` folder available to the backend. The API loads email templates from these catalogs.
3. Stop the running API. In a fresh PowerShell 7 process from the project root, run the following command. Enter the Gmail sender address and app password at the prompts. Start the web service separately as usual.

```powershell
pwsh -NoProfile -File .\scripts\local.ps1 api-mail
```

The launcher removes spaces from the masked app password and passes both settings through the child process environment. It does not write them to a file. For other installations supply `PLANTIQ_GMAIL_SENDER` and `PLANTIQ_GMAIL_APP_PASSWORD` privately to the API process. Restrict access to that process. Revoke the app password after the pilot. The regular `api` launcher works without email settings.

## Verify delivery

Use a pre-existing, active local account with a reachable address you control. The synthetic `@example.test` accounts have no delivery inbox. Google-only accounts, including pending invitations, cannot acquire a local password here. The current demo needs a separate approved local mailbox account for a live delivery check. Configuring the sender does not create a recipient.

1. Select the forgot-password action on the login page. Enter the local account email and request the code once.
2. Check the inbox and spam folder. Use the latest eight digits within ten minutes. Choose a new PlantIQ password of 12–256 characters and repeat it.
3. Verify the prior sessions have ended, sign in with the new password and check the expected memberships. Keep codes, message contents and personal addresses out of evidence.

## Controls and limits

The request endpoint returns a generic acceptance for every eligible or ineligible address when configured. An in-process background task checks eligibility and sends via [Gmail SMTP](https://support.google.com/a/answer/176600) with certificate verification on port 465. Acceptance does not guarantee delivery. A transport failure invalidates the affected challenge and records a redacted warning. Check sender settings before retrying. Delivery has no durable queue or retry on restart.

The API limits requests to one per address per minute and five per hour, plus ten per source per minute. Reset checks are limited to ten per address and thirty per source per minute. A fresh challenge replaces the previous one. Five incorrect codes exhaust a challenge. Only an Argon2id hash is stored. The reset locks and consumes the challenge, rechecks local account status, changes the password and revokes all sessions in one transaction. No automatic login follows. See the [OWASP recovery guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).

Before production, review abuse monitoring, durable delivery, password policy, retention of expired records, security notifications and secret storage. The pilot uses one proxy address for local requests.
