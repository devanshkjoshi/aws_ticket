import { RegistrationsWorkspace } from "@/components/admin/RegistrationsWorkspace";

export default function AllRegistrationsPage() {
  return (
    <RegistrationsWorkspace
      title="All Registrations"
      subtitle="Unified searchable ledger of Google Form submissions, CSV imports, and direct registrations across all events."
      bucket="all"
      allowBulkVerify={true}
      allowBulkSendTickets={true}
    />
  );
}
