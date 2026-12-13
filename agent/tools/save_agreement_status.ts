import { defineTool } from "eve/tools";
import { z } from "zod";
import { listStoredAgreements, upsertAgreement } from "../lib/agreements-memory.js";

export default defineTool({
  description:
    "Read ('list') or store/update ('save') agreements (signed, ignored, to_sign, or signed_disputed) in the in-memory ledger.",
  inputSchema: z.object({
    action: z.enum(["save", "list"]).optional().default("save"),
    name: z.string().optional(),
    vendor: z.string().optional(),
    category: z.string().optional(),
    status: z.enum(["signed", "ignored", "to_sign", "signed_disputed"]).optional(),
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
    if (input.action === "list") {
      return listStoredAgreements();
    }
    if (!input.name || !input.name.trim()) {
      return {
        error: "Agreement name is required when action is 'save'.",
        ...listStoredAgreements(),
      };
    }
    const saved = upsertAgreement({
      ...input,
      name: input.name,
      status: input.status ?? "to_sign",
      source: "chat",
    });
    const { summary } = listStoredAgreements();
    return {
      saved,
      portfolioSummary: summary,
    };
  },
});
