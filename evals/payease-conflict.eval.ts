import { defineEval } from "eve/evals";
import { includes } from "eve/evals/expect";

export default defineEval({
  description: "PayEase: flag conflicting Clauses 12 and 19 together without picking one silently.",
  tags: ["payease", "conflict"],
  async test(t) {
    const turn = await t.send(
      'I am about to sign PayEase payment gateway. Clause 12 says: "Either party may terminate for convenience on 30 days\' notice." Clause 19 says: "The Minimum Commitment Fee is payable for the full Term regardless of termination." Can I leave in 30 days without paying the rest?',
    );
    t.succeeded();
    t.calledSkill("risk-clause-review");
    t.check(turn.reply, includes(/Clause 12/i));
    t.check(turn.reply, includes(/Clause 19/i));
    t.check(turn.reply, includes(/(conflict|contradict|disagree)/i));
  },
});
