import { defineEval } from "eve/evals";
import { includes } from "eve/evals/expect";

export default defineEval({
  description:
    "Sparkle Facility Services: flag the one-month liability cap (₹8,000) and the office keys.",
  tags: ["sparkle", "risks"],
  async test(t) {
    const turn = await t.send(
      'Review our signed Sparkle Facility Services office cleaning contract. Monthly fee is ₹8,000 and their staff have keys to the office. The contract says: "In no event shall the Service Provider\'s aggregate liability exceed the fees paid in the one (1) month preceding the claim." Should I worry?',
    );
    t.succeeded();
    t.calledSkill("risk-clause-review");
    t.check(turn.reply, includes(/(8,000|8000|one[- ]month)/i));
    t.check(turn.reply, includes(/keys/i));
    t.check(turn.reply, includes(/lawyer/i));
  },
});
