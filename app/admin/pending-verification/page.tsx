import { RegistrationsWorkspace } from "@/components/admin/RegistrationsWorkspace";

export default function PendingVerificationPage() {
  return (
    <RegistrationsWorkspace
      title="Confirm & Send Tickets (Admin Only)"
      subtitle="Confirm imported or pending attendees individually or in bulk to automatically generate unique QR tickets and send your themed confirmation emails."
      bucket="pending_verification"
      allowBulkVerify={true}
    />
  );
}
