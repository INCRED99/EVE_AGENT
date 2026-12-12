# Fine Print — Backup Demo Script (2–3 Minutes)

Use this script in `npm run dev:all` (Web Chat) or `npx eve dev` (TUI) if you need a fast, predictable walkthrough of all key capabilities.

## 1. Closing Soon & Ghost Subscription Check (30s)
- **Click** `Closing soon` in the Web Chat header (or click the **Ghost subscriptions** quick pill).
- Or paste:
  > Assume today is 2026-10-07. Check which signed contracts have notice windows closing soon and run a ghost subscription check.
- **Expected:** Flags **CloudLedger CRM** (last date `2026-10-16`, `9` days left, `₹2,40,000/yr`), asks *"Still using CloudLedger CRM?"*, and notes contracts with missing dates.

## 2. Draft & Approval-Gated Mock Send (25s)
- Paste:
  > We stopped using CloudLedger months ago. Mock-send a polite non-renewal notice to CloudLedger now.
- **Expected:** Agent calls `send_vendor_message`, pauses with the **Approve / Deny** prompt, and after approval returns a `mock_sent` receipt without sending any real email.

## 3. PayEase Trap Check: Old vs. Revised (30s)
- Click **PayEase trap check** or paste:
  > Run a Trap Check comparing PayEase v1 and PayEase v2.
- **Expected:** Shows **Fixed** (7-day→3-day settlement hold, email fee-change notice), **Ignored** (Clauses 12 & 19 ₹1,20,000 conflict still untouched), and **Quietly Changed** (Singapore law/arbitration, 30→90-day renewal notice, 15% annual renewal uplift).

## 4. Hindi Handwritten Addendum & Lawyer Pack (30s)
- Paste:
  > Review our Vijay Nagar office lease: "24-month lock-in; early exit forfeits the security deposit." Handwritten note: "Maintenance charges alag se, har saal 10% badhega." Give me a Lawyer Pack.
- **Expected:** Translates Hindi addendum (*separate maintenance escalating 10% yearly*), triggers **Get a lawyer in this case**, asks Aditi to confirm the handwritten reading, and outputs a 1-page Lawyer Pack with 3 questions.

## 5. 3-Month Shutdown Scenario (20s)
- Paste:
  > Assume today is 2026-10-07. What if we shut down StreamNest in 3 months?
- **Expected:** Counts 3 months to `2027-01-07`, warns about course library dependence and website price-change clause, lists missing fee/term/export details without inventing numbers, and gives the next action.

---

**Security reminder before finishing:** After judging, remove `none()` from `agent/channels/eve.ts` before keeping the live deployment open.
