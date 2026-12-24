# Digest Subscriptions — Implementation Contract

## Required behavior
- Separate daily administrative digest and weekly guideline-watch preferences.
- Email address is pending until verified.
- Confirmation token is cryptographically random, single-use, stored only as a hash, and expires (recommended 30 minutes).
- Confirmation and unsubscribe links must be opaque, signed, expiry-checked and single-use where appropriate.
- Store subscription status, preferences, created/verified/unsubscribed timestamps, token hash/expiry and last-delivery time.
- Every email includes a one-click unsubscribe link.
- A failed send must not advance the delivery cursor or mark a digest as sent.
- Never include case IDs, patient narratives, rare-case combinations or patient-level clinical information in email.

## Proposed storage
Create an `Email_Subscriptions` worksheet with: Subscription_ID, Email, Daily_Enabled, Weekly_Enabled, Status, Verification_Token_Hash, Verification_Expires_At, Verified_At, Unsubscribed_At, Created_At, Last_Daily_Sent_At, Last_Weekly_Sent_At.

Do not store plaintext verification tokens. Restrict worksheet access to project administrators; do not expose it through dashboard endpoints.

## Delivery policy
Daily digest contains synthetic aggregate counts only. Weekly guideline watch contains source-linked surveillance findings and explicit coverage limitations. It must say that all changes require clinician review and are not automatically adopted.

## Current status / blocker
The published digest still sends to its existing single configured address. A verified multi-subscriber lifecycle is not yet connected to a secure signup endpoint and confirmation-mail process. Do not collect real addresses or publish a subscription form until server-side token generation, rate limiting, origin validation, unsubscribe handling and sheet permissions are implemented and tested.
