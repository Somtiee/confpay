import { z } from "zod";
import { getSession } from "@/server/auth/session";
import { readPayslip } from "@/server/pay-record";
import { pdfResponse, refused } from "@/server/pdf/document";
import { payslipPdf } from "@/server/pdf/payslip";

/** One payslip as a PDF, made on the spot for the person it is about. `?view` shows it in the tab. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ payslipId: string }> },
) {
  if (!(await getSession())) return refused(401, "Sign in to open this payslip.");
  const { payslipId } = await params;
  const slip = z.uuid().safeParse(payslipId).success ? await readPayslip(payslipId) : null;
  if (!slip) return refused(404, "This payslip does not exist, or is not yours to open.");
  return pdfResponse(
    await payslipPdf(slip.details, slip.record),
    `Payslip ${slip.details.payDate}.pdf`,
    new URL(request.url).searchParams.has("view"),
  );
}
