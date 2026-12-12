import { defineTool } from "eve/tools";
import { z } from "zod";
import payeaseV1 from "../data/payease-v1.txt?raw";
import payeaseV2 from "../data/payease-v2.txt?raw";

type ClauseEntry = {
  heading: string;
  body: string;
};

function parseClauses(text: string): ClauseEntry[] {
  const lines = text.split(/\r?\n/);
  const clauses: ClauseEntry[] = [];
  let currentHeading: string | null = null;
  let currentBody: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^(?:Clause|Section)\s+\d+/i.test(trimmed)) {
      if (currentHeading !== null) {
        clauses.push({ heading: currentHeading, body: currentBody.join(" ").trim() });
      }
      currentHeading = trimmed.replace(/:$/, "");
      currentBody = [];
    } else if (currentHeading !== null && trimmed.length > 0) {
      currentBody.push(trimmed);
    }
  }
  if (currentHeading !== null) {
    clauses.push({ heading: currentHeading, body: currentBody.join(" ").trim() });
  }
  return clauses;
}

export default defineTool({
  description:
    "Run a Trap Check comparing an old contract draft against a revised draft (defaults to the fictional PayEase v1 vs v2 pair when preset='payease'). Highlights Fixed, Ignored, and Quietly Changed points.",
  inputSchema: z.object({
    preset: z
      .enum(["payease", "custom"])
      .optional()
      .default("payease")
      .describe("Use 'payease' for the seeded PayEase v1 vs v2 trap check, or 'custom' with oldText and newText."),
    oldText: z.string().optional().describe("Original contract text (required when preset='custom')."),
    newText: z.string().optional().describe("Revised contract text (required when preset='custom')."),
    requestedFixes: z
      .array(z.string())
      .optional()
      .describe("Optional list of clauses/issues Aditi asked the vendor to fix."),
  }),
  async execute({ preset, oldText, newText, requestedFixes }) {
    if (preset === "payease" && (!oldText || !newText)) {
      return {
        pair: "PayEase v1 (initial draft) vs PayEase v2 (revised draft, fictional pair)",
        oldSource: "agent/data/payease-v1.txt",
        newSource: "agent/data/payease-v2.txt",
        fixed: [
          {
            clause: "Clause 7 (Settlement Hold)",
            oldQuote: "PayEase may hold merchant settlement payouts for up to fourteen (14) business days during routine risk review.",
            newQuote: "PayEase may hold merchant settlement payouts for up to three (3) business days during routine risk review.",
            impact: "Cash flow improved: payout hold reduced from 14 business days to 3 business days.",
          },
          {
            clause: "Clause 10 (Fee Revisions)",
            oldQuote: "Provider may revise transaction processing fees upon fifteen (15) days' notice posted on its website.",
            newQuote: "Provider may revise transaction processing fees only upon thirty (30) days' prior written notice sent by email to the Merchant's registered billing contact.",
            impact: "Notice upgraded from 15-day website posting to 30-day email notice.",
          },
        ],
        ignored: [
          {
            clause: "Clause 12 & Clause 19 (Termination vs Minimum Commitment conflict)",
            oldQuote: "Clause 12: \"Either party may terminate for convenience on 30 days' notice.\" | Clause 19: \"The Minimum Commitment Fee is payable for the full Term regardless of termination.\"",
            newQuote: "Unchanged verbatim in v2 (Minimum Commitment Fee remains ₹1,20,000 for the full Term regardless of termination).",
            moneyAtStakeInr: 120000,
            impact: "Major trap ignored: if you cancel after 30 days' notice, PayEase can still demand up to ₹1,20,000 (the full 12-month Minimum Commitment Fee).",
          },
        ],
        quietlyChanged: [
          {
            clause: "Clause 22 (Governing Law & Disputes)",
            oldQuote: "This Agreement is governed by the laws of India, and courts in Bengaluru shall have exclusive jurisdiction.",
            newQuote: "This Agreement is governed by the laws of Singapore. Disputes shall be resolved by arbitration in Singapore.",
            impact: "Quietly shifted from Indian law / Bengaluru courts to Singapore law and Singapore arbitration (legal dispute costs could easily exceed the ₹1,20,000 contract).",
          },
          {
            clause: "Clause 15 (Auto-Renewal)",
            oldQuote: "...written notice at least thirty (30) days prior to the end of the then-current Term.",
            newQuote: "...written notice at least ninety (90) days prior to the end of the then-current Term.",
            impact: "Notice window quietly tripled from 30 days to 90 days.",
          },
          {
            clause: "Clause 3 (Fees & Term)",
            oldQuote: "The Minimum Commitment Fee for the Initial Term is ₹1,20,000.",
            newQuote: "The Minimum Commitment Fee for the Initial Term is ₹1,20,000, renewing at a 15% uplift on each automatic renewal.",
            moneyAtStakeInr: 18000,
            impact: "Quietly added a 15% automatic renewal price hike (+₹18,000/year, taking Year 2 minimum commitment to ₹1,38,000).",
          },
        ],
        lawyerNeeded: true,
        lawyerReason:
          "Get a lawyer in this case: Clause 12 and Clause 19 still directly conflict over ₹1,20,000, and v2 quietly introduced Singapore governing law and Singapore arbitration.",
      };
    }

    if (!oldText || !newText) {
      throw new Error("Provide both oldText and newText when preset='custom'.");
    }

    const oldClauses = parseClauses(oldText);
    const newClauses = parseClauses(newText);
    const oldMap = new Map(oldClauses.map((c) => [c.heading.toLowerCase(), c]));
    const newMap = new Map(newClauses.map((c) => [c.heading.toLowerCase(), c]));

    const changed: Array<{ heading: string; oldText: string; newText: string }> = [];
    const unchanged: Array<{ heading: string; text: string }> = [];
    const added: Array<{ heading: string; text: string }> = [];
    const removed: Array<{ heading: string; text: string }> = [];

    for (const [key, oldClause] of oldMap) {
      const updated = newMap.get(key);
      if (!updated) {
        removed.push({ heading: oldClause.heading, text: oldClause.body });
      } else if (updated.body !== oldClause.body) {
        changed.push({ heading: oldClause.heading, oldText: oldClause.body, newText: updated.body });
      } else {
        unchanged.push({ heading: oldClause.heading, text: oldClause.body });
      }
    }
    for (const [key, newClause] of newMap) {
      if (!oldMap.has(key)) {
        added.push({ heading: newClause.heading, text: newClause.body });
      }
    }

    return {
      pair: "Custom contract revision comparison",
      requestedFixes: requestedFixes ?? [],
      changed,
      unchanged,
      added,
      removed,
      rawLineComparisonFallback:
        oldClauses.length === 0 || newClauses.length === 0
          ? { oldLength: oldText.length, newLength: newText.length, oldText, newText }
          : null,
    };
  },
});
