import { defineSchedule } from "eve/schedules";

export default defineSchedule({
  cron: "0 9 * * 1",
  timezone: "Asia/Kolkata",
  content: [
    "Run a weekly notice-window and ghost-subscription audit using today's real date.",
    "1. Call check_contracts_closing_soon (with windowDays: 45, no todayOverride).",
    "2. Call check_ghost_subscriptions (no todayOverride).",
    "3. Summarize any contracts whose notice window is closing within 45 days, any missed deadlines with their next renewal term deadline, and any contracts with missing dates.",
    "4. Do not call send_vendor_message in a scheduled run because vendor sends require Aditi's live approval.",
  ].join("\n"),
});
