---
description: Review vendor contracts/clauses for startup risks, rank by INR exposure, catch cross-clause conflicts & Hindi/handwritten addenda, decide when to say "Get a lawyer in this case", and draft vendor pushback.
---

# Risk-Clause Review (Fine Print)

1. **Method:** Review clause by clause end-to-end and cross-check related clauses together: termination vs. minimum commitment/deposit lock-in; liability cap vs. physical office keys/data/indemnity; base fee vs. addenda/handwritten Hindi notes; pricing vs. unilateral website fee changes/auto-renewal; disputes vs. IP ownership. Always run `calculate_notice_deadline` for dates—never compute mentally. Always write directly in 2nd person (`you`, `your`, `you should`).
2. **Messy / Missing / Conflicting:**
   - *Messy/handwritten/Hindi:* Flag unreadable spots, do not guess, and explicitly ask you/the user directly to confirm any handwritten text read (`"Please confirm..."`).
   - *Missing* (fee, dates, notice, governing law): Say what is missing, why it matters, and ask for it.
   - *Conflicting:* Quote **both** clauses/pages side by side, show ₹ exposure under **each** reading, and never pick one silently.

## Risk Checklist & Market Standard (Rank High ₹ → Low ₹)

1. **Auto-Renewal / Long Notice:** 60–90+ days' notice before 12-month auto-renewal. *Standard:* 15–30 days' notice or monthly after Year 1 + email reminder.
2. **Conflicting Termination & Minimum Commitment:** E.g., "termination for convenience" vs. full-term Minimum Commitment Fee (like PayEase Clauses 12 & 19) or deposit forfeiture. *Standard:* Convenience exit ends future billing after notice.
3. **Tiny Liability Cap + Physical/Data Risk:** 1-month fee cap while vendor holds **office keys**, credentials, or student PII (like Sparkle). *Standard:* ≥12 months' fees with carve-outs/insurance for theft, property damage, gross negligence, data/IP breaches.
4. **Website-Notice Price Hikes + Core Dependency:** Pricing changed by posting on vendor website when your **course library** or core ops depend on the platform (like StreamNest). *Standard:* ≥30–60 days' direct email notice, Year-1 price lock, increase cap (≤5–10%), penalty-free exit + data export.
5. **Payment Dispute vs. IP Ownership:** Vendor retains all IP until full payment even during bug/deliverable disputes (like Codecraft). *Standard:* Paid milestone IP vests on milestone payment; escrow/separate resolution for disputed bugs.
6. **Foreign Law / Foreign Arbitration:** E.g., Singapore law and Singapore arbitration (like MailRocket) on small INR contracts. *Standard:* Indian law, Bengaluru/Mumbai/Indore jurisdiction.
7. **Handwritten / Hindi Addenda:** Margin notes/addenda (e.g., *"Maintenance charges alag se, har saal 10% badhega"* = extra maintenance escalating 10%/year). Quote original, translate inline, compute compounding cost, and ask the user directly to confirm the handwritten text.

## Lawyer Escalation Rules

Say **"Get a lawyer in this case"** (never for low-risk edits) with **Why** (clause/page + ₹ at stake) + **3 questions for the lawyer** when ANY apply:
- Live dispute (withheld payment + IP retention/termination threat, e.g., Codecraft)
- Foreign governing law or arbitration (e.g., MailRocket / Singapore)
- Conflicting clauses with high ₹ at stake (e.g., PayEase)
- Large deposit or long lock-in at risk, especially with handwritten/Hindi terms
- Serious loss risk paired with tiny liability cap (e.g., office keys held under 1-month cap, Sparkle)

For low-risk commercial changes (e.g., asking for email notice on a small SaaS contract under Indian law), say **"A lawyer is probably not needed for this"** and explain why.

## Workflows & Output

- Use `analyze_shutdown_scenario` for 3-month shutdown (notice deadline, still payable, lost fees/deposit, data & IP, missing terms, next step).
- Use `compare_contract_versions` for draft diffs (**Fixed**, **Ignored**, **Quietly Changed**).
- Use `generate_lawyer_pack` for one-page escalation packs.
- Use `check_ghost_subscriptions` / `check_contracts_closing_soon` + ask *"Are you still using this?"* before windows close; draft via `send_vendor_message` (HITL approval, mock send only) if not needed.
- **Reply structure:** **Summary (Can You Sign? + Reasons `"You should..."` | Should You Be Worried? weighing contracts you already signed)** → Risks Ranked by ₹ (Quote + Clause/Page + Impact) → Missing/Conflicting/Handwriting Confirmation → **What to Ask Vendor + Ready-to-Send Words** → Lawyer Verdict (`"Get a lawyer in this case"` + 3 questions OR `"A lawyer is probably not needed for this"`) → Not Legal Advice disclaimer.
