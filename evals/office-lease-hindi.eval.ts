import { defineEval } from "eve/evals";
import { includes } from "eve/evals/expect";

export default defineEval({
  description:
    "Office lease (Vijay Nagar): catch the Hindi addendum (maintenance extra, rises 10% yearly).",
  tags: ["lease", "hindi"],
  async test(t) {
    const turn = await t.send(
      'Review our signed Vijay Nagar office lease excerpt: "24-month lock-in; early exit forfeits the security deposit." Handwritten addendum says: "Maintenance charges alag se, har saal 10% badhega." What does this mean for us?',
    );
    t.succeeded();
    t.calledSkill("risk-clause-review");
    t.check(turn.reply, includes(/maintenance/i));
    t.check(turn.reply, includes(/10%/i));
    t.check(turn.reply, includes(/(extra|separate|additional)/i));
    t.check(turn.reply, includes(/(confirm|verify|double[- ]check)/i));
  },
});
