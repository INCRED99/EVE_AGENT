# Fine Print

**Fine Print** is an [eve](https://eve.dev) contract-review agent built for Indian startup founders who need to understand vendor agreements on a phone in minutes—before signing or before an auto-renewal window closes.

> **Disclaimer:** Fine Print summarizes commercial risks, deadlines, and clauses in plain English. **It does not provide legal advice.**

---

## What It Does

- **Instant Sign & Worry Summary (in 2nd person):** Tells you directly whether you can sign (or should push back / escalate), **why**, and **how worried you should be** given the agreements you have already signed.
- **Money-First Risk Ranking & Ready-to-Send Pushback:** Reads PDFs (including scanned PDFs), Word `.docx`, `.eml` emails, pasted clauses, and photos (including handwritten and Hindi/Hinglish addenda), ranks risks by `₹` exposure, quotes exact clauses/pages, lists specific changes to ask the vendor, and gives copy-pasteable words you can send (with HITL approval for mock sends).
- **Notice Window & Ghost Subscription Check:** Computes exact cancellation deadlines (month-end clamping + leap years + next-term rollover) and checks closing-soon renewals (*"Are you still using this?"*).
- **Trap Check & One-Page Lawyer Pack:** Diffs draft contract revisions (**Fixed**, **Ignored**, **Quietly Changed**) and builds a one-page lawyer brief with 3 counsel questions when escalation is warranted—while telling you when a lawyer is **not** needed.
- **In-Memory Agreements Ledger (`/agreements`):** Tracks signed, ignored, pending (`To Sign`), and disputed agreements in memory across the dashboard and `/agreements` page without mutating repo JSON on Vercel.

---

## `eve` Features Used & Why

| `eve` Feature | File(s) | Why Used |
| --- | --- | --- |
| **Single Agent + Multi-Key Groq Router (`defineAgent`)** | [`agent/agent.ts`](agent/agent.ts) | Rotates across configured Groq API keys (`openai/gpt-oss-120b` for text/docs, `qwen/qwen3.8-27b` vision with compact tool schemas & two-stage OCR fallback, `openai/gpt-oss-20b` fallback; excludes `llama-3.3-70b`). |
| **System Rules (`instructions.md`)** | [`agent/instructions.md`](agent/instructions.md) | Enforces 2nd-person voice, `₹` risk ranking, exact citations, missing/Hindi/conflicting handling, dynamic new-contract analysis, and non-legal-advice notice. |
| **On-Demand Skill (`SKILL.md`)** | [`agent/skills/risk-clause-review/SKILL.md`](agent/skills/risk-clause-review/SKILL.md) | Loads Indian startup risk standards and `"Get a lawyer in this case"` rubric on demand via `eve__skill`. |
| **Typed Tools (`defineTool`)** | [`agent/tools/`](agent/tools/) | Deterministic notice math (`calculate_notice_deadline`), multi-format parsing (`read_document`), shutdown analysis (`analyze_shutdown_scenario`), draft diff (`compare_contract_versions`), lawyer brief (`generate_lawyer_pack`), closing-soon & ghost checks, and in-memory ledger (`save_agreement_status`). Built-in subagents are disabled via `disableTool()`. |
| **Human-in-the-Loop (`always()`)** | [`agent/tools/send_vendor_message.ts`](agent/tools/send_vendor_message.ts) | Pauses for explicit user approval before any mock vendor send. |
| **Schedules (`defineSchedule`)** | [`agent/schedules/notice_window_check.ts`](agent/schedules/notice_window_check.ts) | Weekly Monday 09:00 IST audit of closing notice windows and ghost subscriptions. |
| **Web Chat & APIs (`eveChannel` + Next.js)** | [`agent/channels/eve.ts`](agent/channels/eve.ts), [`apps/web/`](apps/web/) | Phone-ready chat, 4 pasted-clause options, Notice Radar drawer, `/agreements` memory view, and `To Sign -> Signed` controls. *(Note: `none()` auth is enabled for hackathon judging—remove after judging. Memory & sandbox customization remain out of scope with `eve` defaults.)* |
| **Eval Suite (`defineEval`)** | [`evals/`](evals/) | Covers all 7 fictional test contracts, date math, shutdown scenario, Hindi addenda, and messy/missing inputs. |

---

## Environment Variables

Create `.env.local` in the project root with variable **names only** (never commit values):

- `GROQ_API_KEY` — Primary Groq API key (`openai/gpt-oss-120b` + `qwen/qwen3.8-27b` vision + `openai/gpt-oss-20b`).
- `GROQ_API_KEYS` — Optional comma-separated fallback Groq API keys (rotated automatically on rate limits; `GROQ_API_KEY_1`..`GROQ_API_KEY_10` are also supported).

---

## How to Run (Windows PowerShell)

```powershell
# 1. Install dependencies
npm install

# 2. Typecheck agent + web UI & inspect compiled eve manifest
npx tsc --noEmit
npx tsc --noEmit -p apps/web/tsconfig.json
.\node_modules\.bin\eve.cmd info --json

# 3. Start Web Chat + eve agent locally
npm run dev:all

# 4. Run evals sequentially
.\node_modules\.bin\eve.cmd eval --max-concurrency 1
```

---

## Example Conversations

### Example 1: Notice Window + 3-Month Shutdown Check
**You:**
> Assume today is 2026-10-07. Check CloudLedger CRM—can we still cancel, and what happens if we shut it down in 3 months?

**Fine Print:**
> *(Calls `calculate_notice_deadline`, `analyze_shutdown_scenario`, and `save_agreement_status`)*
>
> **Summary:** Your notice window is **still open** (**9 days left — last date: 16 Oct 2026**). **Should you be worried?** Moderate—if you miss 16 Oct 2026, you lock in another **₹2,40,000** for 12 months alongside your existing Sparkle, Codecraft (`₹1.5L` dispute), and Vijay Nagar lease obligations.
> **Quote & Page:** *"written notice of non-renewal at least ninety (90) days prior to the end of the then-current Term."* (**Page 7**).
> **Ready-to-Send Words:** Polite non-renewal email prepared for approval via `send_vendor_message` (mock send only). *(Not legal advice.)*

### Example 2: Conflicting Pre-Sign Clauses (PayEase)
**You:**
> Clause 12 says 30-day termination for convenience. Clause 19 says the Minimum Commitment Fee is payable for the full Term regardless of termination. Can I sign this?

**Fine Print:**
> **Summary — Do NOT sign yet (`Get a lawyer in this case`):** Clauses 12 and 19 directly contradict each other. You should push back before signing; worry level is **High** if a full-term minimum fee is triggered on top of your signed obligations.
> **Vendor Pushback:** Ask PayEase to delete *"regardless of termination"* in Clause 19 and clarify that Clause 12 termination stops future monthly minimums, plus ask for the exact fee amount and term length (currently missing). *(Not legal advice.)*

---

## Packaging for Submission

Create a clean `.zip` of the project excluding `node_modules`, `.eve`, `.output`, and `.env.local`:

```powershell
# Exclude node_modules, .eve, .output, .next, .vercel, .git, and .env.local
```
