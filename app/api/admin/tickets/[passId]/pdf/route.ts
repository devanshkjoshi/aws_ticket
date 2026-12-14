import { NextResponse } from "next/server";
import { requireAdminContext } from "@/lib/admin/session";
import { regeneratePdfForPass } from "@/lib/services/ticket-service";
import { recordAuditLog } from "@/lib/admin/audit";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ passId: string }> }
) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  try {
    const { passId } = await params;
    const { searchParams } = new URL(request.url);
    const isRegenerate = searchParams.get("regenerate") === "true";
    const origin = request.headers.get("origin");
    const host = request.headers.get("host");
    const proto = request.headers.get("x-forwarded-proto") || (host?.includes("localhost") ? "http" : "https");
    const verifyBaseUrl =
      origin && !origin.includes("undefined")
        ? origin
        : host
          ? `${proto}://${host}`
          : process.env.NEXT_PUBLIC_APP_URL;

    const { pdfBuffer, pass, booking } = await regeneratePdfForPass(passId, verifyBaseUrl);

    if (isRegenerate) {
      await recordAuditLog({
        adminId: auth.ctx.adminId,
        adminUsername: auth.ctx.username,
        adminRole: auth.ctx.role,
        action: "TICKET_PDF_REGENERATED",
        entityType: "ticket",
        entityId: pass.id,
        eventId: pass.event_id || booking?.event_id,
        details: { pass_code: pass.pass_code },
        ipAddress: auth.ctx.ipAddress,
      });
    }

    return new NextResponse(pdfBuffer as any, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="AWS-SBG-LJIET-${pass.pass_code}.pdf"`,
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to generate ticket PDF." }, { status: 404 });
  }
}
