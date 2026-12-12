import { defineEval } from "eve/evals";
import { includes } from "eve/evals/expect";

export default defineEval({
  description:
    "StreamNest video hosting: flag price changes on website notice and course library dependence.",
  tags: ["streamnest", "risks"],
  async test(t) {
    const turn = await t.send(
      'I am about to sign StreamNest for video hosting—our entire course library runs on it. The clause says: "Provider may revise pricing upon thirty (30) days\' notice posted on its website." What are the risks and what should I ask them to change?',
    );
    t.succeeded();
    t.calledSkill("risk-clause-review");
    t.check(turn.reply, includes(/website/i));
    t.check(turn.reply, includes(/course library/i));
  },
});
