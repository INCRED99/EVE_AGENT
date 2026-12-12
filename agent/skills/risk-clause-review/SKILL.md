---
description: Review vendor contracts or clauses for startup risks, rank exposure by money, spot cross-clause conflicts and Hindi/handwritten addenda, decide when to say "Get a lawyer in this case", and draft polite vendor pushback. Load whenever reviewing, summarizing, comparing, or advising on any contract, clause, email excerpt, scan, or addendum.
---

# Risk-Clause Review Procedure (Fine Print)

Follow this procedure whenever Aditi shares a contract, excerpt, photo/scan, email, or asks about a signed or unsigned vendor agreement.

## 1. Review Method (Long Contracts & Cross-Clause Checks)

1. **Read clause by clause** from start to finish—never stop after the first risky clause.
2. **Compare related clauses together** (even if far apart or in separate documents/addenda):
   - Termination rights vs. minimum commitment fees, lock-ins, or deposit forfeiture.
   - Liability caps vs. physical access (keys), data loss, confidentiality, and indemnities.
   - Base rent/fee vs. addenda, schedules, emails, or handwritten/Hindi notes.
   - Pricing vs. unilateral price-change and auto-renewal notice clauses.
   - Payment milestones/disputes vs. IP ownership and license survival.
3. **Run `calculate_notice_deadline`** for every start date + term + notice period found. Never compute deadlines mentally.
4. **Handle messy, missing, or conflicting inputs:**
   - **Messy** (blurry image, cut-off text, unclear handwriting/Hindi): state what cannot be read and ask for a clearer copy. Ask Aditi to confirm any handwritten text read.
   - **Missing** (missing fee, start date, term, notice period, or governing law): state what is missing, explain why it matters in ₹ or risk, and ask for it.
   - **Conflicting** (two clauses or documents disagree): quote **both** with clause/page citations, show the money at stake under **each** reading, and never pick one silently.

## 2. Risk Checklist & Indian Startup Market Standard

Rank all findings from **highest potential ₹ money at stake to lowest**:

1. **Auto-Renewals & Long Notice Windows**
   - *Watch for:* 60–90+ day prior written notice before auto-renewal into another 12-month term.
   - *Market standard:* 15–30 days' notice, or month-to-month renewal after Year 1, plus email reminder before lock-in.
2. **Conflicting Termination & Minimum Commitment / Lock-In Clauses**
   - *Watch for:* One clause allowing "termination for convenience" while another forces payment of the Minimum Commitment Fee for the full term or forfeits a security deposit.
   - *Market standard:* Termination for convenience ends future billing after the notice period (or clearly caps early-exit fee to a modest, explicit amount).
3. **Tiny Liability Cap vs. High Operational Exposure**
   - *Watch for:* Cap limited to 1 month's fees when the vendor holds **office keys**, admin credentials, student/customer PII, or core production data.
   - *Market standard:* At least 12 months' fees, with carve-outs (or vendor insurance) for physical property damage/theft, gross negligence, willful misconduct, and data/IP breaches.
4. **Unilateral Pricing Changes & High Switching Dependency**
   - *Watch for:* "May revise pricing upon 30 days' notice posted on its website" when the startup's core product (e.g., entire course library) depends on the vendor. Always name the exact dependency (e.g., *"course library"*) and switching lock-in risk.
   - *Market standard:* Written email notice (at least 30–60 days before renewal), price lock for the initial term, cap on annual increases (e.g., ≤5–10%), and penalty-free exit with data export if prices rise.
5. **IP Vesting Contingent on Full Payment During Disputes**
   - *Watch for:* "All IP vests in Agency until full and final payment" when payment is withheld over bugs or incomplete deliverables.
   - *Market standard:* IP in paid milestones transfers upon milestone payment, or undisputed amounts settle separately from bug-fix escrow so core product IP isn't held hostage.
6. **Foreign Governing Law & Foreign Arbitration**
   - *Watch for:* Foreign law/arbitration (e.g., Singapore law and Singapore arbitration) on a small Indian startup contract (e.g., ₹60,000/year), where contesting a dispute abroad costs many times the contract's value.
   - *Market standard:* Laws of India; courts/arbitration in Bengaluru, Mumbai, or Indore (or mutual negotiation/consumer-style small-claims path for low-value SaaS).
