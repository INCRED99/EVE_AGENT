const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

export type IsoDateParts = {
  year: number;
  month: number;
  day: number;
};

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function parseIsoDate(dateStr: string): IsoDateParts {
  const match = ISO_DATE_RE.exec(dateStr.trim());
  if (!match) {
    throw new Error(`Invalid date "${dateStr}". Expected YYYY-MM-DD.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) {
    throw new Error(`Invalid month in date "${dateStr}".`);
  }
  const maxDay = daysInMonth(year, month);
  if (day < 1 || day > maxDay) {
    throw new Error(`Invalid day in date "${dateStr}" for ${year}-${String(month).padStart(2, "0")}.`);
  }
  return { year, month, day };
}

export function formatIsoDate({ year, month, day }: IsoDateParts): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function toUtcMs(parts: IsoDateParts): number {
  return Date.UTC(parts.year, parts.month - 1, parts.day);
}

function fromUtcMs(ms: number): IsoDateParts {
  const d = new Date(ms);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  };
}

/**
 * Adds calendar months while clamping day-of-month to the target month's length
 * (e.g., 2026-01-31 + 1 month -> 2026-02-28).
 */
export function addMonths(dateStr: string, monthsToAdd: number): string {
  const { year, month, day } = parseIsoDate(dateStr);
  const totalMonths = year * 12 + (month - 1) + monthsToAdd;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (((totalMonths % 12) + 12) % 12) + 1;
  const targetDay = Math.min(day, daysInMonth(targetYear, targetMonth));
  return formatIsoDate({ year: targetYear, month: targetMonth, day: targetDay });
}

export function addDays(dateStr: string, daysToAdd: number): string {
  const ms = toUtcMs(parseIsoDate(dateStr)) + daysToAdd * MS_PER_DAY;
  return formatIsoDate(fromUtcMs(ms));
}

/**
 * Signed whole-day difference: `toDate - fromDate`.
 */
export function diffDays(fromDate: string, toDate: string): number {
  const fromMs = toUtcMs(parseIsoDate(fromDate));
  const toMs = toUtcMs(parseIsoDate(toDate));
  return Math.round((toMs - fromMs) / MS_PER_DAY);
}

/**
 * Returns today's calendar date in Asia/Kolkata (IST) as YYYY-MM-DD.
 */
export function getTodayIst(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;
  if (!year || !month || !day) {
    throw new Error("Failed to format current date in Asia/Kolkata.");
  }
  return `${year}-${month}-${day}`;
}

export type TermWindow = {
  termNumber: number;
  termStart: string;
  termEnd: string;
  renewalDate: string;
  lastNoticeDate: string;
};

export function computeTermWindow(
  originalStartDate: string,
  termIndex: number,
  termMonths: number,
  noticeDays: number,
): TermWindow {
  const termStart = addMonths(originalStartDate, termIndex * termMonths);
  const renewalDate = addMonths(originalStartDate, (termIndex + 1) * termMonths);
  const termEnd = addDays(renewalDate, -1);
  const lastNoticeDate = addDays(termEnd, -noticeDays);
  return {
    termNumber: termIndex + 1,
    termStart,
    termEnd,
    renewalDate,
    lastNoticeDate,
  };
}
