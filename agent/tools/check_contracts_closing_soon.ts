import { defineTool } from "eve/tools";
import { z } from "zod";
import { getClosingSoonReport } from "../lib/contracts.js";
import { parseIsoDate } from "../lib/dates.js";

export default defineTool({
  description:
    "Check seeded contracts in the portfolio for notice windows that are closing soon, already missed, or missing dates.",
  inputSchema: z.object({
    windowDays: z
      .number()
      .int()
      .min(1)
      .max(365)
      .optional()
      .default(45)
      .describe("Threshold in days to classify an upcoming notice deadline as closing soon."),
    todayOverride: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format.")
      .optional()
      .describe("Optional YYYY-MM-DD reference date for tests or demos. Omit for real today."),
    includeUnsigned: z
      .boolean()
      .optional()
      .default(false)
      .describe("Include unsigned ('to_sign') contracts alongside signed contracts."),
  }),
  async execute({ windowDays, todayOverride, includeUnsigned }) {
    if (todayOverride !== undefined) {
      parseIsoDate(todayOverride);
    }
    const report = getClosingSoonReport({
      windowDays,
      todayOverride,
      includeUnsigned,
    });

    const summarize = (item: (typeof report.all)[number]) => ({
      id: item.contract.id,
      name: item.contract.name,
      status: item.contract.status,
      noticeStatus: item.status,
      lastNoticeDate: item.currentTerm?.lastNoticeDate ?? null,
      daysUntilDeadline: item.daysUntilDeadline,
      daysPastDeadline: item.daysPastDeadline,
      termEnd: item.currentTerm?.termEnd ?? null,
      nextTermLastNoticeDate: item.nextTerm?.lastNoticeDate ?? null,
      annualFeeInr: item.contract.annualFeeInr,
      monthlyFeeInr: item.contract.monthlyFeeInr,
      missingFields: item.missingFields,
      clauseRef: item.contract.clauseRef,
    });

    return {
      today: report.today,
      windowDays: report.windowDays,
      closingSoon: report.closingSoon.map(summarize),
      missed: report.missed.map(summarize),
      openLater: report.openLater.map(summarize),
      missingDates: report.missingDates.map(summarize),
    };
  },
});
