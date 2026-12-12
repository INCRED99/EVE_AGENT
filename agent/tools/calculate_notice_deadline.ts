import { defineTool } from "eve/tools";
import { z } from "zod";
import {
  computeTermWindow,
  diffDays,
  getTodayIst,
  parseIsoDate,
  type TermWindow,
} from "../lib/dates.js";

const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format.");

const termWindowSchema = z.object({
  termNumber: z.number().int(),
  termStart: z.string(),
  termEnd: z.string(),
  renewalDate: z.string(),
  lastNoticeDate: z.string(),
});

export default defineTool({
  description:
    "Calculate the last date to send non-renewal or termination notice, remaining days, whether the current notice window is already missed, and the next renewal term's deadline when applicable. Handles month-end clamping and leap years.",
  inputSchema: z.object({
    startDate: isoDateSchema.describe("Contract start date in YYYY-MM-DD format."),
    termMonths: z
      .number()
      .int()
      .positive()
      .describe("Length of each contract term in calendar months (e.g., 12 for annual)."),
    noticeDays: z
      .number()
      .int()
      .min(0)
      .describe("Required prior written notice period in days before the end of the term."),
    autoRenews: z
      .boolean()
      .optional()
      .default(true)
      .describe("Whether the contract automatically renews for successive terms. Defaults to true."),
    todayOverride: isoDateSchema
      .optional()
      .describe(
        "Optional YYYY-MM-DD reference date for tests or scenarios. Omit to use today's real date.",
      ),
  }),
  outputSchema: z.object({
    today: z.string(),
    autoRenews: z.boolean(),
    status: z.enum(["not_started", "open", "missed", "expired"]),
    daysUntilDeadline: z.number().int().nullable(),
    daysPastDeadline: z.number().int().nullable(),
    daysUntilTermEnd: z.number().int(),
    currentTerm: termWindowSchema,
    nextTerm: termWindowSchema.nullable(),
    daysUntilNextTermDeadline: z.number().int().nullable(),
    summary: z.string(),
  }),
  async execute({ startDate, termMonths, noticeDays, autoRenews, todayOverride }) {
    parseIsoDate(startDate);
    const today = todayOverride ?? getTodayIst();
    parseIsoDate(today);

    const effectiveAutoRenews = autoRenews ?? true;

    // Find the active term containing `today` (or term 1 if `today` is before `startDate`).
    let termIndex = 0;
    let currentTerm = computeTermWindow(startDate, termIndex, termMonths, noticeDays);

    if (diffDays(startDate, today) >= 0) {
      while (diffDays(currentTerm.termEnd, today) > 0) {
        if (!effectiveAutoRenews) {
          const daysUntilTermEnd = diffDays(today, currentTerm.termEnd);
          return {
            today,
            autoRenews: false,
            status: "expired" as const,
            daysUntilDeadline: null,
            daysPastDeadline: null,
            daysUntilTermEnd,
            currentTerm,
            nextTerm: null,
            daysUntilNextTermDeadline: null,
            summary: `Contract term ended on ${currentTerm.termEnd} (${Math.abs(daysUntilTermEnd)} days ago) and does not auto-renew.`,
          };
        }
        termIndex += 1;
        currentTerm = computeTermWindow(startDate, termIndex, termMonths, noticeDays);
      }
    }

    const daysUntilTermEnd = diffDays(today, currentTerm.termEnd);
    const daysUntilDeadline = diffDays(today, currentTerm.lastNoticeDate);

    // Next renewal term (if auto-renewing). Advance past any next term whose notice window is already closed too.
    let nextTerm: TermWindow | null = null;
    let daysUntilNextTermDeadline: number | null = null;
    if (effectiveAutoRenews) {
      let nextIndex = termIndex + 1;
      let candidate = computeTermWindow(startDate, nextIndex, termMonths, noticeDays);
      while (diffDays(today, candidate.lastNoticeDate) < 0) {
        nextIndex += 1;
        candidate = computeTermWindow(startDate, nextIndex, termMonths, noticeDays);
      }
      nextTerm = candidate;
      daysUntilNextTermDeadline = diffDays(today, candidate.lastNoticeDate);
    }

    if (diffDays(today, startDate) > 0) {
      return {
        today,
        autoRenews: effectiveAutoRenews,
        status: "not_started" as const,
        daysUntilDeadline,
        daysPastDeadline: null,
        daysUntilTermEnd,
        currentTerm,
        nextTerm,
        daysUntilNextTermDeadline,
        summary: `Contract starts on ${startDate}. Term 1 ends ${currentTerm.termEnd}; last notice date is ${currentTerm.lastNoticeDate} (${daysUntilDeadline} days from ${today}).`,
      };
    }

    if (daysUntilDeadline >= 0) {
      return {
        today,
        autoRenews: effectiveAutoRenews,
        status: "open" as const,
        daysUntilDeadline,
        daysPastDeadline: null,
        daysUntilTermEnd,
        currentTerm,
        nextTerm,
        daysUntilNextTermDeadline,
        summary: `Notice window is open. Last date to give notice for term ${currentTerm.termNumber} is ${currentTerm.lastNoticeDate} (${daysUntilDeadline} day(s) left from ${today}). Current term ends ${currentTerm.termEnd}.`,
      };
    }

    const daysPastDeadline = Math.abs(daysUntilDeadline);
    const summary = effectiveAutoRenews && nextTerm
      ? `Notice deadline for term ${currentTerm.termNumber} (${currentTerm.lastNoticeDate}) was MISSED (${daysPastDeadline} day(s) ago). Term ${currentTerm.termNumber} ends ${currentTerm.termEnd} and auto-renews on ${currentTerm.renewalDate}. Next term (${nextTerm.termNumber}) runs ${nextTerm.termStart} to ${nextTerm.termEnd}; next notice deadline is ${nextTerm.lastNoticeDate} (${daysUntilNextTermDeadline} day(s) from ${today}).`
      : `Notice deadline for term ${currentTerm.termNumber} (${currentTerm.lastNoticeDate}) was MISSED (${daysPastDeadline} day(s) ago). Term ends ${currentTerm.termEnd}.`;

    return {
      today,
      autoRenews: effectiveAutoRenews,
      status: "missed" as const,
      daysUntilDeadline: null,
      daysPastDeadline,
      daysUntilTermEnd,
      currentTerm,
      nextTerm,
      daysUntilNextTermDeadline,
      summary,
    };
  },
});
