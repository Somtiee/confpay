import { getAllReceivedPayments, getPaymentSender } from "@/features/payments/queries";
import { isRecorded } from "@/features/payments/received";
import { getSession } from "@/server/auth/session";
import { readPayRecord } from "@/server/pay-record";
import { pdfResponse, refused } from "@/server/pdf/document";
import { receiptPdf } from "@/server/pdf/receipt";

/** Proof of one payment as a PDF. The amount is on it only with `?amount`, and only for its payee. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ paymentId: string }> },
) {
  const session = await getSession();
  if (!session) return refused(401, "Sign in to open this receipt.");
  const { paymentId } = await params;
  // Looked up among the caller's own, so another person's is simply not there.
  const payment = (await getAllReceivedPayments()).find(({ id }) => id === paymentId);
  if (!payment || !isRecorded(payment)) {
    return refused(404, "This receipt does not exist, or is not yours to open.");
  }
  const { searchParams } = new URL(request.url);
  const [sender, record] = await Promise.all([
    getPaymentSender(payment.id),
    searchParams.has("amount") ? readPayRecord({ payment: payment.id }) : null,
  ]);
  const organisation =
    session.memberships.find(({ organisationId }) => organisationId === payment.organisationId)
      ?.organisationName ?? "A former employer";
  return pdfResponse(
    await receiptPdf({ payment, organisation, sender, record }),
    `Receipt ${payment.at.slice(0, 10)}.pdf`,
    searchParams.has("view"),
  );
}
