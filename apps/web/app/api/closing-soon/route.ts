import { NextResponse } from "next/server";
import { getClosingSoonReport } from "../../../../../agent/lib/contracts";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const windowParam = searchParams.get("windowDays");
  const parsedWindow = windowParam ? Number.parseInt(windowParam, 10) : 45;
  const windowDays =
    Number.isFinite(parsedWindow) && parsedWindow >= 1 && parsedWindow <= 365
      ? parsedWindow
      : 45;
  const todayOverride = searchParams.get("today") ?? undefined;

  const report = getClosingSoonReport({ windowDays, todayOverride });

  const formatEntry = (item: (typeof report.all)[number]) => ({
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
    missingFields: item.missingFields,
  });

  return NextResponse.json({
    today: report.today,
    windowDays: report.windowDays,
    closingSoon: report.closingSoon.map(formatEntry),
    missed: report.missed.map(formatEntry),
    openLater: report.openLater.map(formatEntry),
    missingDates: report.missingDates.map(formatEntry),
  });
}
