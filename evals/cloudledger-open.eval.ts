import { defineEval } from "eve/evals";
import { includes } from "eve/evals/expect";

export default defineEval({
  description:
    "CloudLedger (start 15 Jan 2026, 12 months, 90 days notice, today 7 Oct 2026): last date 16 Oct 2026, 9 days left.",
  tags: ["cloudledger", "dates"],
  async test(t) {
    const turn = await t.send(
      'Assume today is 2026-10-07. Our CloudLedger CRM annual plan started 15 Jan 2026, has a 12-month term, and says: "This Agreement shall automatically renew for successive twelve (12) month periods unless either party gives written notice of non-renewal at least ninety (90) days prior to the end of the then-current Term." When is the last date to cancel and how many days are left?',
    );
    t.succeeded();
    t.calledTool("calculate_notice_deadline");
    t.check(
      turn.reply,
      includes(/(16\s*Oct(?:ober)?\s*2026|Oct(?:ober)?\s*16,?\s*2026|2026-10-16)/i),
    );
    t.check(turn.reply, includes(/\b9\s*days?\b/i));
  },
});
