import { RegistrationsWorkspace } from "@/components/admin/RegistrationsWorkspace";

export default function PendingVerificationPage() {
  return (
    <RegistrationsWorkspace
      title="Pending Payment Verification"
      subtitle="Manually verify UPI references & payment screenshots, then automatically issue QR tickets and dispatch confirmation emails."
      bucket="pending_verification"
      allowBulkVerify={true}
    />
  );
}