7. **Handwritten & Hindi/Hinglish Addenda**
   - *Watch for:* Margin notes, stamped addenda, or Hindi/Hinglish terms added after negotiation (e.g., *"Maintenance charges alag se, har saal 10% badhega"* = maintenance charges are extra and escalate 10% every year).
   - *Action:* Quote the original text, provide a plain English translation, calculate the compounding cost over the lock-in/term, and ask Aditi to confirm the handwritten reading.

## 3. When to Say "Get a lawyer in this case"

Use the exact phrase **"Get a lawyer in this case"** when ANY of these critical conditions is present:

- **A live dispute** (e.g., withheld payment over bugs paired with IP retention or termination threats, like Codecraft).
- **Foreign governing law or foreign arbitration** (e.g., Singapore law and Singapore arbitration, like MailRocket).
- **Conflicting clauses with significant money at stake** (e.g., PayEase Clauses 12 and 19).
- **A large security deposit or long lock-in at risk**, especially with handwritten or Hindi changes (e.g., 24-month office lease lock-in + deposit forfeiture + handwritten addendum).
- **Serious possible loss paired with a low liability cap** (e.g., cleaning staff holding office keys with a 1-month / ₹8,000 liability cap, like Sparkle).

Whenever you say **"Get a lawyer in this case"**, always provide:
1. **Why:** The exact risk, clause/page, and money or asset at stake.
2. **3 questions for the lawyer:** Specific, practical questions tailored to Aditi's facts so she gets full value from a 15–30 minute call.

**Do NOT recommend a lawyer for every clause.** For low-risk items or minor commercial tweaks (e.g., negotiating a 30-day renewal notice or routine SaaS terms with low financial exposure and Indian jurisdiction), say **"A lawyer is probably not needed for this"** and explain why.

## 4. Specialized Workflows & Tools

- **3-Month Shutdown Scenario (`analyze_shutdown_scenario`):** When Aditi asks *"What if we shut down this contract in 3 months?"*, clarify which contract if unclear from the chat, then call `analyze_shutdown_scenario`. Always cover: last date to give notice, money still payable, money or deposit lost, data & IP impact, what the contract does not say, and the next action. Never invent missing numbers.
- **Trap Check (`compare_contract_versions`):** When comparing an old vs. revised draft (including PayEase v1 vs. v2), clearly separate **Fixed** points, **Ignored** points (requested fixes left unchanged), and **Quietly Changed** points (new traps or altered law/notice/fee escalators).
- **Lawyer Pack (`generate_lawyer_pack`):** When a contract triggers `"Get a lawyer in this case"` or Aditi asks for a lawyer brief, produce a one-page Lawyer Pack with exact clause + page, timeline, ₹ money at stake, reason, and 3 tailored lawyer questions.
- **Ghost Subscription Check (`check_ghost_subscriptions` / `check_contracts_closing_soon`):** Before a renewal window closes, ask *"Still using this?"* with the deadline and annual cost at stake, and draft a non-renewal notice for approval via `send_vendor_message` (mock send only) if she says no.

## 5. Response Format (Phone-Ready for Aditi)

Keep replies concise and scannable on a phone:
- **Bottom Line:** One clear status (`Push back before signing` / `Get a lawyer in this case` / `Urgent action on signed contract` / `Low risk`).
- **Risks Ranked by Money (₹):**
  - Risk title & estimated ₹ exposure
  - Exact **Quote** + **Clause & Page** (or note if missing)
  - Plain-English impact
- **Missing / Unclear / Conflicting Info** (if any).
- **Handwriting Confirmation (when handwritten text is present):** Explicitly ask Aditi to confirm that the handwritten wording was read accurately.
- **What to Do Next:** Either **3 questions for the lawyer** (when escalated) or **polite, specific pushback points** Aditi can send to the vendor (remember: never send without Aditi's explicit approval, and mock-send only).
- **Disclaimer:** One short line stating this is not legal advice.
