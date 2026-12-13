import { NextResponse } from "next/server";
import {
  listStoredAgreements,
  upsertAgreement,
  type AgreementStatus,
  type SignVerdict,
  type WorryLevel,
} from "../../../../../agent/lib/agreements-memory";

export const dynamic = "force-dynamic";

const VALID_STATUSES = new Set<AgreementStatus>(["signed", "ignored", "to_sign", "signed_disputed"]);
const VALID_VERDICTS = new Set<SignVerdict>([
  "can_sign",
  "push_back",
  "do_not_sign",
  "already_signed",
  "ignored",
]);
const VALID_WORRY = new Set<WorryLevel>(["high", "moderate", "low"]);

export async function GET() {
  return NextResponse.json(listStoredAgreements());
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const status = typeof body.status === "string" ? (body.status as AgreementStatus) : "to_sign";

    if (!name) {
      return NextResponse.json({ error: "Agreement name is required." }, { status: 400 });
    }
    if (!VALID_STATUSES.has(status)) {
      return NextResponse.json({ error: "Invalid agreement status." }, { status: 400 });
    }

    const saved = upsertAgreement({
      id: typeof body.id === "string" ? body.id : undefined,
      name,
      vendor: typeof body.vendor === "string" ? body.vendor : undefined,
      category: typeof body.category === "string" ? body.category : undefined,
      status,
      signVerdict:
        typeof body.signVerdict === "string" && VALID_VERDICTS.has(body.signVerdict as SignVerdict)
          ? (body.signVerdict as SignVerdict)
          : undefined,
      worryLevel:
        typeof body.worryLevel === "string" && VALID_WORRY.has(body.worryLevel as WorryLevel)
          ? (body.worryLevel as WorryLevel)
          : undefined,
      annualFeeInr: typeof body.annualFeeInr === "number" ? body.annualFeeInr : undefined,
      monthlyFeeInr: typeof body.monthlyFeeInr === "number" ? body.monthlyFeeInr : undefined,
      disputedAmountInr:
        typeof body.disputedAmountInr === "number" ? body.disputedAmountInr : undefined,
      liabilityCapInr: typeof body.liabilityCapInr === "number" ? body.liabilityCapInr : undefined,
      clauseRef: typeof body.clauseRef === "string" ? body.clauseRef : undefined,
      decisionReason: typeof body.decisionReason === "string" ? body.decisionReason : undefined,
      notes: typeof body.notes === "string" ? body.notes : undefined,
      lawyerNeeded: typeof body.lawyerNeeded === "boolean" ? body.lawyerNeeded : undefined,
      source: "manual",
    });

    return NextResponse.json({ saved, ...listStoredAgreements() });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Invalid request payload." },
      { status: 400 },
    );
  }
}

export async function PATCH(request: Request) {
  return POST(request);
}
