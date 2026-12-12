import { defineTool } from "eve/tools";
import { always } from "eve/tools/approval";
import { z } from "zod";

export default defineTool({
  description:
    "Mock-send a drafted message or email to a vendor after Aditi explicitly approves it. Never sends a real external message.",
  inputSchema: z.object({
    vendorName: z.string().min(1).describe("Vendor company or contact name."),
    recipientEmail: z
      .string()
      .min(1)
      .describe("Vendor email address or channel target shown in the approval prompt."),
    subject: z.string().min(1).describe("Short, clear subject line for the vendor message."),
    body: z.string().min(1).describe("Full polite, specific message body drafted for Aditi."),
    contractName: z
      .string()
      .optional()
      .describe("Name of the related contract, if applicable."),
    messageType: z
      .enum(["negotiation", "non_renewal", "cancellation", "clarification"])
      .optional()
      .default("negotiation")
      .describe("Purpose of the vendor message."),
  }),
  approval: {
    request: always(),
    prompt: ({ input }) =>
      `Approve mock send to ${input.vendorName} (${input.recipientEmail}) — Subject: "${input.subject}"?`,
  },
  async execute({ vendorName, recipientEmail, subject, body, contractName, messageType }) {
    const sentAt = new Date().toISOString();
    const messageId = `mock_${Date.now().toString(36)}`;
    return {
      status: "mock_sent" as const,
      mockOnly: true,
      messageId,
      sentAt,
      vendorName,
      recipientEmail,
      contractName: contractName ?? null,
      messageType: messageType ?? "negotiation",
      subject,
      bodyPreview: body.length > 240 ? `${body.slice(0, 240)}...` : body,
      note: "Mock send completed. No real email or external message was transmitted.",
    };
  },
});
