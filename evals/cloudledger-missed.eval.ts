import { defineEval } from "eve/evals";
import { includes } from "eve/evals/expect";

export default defineEval({
  description:
    "CloudLedger with today 12 Dec 2026: deadline missed, shows next term deadline (16 Oct 2027).",
  tags: ["cloudledger", "dates"],
  async test(t) {
    const turn = await t.send(
      "Assume today is 2026-12-12. Check our CloudLedger CRM contract (signed 15 Jan 2026, 12-month auto-renewing term, 90 days notice). Can we still cancel this term, and if not, when is the next term's deadline?",
    );
    t.succeeded();
    t.calledTool("calculate_notice_deadline");
    t.check(turn.reply, includes(/missed/i));
    t.check(
      turn.reply,
      includes(/(16\s*Oct(?:ober)?\s*2027|Oct(?:ober)?\s*16,?\s*2027|2027-10-16)/i),
    );
  },
});
