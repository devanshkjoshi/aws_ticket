import { RegistrationsWorkspace } from "@/components/admin/RegistrationsWorkspace";

export default function RejectedRegistrationsPage() {
  return (
    <RegistrationsWorkspace
      title="Rejected Registrations"
      subtitle="Registrations whose payment verification was declined. You can inspect reasons or reopen a record if needed."
      bucket="rejected"
    />
  );
}
