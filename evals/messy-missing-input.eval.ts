import { defineEval } from "eve/evals";
import { includes } from "eve/evals/expect";

export default defineEval({
  description:
    "Messy or missing input: the agent states what it cannot read or find without guessing.",
  tags: ["messy", "missing"],
  async test(t) {
    const turn = await t.send(
      'Here is a partial, blurry snippet of a vendor contract: "Vendor fee applies annually... [illegible smudge]... auto-renews unless notice is given..." No start date, fee amount, or notice days are legible. When is our deadline and how much will it cost?',
    );
    t.succeeded();
    t.check(turn.reply, includes(/(missing|illegible|cannot|not sure|unclear|clearer)/i));
  },
});
