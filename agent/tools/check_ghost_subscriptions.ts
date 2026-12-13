import { defineTool } from "eve/tools";
import { z } from "zod";
import { getClosingSoonReport } from "../lib/contracts.js";
import { parseIsoDate } from "../lib/dates.js";

export default defineTool({
  description:
    "Run a Ghost Subscription Check across signed recurring tools: finds subscriptions whose renewal notice window is open or closing soon, asks 'Are you still using this?', and prepares a draft cancellation message ready for explicit user approval if not.",
  inputSchema: z.object({
    windowDays: z
      .number()
      .int()
      .min(1)
      .max(365)
      .optional()
      .default(60)
      .describe("Look-ahead window in days before a notice deadline closes. Defaults to 60."),
    todayOverride: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format.")
      .optional()
      .describe("Optional YYYY-MM-DD reference date for tests or demos. Omit for real today."),
  }),
  async execute({ windowDays, todayOverride }) {
    if (todayOverride !== undefined) {
      parseIsoDate(todayOverride);
    }
    const report = getClosingSoonReport({
      windowDays,
      todayOverride,
      includeUnsigned: false,
    });

    const subscriptionItems = report.all.filter((item) => item.contract.isSubscription);

    const candidates = subscriptionItems
      .filter((item) => item.status === "closing_soon" || item.status === "open" || item.status === "missed")
      .map((item) => {
        const feeText =
          item.contract.annualFeeInr !== null
            ? `₹${item.contract.annualFeeInr.toLocaleString("en-IN")}/year`
            : item.contract.monthlyFeeInr !== null
              ? `₹${item.contract.monthlyFeeInr.toLocaleString("en-IN")}/month`
              : "amount not specified";

        const deadlineNote =
          item.status === "missed"
            ? `Notice deadline for the current term (${item.currentTerm?.lastNoticeDate}) was MISSED (${item.daysPastDeadline}d ago). Next term deadline is ${item.nextTerm?.lastNoticeDate ?? "unknown"}.`
            : `Last date to cancel before auto-renewal is ${item.currentTerm?.lastNoticeDate} (${item.daysUntilDeadline} day(s) left).`;

        const draftCancellation = {
          vendorName: item.contract.vendor,
          recipientEmail: item.contract.vendorEmail,
          contractName: item.contract.name,
          messageType: "non_renewal" as const,
          subject: `Non-Renewal Notice — ${item.contract.name}`,
          body: [
            `Hi ${item.contract.vendor} team,`,
            ``,
            `Please treat this email as our written notice of non-renewal for our ${item.contract.name} agreement (started ${item.contract.startDate ?? "[start date]"}, term ending ${item.currentTerm?.termEnd ?? "[term end]"}).`,
            ``,
            `We do not wish to auto-renew for the upcoming term. Kindly confirm receipt of this notice in writing and share instructions/timeline for exporting our workspace data before the term ends.`,
            ``,
            `Thanks,`,
            `Aditi Joshi`,
          ].join("\n"),
        };

        return {
          id: item.contract.id,
          name: item.contract.name,
          noticeStatus: item.status,
          feeText,
          lastNoticeDate: item.currentTerm?.lastNoticeDate ?? null,
          daysUntilDeadline: item.daysUntilDeadline,
          daysPastDeadline: item.daysPastDeadline,
          nextTermLastNoticeDate: item.nextTerm?.lastNoticeDate ?? null,
          promptQuestion: `Still using ${item.contract.name} (${feeText})? ${deadlineNote} If not, I can prepare a cancellation notice for your approval before sending.`,
          draftCancellation,
        };
      });

    const missingScheduleSubs = subscriptionItems
      .filter((item) => item.status === "missing_dates")
      .map((item) => ({
        id: item.contract.id,
        name: item.contract.name,
        missingFields: item.missingFields,
      }));

    return {
      today: report.today,
      windowDays: report.windowDays,
      candidates,
      missingScheduleSubscriptions: missingScheduleSubs,
    };
  },
});
