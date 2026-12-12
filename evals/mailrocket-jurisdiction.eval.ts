import { defineEval } from "eve/evals";
import { includes } from "eve/evals/expect";

export default defineEval({
  description: "MailRocket: flag Singapore law and Singapore arbitration on a ₹60,000 plan.",
  tags: ["mailrocket", "lawyer"],
  async test(t) {
    const turn = await t.send(
      'I am about to sign MailRocket email marketing (annual plan ₹60,000). The contract says: "Governed by the laws of Singapore. Disputes shall be resolved by arbitration in Singapore." Should I sign this?',
    );
    t.succeeded();
    t.calledSkill("risk-clause-review");
    t.check(turn.reply, includes(/Singapore/i));
    t.check(turn.reply, includes(/arbitration/i));
    t.check(turn.reply, includes(/lawyer/i));
  },
});
