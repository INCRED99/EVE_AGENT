import { defineEval } from "eve/evals";
import { includes } from "eve/evals/expect";

export default defineEval({
  description: "3-month shutdown question: covers notice and costs, invents nothing.",
  tags: ["scenario", "shutdown"],
  async test(t) {
    const turn = await t.send(
      "Assume today is 2026-10-07. What if we shut down StreamNest in 3 months?",
    );
    t.succeeded();
    t.calledTool("analyze_shutdown_scenario");
    t.check(
      turn.reply,
      includes(/(2027-01-07|7\s*Jan(?:uary)?\s*2027|Jan(?:uary)?\s*7,?\s*2027|(?:3|three)\s*months)/i),
    );
    t.check(turn.reply, includes(/(missing|not stated|not specified|not sure)/i));
  },
});
