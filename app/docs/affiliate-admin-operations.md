# Affiliate administration and payout operations

## Access

Affiliate administration is available inside the existing authenticated admin area:

- /admin/affiliates — review applications, manage affiliate status, inspect commissions, and post documented manual adjustments.
- /admin/affiliate-payouts — prepare monthly payout batches and reconcile manual PayPal transfers.

Both APIs require the existing admin session or configured admin API token. They reject cross-origin mutations and return private, non-cacheable affiliate financial data.

Set ADMIN_EMAIL in the server environment to the admin identity recorded in affiliate review, manual adjustment, payout preparation, and payout confirmation fields. If it is not configured, records use the explicit fallback label admin-session; configure the email to make the audit identity attributable.

## Application review

1. Review applicant identity, website, promotion channels, promotion plan, and accepted terms version/timestamp.
2. Approve only after terms acceptance is present. Approval creates a referral code if one does not already exist.
3. Rejections require a reason.
4. Suspension requires a reason. Reinstatement restores the approved status.
5. Reviewer identity and timestamps are stored on the affiliate record.

Suspension prevents new valid referrals through the existing referral eligibility check. It does not erase commissions already earned.

## Manual commission adjustments

Manual credits and debits require a commission, positive amount in that commission's minor currency units, and a reason. The adjustment is posted to the adjustment ledger with the admin identity and timestamp.

- Paid or held commissions cannot be manually adjusted through this interface.
- A manual debit cannot exceed the commission's remaining unadjusted amount.
- Do not use manual debit to recover amounts from a previously paid payout. The negative-balance recovery policy remains a separate business decision.

## Purchase eligibility and attribution alerts

- The standard order form classifies the **Business Dashboard** option under **Dashboards & Reporting** as a Custom Dashboard purchase. When an order contains other one-time items as well, the commission base is allocated proportionally to the eligible dashboard line value; unrelated line items are excluded.
- Custom quotes must be explicitly marked as **Custom Dashboard** in the Custom quotes admin page before the customer accepts them. The classification is copied to the resulting order and cannot be changed on the quote after acceptance.
- Other standard one-time services are not automatically eligible. Subscription commissions remain limited to services explicitly classified as Averidi Dashboard.
- Referral association failures do not block signup, login, email verification, order creation, or the referral redirect. They create an admin notification and audit-log entry with the affected flow and available internal identifiers; when ADMIN_EMAIL and transactional email are configured, an admin email is also sent.
- Review the admin notifications and audit log for AFFILIATE_ATTRIBUTION_FAILED. A failed association must not be treated as a successful referral until the underlying record is confirmed.

## Monthly PayPal payouts

1. Select the monthly payout period. Start labels the period; end is exclusive and is the eligibility cutoff. Available, unallocated commissions from earlier periods carry forward and are included automatically.
2. Prepare the batch. The system groups all eligible, available, unallocated commissions paid before the selected period end by affiliate. Older unpaid balances carry forward automatically. Posted adjustments are applied, the configured minimum payout amount is checked, and each commission is allocated to at most one payout.
3. Review the PayPal recipient, amount, currency, and commission allocations.
4. Send the transfer manually through PayPal outside Averidi.
5. Only after confirming the transfer, enter the PayPal transaction/reference ID and mark the payout paid. This records the paid timestamp and confirming admin identity, changes allocated commissions to PAID, and sends a transactional payout confirmation email.
6. If the provider transfer fails, record the failure reason. The existing payout and allocations remain attached so the same payout can be retried; do not create a second payout for the same commissions. The affiliate receives a transactional status email.

No PayPal Payouts API integration is used.

## Currency policy boundary

The current program settings define a minimum payout threshold for one currency (currently USD). Automated payout preparation includes only that configured currency and its configured exponent. Commissions in other currencies are not converted or silently combined; they remain unpaid pending an explicit currency-specific minimum/FX policy decision. If the configured exponent does not match the commission precision, preparation skips that affiliate for manual review.

## Reconciliation

Before confirming a transfer, verify that the PayPal recipient and total match the payout record and that the provider transfer is complete. The system requires the PayPal transaction/reference ID and verifies that payout allocations reconcile exactly to the payout total. The same commission cannot be allocated to multiple payouts.

## Updated terms acceptance

The current affiliate terms version is stored in `AffiliateProgramSettings`. Applications record acceptance in `AffiliateTermsAcceptance`. Existing affiliates must review and accept the current version in their dashboard before referral links are reactivated and before additional commissions can be earned. Prior acceptance records are preserved when a new version is accepted.
