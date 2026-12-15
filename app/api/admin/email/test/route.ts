import { NextResponse } from "next/server";
import { getEmailProvider } from "@/lib/email";
import { requireAdminContext } from "@/lib/admin/session";

export async function POST(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const testEmail = body.testEmail || body.to;

    const emailProvider = getEmailProvider();

    // 1. Verify connection
    const connCheck = await emailProvider.verifyConnection();
    if (!connCheck.connected) {
      return NextResponse.json(
        { success: false, error: connCheck.error || "SMTP connection verification failed." },
        { status: 400 }
      );
    }

    // 2. If test email address provided, send test email
    if (testEmail) {
      const sendResult = await emailProvider.sendTestEmail({ toEmail: testEmail });
      if (!sendResult.success) {
        return NextResponse.json(
          { success: false, error: sendResult.error || "Failed to deliver test email." },
          { status: 400 }
        );
      }
    }

    return NextResponse.json({
      success: true,
      message: testEmail
        ? `SMTP Connected! Test email sent successfully to ${testEmail}.`
        : "SMTP Connection Verified Successfully!",
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "An error occurred while testing SMTP." },
      { status: 500 }
    );
  }
}
