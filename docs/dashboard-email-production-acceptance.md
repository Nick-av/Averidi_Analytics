# Dashboard production email acceptance — item 33

## Current implementation boundary

The Dashboard uses the same email environment-variable names and Resend API as the Averidi website (`RESEND_API_KEY`, `EMAIL_FROM` and `ADMIN_EMAIL`). Configure them directly in the independent Dashboard runtime; the Dashboard does not read the website's environment file, database, or application process. Customer-facing messages use the approved Averidi signature and are delivered as plain-text transactional email.

Implemented email triggers:
- account verification (24-hour expiry; single-use link);
- password reset (30-minute single-use link);
- verification resend (reissues the verification link and invalidates earlier unused links);
- workspace invitation (7-day expiry, bound to the invited email and a verified account);
- trial welcome (queued when a workspace trial is created);
- trial expiry reminder (queued for three days before the trial end);
- paid subscription welcome (first verified successful subscription payment);
- payment receipt (each verified successful subscription payment);
- renewal confirmation (subsequent verified successful subscription payments);
- scheduled cancellation confirmation (once when the provider confirms cancellation at period end);
- scheduled subscription expiry reminder (three days before access ends after scheduled cancellation);
- administrator alerts for verified new customer accounts, new free trials, successful initial/subsequent payments, scheduled cancellations and refunds/reversals.
- desktop licence reminders (7 days, 3 days, 24 hours, expiry day) and licence-expired notice.

Customer messages and separate administrator alerts are queued transactionally in the Dashboard-owned email outbox. Administrator alerts are sent to `ADMIN_EMAIL` (default `support@averidi.com`), independently of customer email addresses. The administrator alert stream covers verified account registration, trial creation, successful payments, scheduled cancellations and refunds/reversals. Configure the recipient in the Dashboard runtime using the same variable name as the website; do not change or read the website process. Stripe and PayPal webhook event idempotency, unique notification event keys, provider idempotency keys, worker leases and bounded retries prevent webhook retries from creating duplicate customer messages. Payment failure/authentication notices remain with Stripe or PayPal; the Dashboard does not send a competing payment-failure email. A scheduled cancellation email is sent once when cancellation is confirmed; access remains active through the paid period and no second cancellation email is sent at period end.

Verification resend invalidates earlier unused verification tokens and is rate-limited. Password-reset requests invalidate earlier unused reset tokens, return a non-enumerating success response for unknown/already-verified accounts, and are rate-limited. Reset confirmation consumes the token once and revokes existing sessions. Failed signup delivery removes the unverified account; failed invitation delivery revokes the invitation.

## Required production configuration

Configure these values in the independent Dashboard production runtime. The website configuration and code remain unchanged:

- `RESEND_API_KEY`: Resend API key authorized for the production sending domain.
- `EMAIL_FROM`: approved sender mailbox on that verified domain, e.g. `Averidi <support@averidi.com>`.
- `ADMIN_EMAIL`: administrator alert recipient; set this to `support@averidi.com` in the Dashboard runtime. This is separate from customer recipients and must be a monitored Averidi mailbox.
- `DASHBOARD_PUBLIC_URL` and `DASHBOARD_PUBLIC_ORIGIN`: identical HTTPS origin, without a path; currently the intended host is `https://app.averidi.com`.

Use a distinct API key and sender identity for staging. Do not put real credentials in this repository, logs, issue comments or chat.

## DNS and sender-domain acceptance

Obtain the exact DNS record names and values from the Resend domain configuration screen for the chosen sending domain. Publish those exact values at the authoritative DNS provider; do not copy example SPF/DKIM values from generic documentation.

- **SPF:** publish the provider-supplied SPF authorization. If an SPF record already exists, merge the authorized sender mechanism into the existing record; never publish multiple SPF records for one hostname.
- **DKIM:** publish every provider-supplied DKIM record exactly, including selector and target/value.
- **DMARC:** publish a DMARC TXT policy at `_dmarc.<sending-domain>`. Begin with a monitored policy appropriate to the organization's rollout, review aggregate reports, then tighten enforcement under the domain owner's change process. Do not silently overwrite an existing DMARC policy.
- Confirm the provider reports the domain and required sending records as verified. Also confirm the visible From address is authorized for that domain.
- Confirm MX/return-path or other provider-required records where Resend explicitly requires them. SPF, DKIM and DMARC alone do not prove inbox placement.

The repository cannot publish DNS, access the Resend account, verify domain ownership, or observe mailbox receipt. Those actions require the authorized domain/provider operator.

## Production acceptance procedure

Perform this on the deployed staging environment first, then repeat on production with a controlled internal recipient:

1. Record the provider domain status and the actual SPF, DKIM and DMARC DNS results; retain evidence without exposing API keys.
2. Send a real signup verification email. Confirm the From identity, inbox delivery, HTTPS link, successful verification, expired-token rejection and resend behavior.
3. Request password recovery. Confirm delivery, 30-minute expiry, single-use behavior, rejection of a reused/expired link, and revocation of existing sessions after successful reset.
4. Confirm that a verified new account, a new trial, a successful Stripe payment, a successful PayPal payment, a scheduled cancellation and a refund each produce one administrator message at the configured admin mailbox. Retry the relevant webhook/event and confirm no duplicate admin alert is delivered.
5. Send a workspace invitation to an address controlled by the tester. Confirm delivery, role and workspace are correct, link expiry is seven days, a mismatched account cannot accept it, and revoked/accepted/expired links cannot be reused.
5. Verify the provider's delivery event for each message and inspect the received message headers for SPF=pass, DKIM=pass and DMARC=pass/aligned. A provider API success alone is not proof of inbox delivery.
6. Verify failures: invalid provider key, unverified sender, provider rejection and timeout must not report a successful signup/invitation. Confirm safe retry/resend behavior and no token is written to application logs.
7. Test each queued billing message using a controlled trial, successful Stripe payment, successful PayPal payment, renewal and scheduled cancellation. Confirm that provider webhook retries do not create duplicate outbox rows or duplicate messages. Confirm payment-failure and authentication notices are handled by the provider and are not duplicated by Dashboard.

## Evidence record

For each environment, record date/time, environment, sending domain, provider domain status, SPF result, DKIM result, DMARC result, test recipient (masked), message type, provider message ID, mailbox result, authentication-header result and operator. Never record the API key, full verification/reset/invitation URL, token, or message body containing a secret.

## Safe status

Until the operator completes DNS/provider verification and real mailbox tests, the application code and example configuration are only source-level preparation. Do not claim production email delivery is verified or enable customer production traffic on that basis.

## Mailbox delivery acceptance

Verify **mailbox delivery** by confirming each test message reaches the real recipient inbox (including spam-folder checks); a successful provider API response alone is not proof of delivery. Cover account verification, password recovery, workspace invitations and desktop licence notices. Dashboard sends its own subscription lifecycle emails through its independent Resend configuration. Confirm Stripe/PayPal do not send duplicate customer-facing receipt or cancellation messages if those provider notifications are enabled.
