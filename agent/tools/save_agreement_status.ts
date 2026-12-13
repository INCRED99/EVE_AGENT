import { defineTool } from "eve/tools";
import { z } from "zod";
import { listStoredAgreements, upsertAgreement } from "../lib/agreements-memory.js";

export default defineTool({
  description:
    "Store or update an agreement status (signed, ignored, to_sign, or signed_disputed) and verdict in the in-memory agreements ledger.",
  inputSchema: z.object({
    name: z.string().min(1),
    vendor: z.string().optional(),
    category: z.string().optional(),
    status: z.enum(["signed", "ignored", "to_sign", "signed_disputed"]),
    signVerdict: z
      .enum(["can_sign", "push_back", "do_not_sign", "already_signed", "ignored"])
      .optional(),
    worryLevel: z.enum(["high", "moderate", "low"]).optional(),
    annualFeeInr: z.number().nonnegative().nullable().optional(),
    monthlyFeeInr: z.number().nonnegative().nullable().optional(),
    clauseRef: z.string().optional(),
    decisionReason: z.string().optional(),
    lawyerNeeded: z.boolean().optional(),
  }),
  async execute(input) {
    const saved = upsertAgreement({ ...input, source: "chat" });
    const { summary } = listStoredAgreements();
    return {
      saved,
      portfolioSummary: summary,
    };
  },
});
