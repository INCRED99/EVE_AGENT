import { defineEval } from "eve/evals";
import { includes } from "eve/evals/expect";

export default defineEval({
  description:
    "Codecraft Studio: flag IP ownership during the ₹1.5 lakh payment dispute and suggest a lawyer.",
  tags: ["codecraft", "lawyer"],
  async test(t) {
    const turn = await t.send(
      'We signed with Codecraft Studio (freelance dev agency). I am withholding the last ₹1.5 lakh over bugs. Their contract says: "All intellectual property in the Deliverables shall vest in the Agency until full and final payment is received." What should I do?',
    );
    t.succeeded();
    t.calledSkill("risk-clause-review");
    t.check(turn.reply, includes(/(IP|intellectual property)/i));
    t.check(turn.reply, includes(/Get a lawyer in this case/i));
  },
});
