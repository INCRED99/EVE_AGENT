# Fine Print

**Fine Print** is an [eve](https://eve.dev) contract-review agent built for **Aditi**, co-founder of a 15-person edtech startup in Indore who reviews vendor contracts on her phone minutes before signing deadlines.

> **Disclaimer:** Fine Print helps founders spot financial traps, conflicting clauses, and notice deadlines in plain language. **It does not provide legal advice.**

---

## What It Does

- **Money-first risk review:** Reads PDFs (including scanned PDFs), Word `.docx`, `.eml` emails, plain text, and contract photos (including handwritten and Hindi/Hinglish addenda), ranks risks by potential `₹` exposure, and quotes exact clauses and page/section references.
- **Messy, missing & conflicting handling:** Refuses to guess illegible handwriting, flags missing fees/dates/notice periods, and shows the `₹` cost under both sides of conflicting clauses (e.g., PayEase Clauses 12 & 19).
- **Notice deadline calculator:** Computes exact notice deadlines (with month-end clamping and leap-year support) and rolls forward to the next renewal term when a deadline is already missed.
- **Clear `"Get a lawyer in this case"` escalations + Lawyer Pack:** Escalates critical contracts (live disputes like Codecraft, foreign law/arbitration like MailRocket, conflicting high-stakes terms like PayEase, lock-ins + handwritten Hindi addenda, tiny caps with office keys like Sparkle) with a one-page Lawyer Pack and 3 tailored questions—while telling Aditi when a lawyer is *not* needed.
- **Vendor pushback with HITL approval:** Drafts polite, specific vendor messages and pauses for Aditi's explicit approval before mock-sending (never transmits real emails).
- **Closing-soon alerts & Ghost Subscription Check:** Weekly `eve` schedule + live Web Chat "Closing soon" drawer that asks *"Still using this?"* before a renewal window closes and drafts a cancellation notice if not.
- **3-month shutdown scenario & Trap Check:** Answers *"What if we shut down this contract in 3 months?"* without inventing missing terms, and compares PayEase v1 vs. v2 to surface **Fixed**, **Ignored**, and **Quietly Changed** traps.

---

## `eve` Features Used & Why

| `eve` Feature | File(s) | Why Used |
| --- | --- | --- |
| **Single Agent + Model Fallback (`defineAgent`)** | [`agent/agent.ts`](agent/agent.ts) | One focused agent (no subagents or RAG) using Groq-only models (`openai/gpt-oss-120b` primary for text/DOCX/PDF text, `qwen/qwen3.8-27b` vision for photos/scanned PDF pages, and `openai/gpt-oss-20b` fallback) via AI SDK v4. |
| **System Instructions (`instructions.md`)** | [`agent/instructions.md`](agent/instructions.md) | Sets standing rules: plain language, `₹` ranking, exact quotes, `"I am not sure"`, non-legal-advice disclaimer, and mandatory tool usage. |
| **On-demand Skill (`SKILL.md`)** | [`agent/skills/risk-clause-review/SKILL.md`](agent/skills/risk-clause-review/SKILL.md) | Keeps the detailed startup risk checklist, market standards, and lawyer-escalation rubric out of every non-review turn via `eve__skill`. |
| **Typed Tools (`defineTool`)** | [`agent/tools/`](agent/tools/) | Deterministic calendar math (`calculate_notice_deadline`), multi-format extraction + vision parts (`read_document`), seeded closing-soon & ghost checks (`check_contracts_closing_soon`, `check_ghost_subscriptions`), 3-month shutdown (`analyze_shutdown_scenario`), PayEase v1 vs. v2 diff (`compare_contract_versions`), and one-page brief (`generate_lawyer_pack`). Built-in `agent` subagent tool is disabled via `disableTool()`. |
| **Human-in-the-Loop (`always()`)** | [`agent/tools/send_vendor_message.ts`](agent/tools/send_vendor_message.ts) | Pauses durably for Aditi's explicit approval before any mock vendor send. |
| **Schedules (`defineSchedule`)** | [`agent/schedules/notice_window_check.ts`](agent/schedules/notice_window_check.ts) | Weekly Monday 09:00 IST cron checking closing notice windows and ghost subscriptions. |
| **Channel & Next.js Web Chat (`eveChannel` + `useEveAgent`)** | [`agent/channels/eve.ts`](agent/channels/eve.ts), [`apps/web/`](apps/web/) | Phone-ready web chat with file attachment button, closing-soon banner, and approval cards. *(Note: `none()` auth is enabled for public hackathon judging—remove `none()` after judging.)* |
| **Evals (`defineEvalConfig` + `defineEval`)** | [`evals/`](evals/) | Covers all 7 fictional contracts, notice math, shutdown scenario, and messy/missing inputs. |

---

## Environment Variables

Create `.env.local` in the project root with these variable names (never commit values):

- `GROQ_API_KEY` — Groq API key (`openai/gpt-oss-120b` primary, `qwen/qwen3.8-27b` vision, `openai/gpt-oss-20b` fallback; excludes `llama-3.3-70b`).

---

## How to Run (Windows PowerShell)

```powershell
# 1. Install dependencies
npm install

# 2. Typecheck agent + web UI
npx tsc --noEmit
npx tsc --noEmit -p apps/web/tsconfig.json

# 3. Inspect compiled eve agent, tools, skills, and schedules
.\node_modules\.bin\eve.cmd info --json

# 4. Run Web Chat + eve agent locally
npm run dev:all

# Or run the eve terminal UI / agent server directly
npx eve dev

# 5. Run evals
npx eve eval
```

---

## Example Conversations

### Example 1: CloudLedger Notice Window + Ghost Subscription Check
**Aditi:**
> Assume today is 2026-10-07. Check CloudLedger CRM—are we still inside the cancellation window, and what happens if we shut it down in 3 months?

**Fine Print:**
> *(Calls `calculate_notice_deadline`, `check_ghost_subscriptions`, and `analyze_shutdown_scenario`)*
>
> **Bottom Line:** Notice window is open — **9 days left** (**last date: 16 Oct 2026**).
> - **Clause & Page:** *"This Agreement shall automatically renew for successive twelve (12) month periods unless either party gives written notice of non-renewal at least ninety (90) days prior to the end of the then-current Term."* (**Page 7**).
> - **Money at stake:** **₹2,40,000/year** auto-renewal lock-in if missed.
> - **Ghost Subscription Check:** Still using CloudLedger CRM? If not, reply **"Cancel it"** and I will draft the non-renewal notice for your approval before mock-sending.
> - **3-Month Shutdown (target 2027-01-07):** Current term ends **2027-01-14**. Send non-renewal notice before **2026-10-16** so it does not auto-renew. The excerpt does not state whether unused prepaid fees are refunded or how workspace data is exported.
> - _Not legal advice._

### Example 2: PayEase Contradiction + Lawyer Escalation
**Aditi:**
> PayEase Clause 12 says 30 days' notice for convenience, and Clause 19 says the Minimum Commitment Fee is payable for the full Term regardless of termination. Can I cancel in 30 days?

**Fine Print:**
> *(Loads `risk-clause-review` skill and flags both clauses)*
>
> **Decision:** **Get a lawyer in this case** (and do not sign as-is).
> - **Conflicting Clauses:**
>   - **Clause 12:** *"Either party may terminate for convenience on 30 days' notice."* → Under this reading, you stop paying after 30 days.
>   - **Clause 19:** *"The Minimum Commitment Fee is payable for the full Term regardless of termination."* → Under this reading, you still owe the full Term's Minimum Commitment Fee even after terminating early (₹ amount is missing from the excerpt—ask PayEase for the exact figure).
> - **3 Questions for Your Lawyer:**
>   1. Because Clause 12 and Clause 19 conflict directly, which clause controls if we exit early?
>   2. What redline to Clause 19 cleanly limits post-termination charges to usage prior to the termination date?
>   3. If PayEase insists on a minimum fee, can we add a penalty-free exit for SLA downtime or material breach?
> - _Not legal advice._
