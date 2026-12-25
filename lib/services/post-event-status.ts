import { extractVolunteerRole, isVolunteerRecord } from "./volunteer-import";

export interface PostEventAttendeeCandidate {
  bookingId: string;
  fullName: string;
  email: string;
  passCode: string;
  passCategory: string;
  registrationId: string;
  department: string;
  collegeInstitution: string;
  entryStatus: "ENTERED" | "NOT_ENTERED";
  enteredAt: string | null;
  isVolunteer: boolean;
  volunteerRole: string;
  certificateEmailStatus: "SENT" | "FAILED" | "PENDING";
  certificateEmailSentAt: string | null;
  certificateEmailError: string | null;
}

export interface PostEventAttendeeSummary {
  attendeesList: PostEventAttendeeCandidate[];
  checkedInAttendees: PostEventAttendeeCandidate[];
  checkedInCount: number;
  verifiedCount: number;
  volunteerCount: number;
  sentCount: number;
  pendingCount: number;
  failedCount: number;
}

/**
 * Loads confirmed non-revoked attendees for an event along with each attendee's
 * persisted post-event/certificate email status (SENT / FAILED / PENDING) derived
 * from non-ticket-job entries in `email_logs`.
 */
export async function getPostEventAttendeeCandidates(
  supabase: any,
  eventId: string
): Promise<PostEventAttendeeSummary> {
  if (!eventId || eventId === "DEFAULT" || eventId === "ALL") {
    return {
      attendeesList: [],
      checkedInAttendees: [],
      checkedInCount: 0,
      verifiedCount: 0,
      volunteerCount: 0,
      sentCount: 0,
      pendingCount: 0,
      failedCount: 0,
    };
  }

  const [{ data: bookings }, emailLogsRes] = await Promise.all([
    supabase
      .from("bookings")
      .select(
        "id, full_name, email, enrollment_id, registration_code, department, college_institution, pass_category, custom_answers_json, passes(id, pass_code, pass_type_name, status, entry_status, entered_at)"
      )
      .eq("event_id", eventId)
      .eq("status", "CONFIRMED")
      .order("created_at", { ascending: false }),
    Promise.resolve(
      supabase
        .from("email_logs")
        .select("booking_id, email_job_id, status, error_message, created_at")
        .eq("event_id", eventId)
        .order("created_at", { ascending: false })
        .limit(2000)
    ).catch(() => ({ data: [] })),
  ]);

  const latestMailByBooking = new Map<
    string,
    { status: "SENT" | "FAILED"; sentAt: string | null; error: string | null }
  >();

  for (const log of (emailLogsRes as any)?.data || []) {
    if (!log?.booking_id || log?.email_job_id || log?.status === "TEST") continue;
    const bId = String(log.booking_id);
    if (latestMailByBooking.has(bId)) continue;
    const normalized =
      log.status === "SENT" || log.status === "DELIVERED" ? "SENT" : "FAILED";
    latestMailByBooking.set(bId, {
      status: normalized,
      sentAt: normalized === "SENT" ? log.created_at || null : null,
      error: normalized === "FAILED" ? log.error_message || "Delivery failed" : null,
    });
  }

  const seenVerified = new Map<string, PostEventAttendeeCandidate>();

  for (const row of bookings || []) {
    const email = String(row.email || "").trim().toLowerCase();
    if (!email) continue;
    const pass = Array.isArray(row.passes) ? row.passes[0] : row.passes;
    if (!pass || pass.status === "REVOKED" || pass.status === "CANCELLED") continue;
    const isEntered = pass.entry_status === "ENTERED";
    const isVol = isVolunteerRecord(row, pass);
    const volRole = isVol ? extractVolunteerRole(row) : "";
    const mailLog = latestMailByBooking.get(String(row.id));

    const candidate: PostEventAttendeeCandidate = {
      bookingId: String(row.id),
      fullName: row.full_name || "Attendee",
      email,
      passCode: pass.pass_code,
      passCategory: isVol
        ? volRole
          ? `Volunteer (${volRole})`
          : "Volunteer"
        : pass.pass_type_name || row.pass_category || "Builder Pass",
      registrationId: row.registration_code || row.enrollment_id || pass.pass_code,
      department: row.department || "",
      collegeInstitution: row.college_institution || "LJIET",
      entryStatus: isEntered ? "ENTERED" : "NOT_ENTERED",
      enteredAt: pass.entered_at || null,
      isVolunteer: isVol,
      volunteerRole: volRole,
      certificateEmailStatus: mailLog ? mailLog.status : "PENDING",
      certificateEmailSentAt: mailLog ? mailLog.sentAt : null,
      certificateEmailError: mailLog ? mailLog.error : null,
    };

    const existing = seenVerified.get(email);
    if (!existing || (isEntered && existing.entryStatus !== "ENTERED")) {
      seenVerified.set(email, candidate);
    }
  }

  const attendeesList = Array.from(seenVerified.values()).sort((a, b) => {
    if (a.entryStatus !== b.entryStatus) return a.entryStatus === "ENTERED" ? -1 : 1;
    return String(a.fullName || "").localeCompare(String(b.fullName || ""));
  });

  const nonVolunteerAttendees = attendeesList.filter((a) => !a.isVolunteer);
  const checkedInAttendees = nonVolunteerAttendees.filter((a) => a.entryStatus === "ENTERED");
  const volunteerCount = attendeesList.filter((a) => a.isVolunteer).length;
  const sentCount = attendeesList.filter((a) => a.certificateEmailStatus === "SENT").length;
  const failedCount = attendeesList.filter((a) => a.certificateEmailStatus === "FAILED").length;
  const pendingCount = attendeesList.length - sentCount;

  return {
    attendeesList,
    checkedInAttendees,
    checkedInCount: checkedInAttendees.length,
    verifiedCount: nonVolunteerAttendees.length,
    volunteerCount,
    sentCount,
    pendingCount,
    failedCount,
  };
}
