import { RegistrationsWorkspace } from "@/components/admin/RegistrationsWorkspace";

export default function VerifiedRegistrationsPage() {
  return (
    <RegistrationsWorkspace
      title="Verified Registrations"
      subtitle="Confirmed registrations with verified payments and generated digital tickets."
      bucket="verified"
      allowBulkSendTickets={true}
    />
  );
}
