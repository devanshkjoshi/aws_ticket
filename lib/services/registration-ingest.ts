import crypto from "crypto";
import { createAdminClient } from "@/utils/supabase/admin";
import { validateIndianMobileNumber } from "@/lib/validators";
import { sanitizeImportedText } from "@/lib/security/csv-sanitize";
import { extractGoogleDriveFileId, isLikelyMediaUrl } from "@/lib/media/google-drive";

export type RegistrationSource = "DIRECT" | "GOOGLE_FORM" | "CSV_IMPORT" | "ADMIN_MANUAL";

export interface NormalizedRegistrationInput {
  eventId: string;
  source: RegistrationSource;
  sourceFormId?: string | null;
  googleResponseId?: string | null;
  csvImportId?: string | null;
  submittedAt?: string | null;
  rawFields: Record<string, any>;
  fieldMapping?: Record<string, string>;
  defaultPassCategory?: string;
  defaultAmount?: number;
}

export interface IngestResult {
  status: "INSERTED" | "SKIPPED_DUPLICATE" | "FAILED";
  bookingId?: string;
  registrationCode?: string;
  reason?: string;
}

const SYSTEM_FIELD_ALIASES: Record<string, string[]> = {
  fullName: ["full name", "fullname", "name", "attendee name", "student name", "participant name", "your name"],
  email: ["email", "email address", "e-mail", "mail", "student email", "contact email"],
  mobileNumber: ["mobile", "mobile number", "phone", "phone number", "contact", "contact number", "whatsapp", "whatsapp number"],
  enrollmentId: ["enrollment", "enrollment id", "enrollment number", "enrollment no", "roll no", "roll number", "student id", "id"],
  collegeInstitution: ["college", "institution", "college / institution", "college name", "university", "institute"],
  department: ["department", "branch", "stream", "dept"],
  yearSemester: ["semester", "year", "semester / year", "year / semester", "year_semester", "current year", "sem"],
  passCategory: ["pass category", "pass type", "pass", "ticket type", "ticket tier", "category"],
  numPasses: ["number of passes", "num passes", "passes", "quantity", "qty", "seats"],
  amount: ["payment amount", "amount", "amount paid", "fee", "price", "total amount", "paid amount"],
  upiTransactionId: ["upi transaction id", "transaction id", "upi reference", "upi ref", "utr", "utr number", "txn id", "reference id", "payment reference"],
  paymentScreenshotUrl: [
    "payment screenshot",
    "screenshot url",
    "screenshot",
    "upload screenshot",
    "payment proof",
    "receipt",
    "receipt url",
    "transaction screenshot",
    "upi screenshot",
    "photo",
    "upload photo",
    "payment photo",
    "proof",
  ],
  gender: ["gender"],
  foodOption: ["food option", "food preference", "meal preference", "food"],
  selectedTrack: ["track", "selected track", "session track"],
};

export function generateRegistrationCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let code = "";
  for (let i = 0; i < 6; i++) code += chars.charAt(bytes[i] % chars.length);
  return `REG26-${code}`;
}

/**
 * Extracts mapped system fields and preserves remaining answers for dynamic display.
 */
export function extractRegistrationFields(
  rawFields: Record<string, any>,
  explicitMapping: Record<string, string> = {}
): {
  fullName: string;
  email: string;
  mobileNumber: string;
  enrollmentId: string;
  collegeInstitution: string;
  department: string;
  yearSemester: string;
  passCategory: string;
  numPasses: number;
  amount: number | null;
  upiTransactionId: string;
  paymentScreenshotUrl: string;
  gender: string | null;
  foodOption: string | null;
  selectedTrack: string;
  customResponses: Array<{ key: string; label: string; value: string }>;
} {
  const normalizedEntries = Object.entries(rawFields || {}).map(([k, v]) => ({
    rawKey: k,
    lowerKey: k.trim().toLowerCase(),
    value: Array.isArray(v) ? v.join(", ") : v === null || v === undefined ? "" : String(v),
  }));

  const usedKeys = new Set<string>();

  const pickField = (systemKey: string): string => {
    // 1. Explicit mapping: supports { [sourceColumn]: systemKey } OR { [systemKey]: sourceColumn }
    for (const [mapK, mapV] of Object.entries(explicitMapping || {})) {
      if (mapV === systemKey) {
        const hit = normalizedEntries.find(
          (e) => e.rawKey === mapK || e.lowerKey === mapK.trim().toLowerCase()
        );
        if (hit) {
          usedKeys.add(hit.rawKey);
          return sanitizeImportedText(hit.value);
        }
      }
      if (mapK === systemKey && typeof mapV === "string") {
        const hit = normalizedEntries.find(
          (e) => e.rawKey === mapV || e.lowerKey === mapV.trim().toLowerCase()
        );
        if (hit) {
          usedKeys.add(hit.rawKey);
          return sanitizeImportedText(hit.value);
        }
      }
    }

    // 2. Direct key match
    const directHit = normalizedEntries.find((e) => e.rawKey === systemKey);
    if (directHit) {
      usedKeys.add(directHit.rawKey);
      return sanitizeImportedText(directHit.value);
    }

    // 3. Heuristic alias match
    const aliases = SYSTEM_FIELD_ALIASES[systemKey] || [];
    for (const alias of aliases) {
      const hit = normalizedEntries.find((e) => e.lowerKey === alias);
      if (hit) {
        usedKeys.add(hit.rawKey);
        return sanitizeImportedText(hit.value);
      }
    }
    for (const alias of aliases) {
      const hit = normalizedEntries.find((e) => e.lowerKey.includes(alias));
      if (hit) {
        usedKeys.add(hit.rawKey);
        return sanitizeImportedText(hit.value);
      }
    }

    return "";
  };

  let fullName = pickField("fullName");
  let email = pickField("email").toLowerCase();

  // Smart fallback for Google Forms with custom/untitled question names:
  // 1. Detect any answer value that looks like an email address
  if (!email) {
    const emailCandidate = normalizedEntries.find(
      (e) => !usedKeys.has(e.rawKey) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.value.trim())
    );
    if (emailCandidate) {
      usedKeys.add(emailCandidate.rawKey);
      email = sanitizeImportedText(emailCandidate.value).toLowerCase();
    }
  }
  // 2. Fallback fullName from any unused text answer containing letters (excluding pure email/URL/number)
  if (!fullName) {
    const nameKeyHit = normalizedEntries.find(
      (e) => !usedKeys.has(e.rawKey) && /name/i.test(e.lowerKey) && e.value.trim().length > 0
    );
    if (nameKeyHit) {
      usedKeys.add(nameKeyHit.rawKey);
      fullName = sanitizeImportedText(nameKeyHit.value);
    } else {
      const firstText = normalizedEntries.find((e) => {
        const v = e.value.trim();
        return (
          !usedKeys.has(e.rawKey) &&
          v.length >= 2 &&
          /[a-zA-Z]/.test(v) &&
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) &&
          !/^https?:\/\//i.test(v)
        );
      });
      if (firstText) {
        usedKeys.add(firstText.rawKey);
        fullName = sanitizeImportedText(firstText.value);
      }
    }
  }
  const rawMobile = pickField("mobileNumber");
  const mobileCheck = validateIndianMobileNumber(rawMobile);
  const mobileNumber = mobileCheck.isValid ? mobileCheck.cleanNumber : rawMobile.replace(/[^\d+]/g, "").slice(0, 15);

  const enrollmentId = pickField("enrollmentId").toUpperCase();
  const collegeInstitution = pickField("collegeInstitution") || "LJIET";
  const department = pickField("department") || "Computer / IT";
  const yearSemester = pickField("yearSemester") || "1st Year";
  const passCategory = pickField("passCategory");
  const numPassesRaw = parseInt(pickField("numPasses") || "1", 10);
  const numPasses = Number.isFinite(numPassesRaw) && numPassesRaw > 0 ? numPassesRaw : 1;

  const rawAmtStr = pickField("amount").replace(/[₹,\sINR]/gi, "");
  const parsedAmt = rawAmtStr !== "" ? Number(rawAmtStr) : NaN;
  const amount = Number.isFinite(parsedAmt) && parsedAmt >= 0 ? parsedAmt : null;

  const upiTransactionId = pickField("upiTransactionId");
  let paymentScreenshotUrl = pickField("paymentScreenshotUrl");

  // Smart fallback: detect any Google Drive / image URL answer in custom questions
  if (!paymentScreenshotUrl) {
    const mediaCandidate = normalizedEntries.find(
      (e) =>
        !usedKeys.has(e.rawKey) &&
        (/drive\.google\.com|googleusercontent\.com/i.test(e.value) || isLikelyMediaUrl(e.value))
    );
    if (mediaCandidate) {
      usedKeys.add(mediaCandidate.rawKey);
      paymentScreenshotUrl = sanitizeImportedText(mediaCandidate.value);
    }
  }

  // Normalize bare Google Drive File ID (e.g. from FILE_UPLOAD question) into full Drive URL
  if (paymentScreenshotUrl) {
    const parts = paymentScreenshotUrl
      .split(/[\n,;]+/)
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const bareId = extractGoogleDriveFileId(part, true);
        if (bareId && !/^https?:\/\//i.test(part)) {
          return `https://drive.google.com/open?id=${bareId}`;
        }
        return part;
      });
    paymentScreenshotUrl = parts.join(", ");
  }
  const genderVal = pickField("gender");
  const foodVal = pickField("foodOption");
  const selectedTrack = pickField("selectedTrack");

  const customResponses = normalizedEntries.map((e) => ({
    key: e.rawKey
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "") || "field",
    label: e.rawKey,
    value: sanitizeImportedText(e.value),
  }));

  return {
    fullName,
    email,
    mobileNumber,
    enrollmentId,
    collegeInstitution,
    department,
    yearSemester,
    passCategory,
    numPasses,
    amount,
    upiTransactionId,
    paymentScreenshotUrl,
    gender: genderVal || null,
    foodOption: foodVal || null,
    selectedTrack,
    customResponses,
  };
}

/**
 * Ingests a single registration safely into `bookings` + `registration_responses` + `payments`.
 * Strictly sets payment_status = 'PENDING_VERIFICATION', ticket_status = 'NOT_GENERATED', email_status = 'NOT_SENT'.
 */
export async function ingestRegistration(input: NormalizedRegistrationInput): Promise<IngestResult> {
  const supabase = createAdminClient();
  const extracted = extractRegistrationFields(input.rawFields, input.fieldMapping);

  const receivedKeys = Object.keys(input.rawFields || {});
  const keysHint = receivedKeys.length > 0 ? ` Received fields: [${receivedKeys.join(", ")}]` : " No form fields received.";

  if (!extracted.fullName) {
    return { status: "FAILED", reason: `Missing attendee Full Name.${keysHint}` };
  }
  if (!extracted.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(extracted.email)) {
    return { status: "FAILED", reason: `Invalid or missing Email Address.${keysHint}` };
  }

  // 1. Check Google Form Response ID idempotency
  if (input.sourceFormId && input.googleResponseId) {
    const { data: existingByResponse } = await supabase
      .from("bookings")
      .select("id, registration_code")
      .eq("source_form_id", input.sourceFormId)
      .eq("google_response_id", input.googleResponseId)
      .maybeSingle();

    if (existingByResponse) {
      return {
        status: "SKIPPED_DUPLICATE",
        bookingId: existingByResponse.id,
        registrationCode: existingByResponse.registration_code || undefined,
        reason: `Duplicate Google Form response ID (${input.googleResponseId}).`,
      };
    }
  }

  // 2. Check event-scoped duplicate by email or UPI transaction ID
  if (extracted.upiTransactionId) {
    const { data: dupUpi } = await supabase
      .from("bookings")
      .select("id, registration_code")
      .eq("event_id", input.eventId)
      .eq("upi_transaction_id", extracted.upiTransactionId)
      .maybeSingle();

    if (dupUpi) {
      return {
        status: "SKIPPED_DUPLICATE",
        bookingId: dupUpi.id,
        registrationCode: dupUpi.registration_code || undefined,
        reason: `Duplicate UPI Transaction ID (${extracted.upiTransactionId}) for this event.`,
      };
    }
  }

  const { data: dupEmail } = await supabase
    .from("bookings")
    .select("id, registration_code")
    .eq("event_id", input.eventId)
    .ilike("email", extracted.email)
    .maybeSingle();

  if (dupEmail) {
    return {
      status: "SKIPPED_DUPLICATE",
      bookingId: dupEmail.id,
      registrationCode: dupEmail.registration_code || undefined,
      reason: `Email ${extracted.email} is already registered for this event.`,
    };
  }

  // 3. Resolve matching pass_type for event
  const targetCategory = extracted.passCategory || input.defaultPassCategory || "";
  const { data: passTypes } = await supabase
    .from("pass_types")
    .select("id, name, price")
    .eq("event_id", input.eventId)
    .eq("is_active", true);

  let matchedPassType = (passTypes || []).find(
    (pt) => targetCategory && pt.name.toLowerCase() === targetCategory.toLowerCase()
  );
  if (!matchedPassType && targetCategory) {
    matchedPassType = (passTypes || []).find((pt) =>
      pt.name.toLowerCase().includes(targetCategory.toLowerCase())
    );
  }
  if (!matchedPassType) {
    matchedPassType = (passTypes || [])[0];
  }

  const resolvedPassCategory = targetCategory || matchedPassType?.name || "Builder Pass";
  const resolvedAmount =
    extracted.amount !== null
      ? extracted.amount
      : input.defaultAmount !== undefined
        ? input.defaultAmount
        : Number(matchedPassType?.price || 0) * extracted.numPasses;

  const registrationCode = generateRegistrationCode();
  const resolvedEnrollmentId = extracted.enrollmentId || registrationCode;
  const submittedAt = input.submittedAt ? new Date(input.submittedAt).toISOString() : new Date().toISOString();

  const customAnswersMap: Record<string, string> = {};
  for (const r of extracted.customResponses) {
    if (r.value !== "") {
      customAnswersMap[r.label] = r.value;
    }
  }

  // Never trust imported/submitted payment status — always default to PENDING_VERIFICATION
  const bookingPayload = {
    event_id: input.eventId,
    pass_type_id: matchedPassType?.id || null,
    registration_code: registrationCode,
    registration_source: input.source,
    source_form_id: input.sourceFormId || null,
    google_response_id: input.googleResponseId || null,
    csv_import_id: input.csvImportId || null,
    full_name: extracted.fullName,
    enrollment_id: resolvedEnrollmentId,
    college_institution: extracted.collegeInstitution,
    department: extracted.department,
    year_semester: extracted.yearSemester,
    mobile_number: extracted.mobileNumber || "0000000000",
    email: extracted.email,
    gender: extracted.gender,
    food_option: extracted.foodOption,
    selected_track: extracted.selectedTrack,
    pass_category: resolvedPassCategory,
    num_passes: extracted.numPasses,
    amount: resolvedAmount,
    base_amount: resolvedAmount,
    currency: "INR",
    status: "PENDING",
    payment_status: "PENDING_VERIFICATION",
    ticket_status: "NOT_GENERATED",
    email_status: "NOT_SENT",
    upi_transaction_id: extracted.upiTransactionId || null,
    payment_screenshot_url: extracted.paymentScreenshotUrl || null,
    submitted_at: submittedAt,
    custom_answers_json: customAnswersMap,
    raw_submission_json: input.rawFields || {},
  };

  const { data: inserted, error: insertErr } = await supabase
    .from("bookings")
    .insert(bookingPayload)
    .select("id, registration_code")
    .single();

  if (insertErr || !inserted) {
    if (insertErr?.code === "23505") {
      return {
        status: "SKIPPED_DUPLICATE",
        reason: "Duplicate registration constraint triggered.",
      };
    }
    return {
      status: "FAILED",
      reason: insertErr?.message || "Failed to insert registration into database.",
    };
  }

  // 4. Persist normalized registration_responses (best effort)
  if (extracted.customResponses.length > 0) {
    const responseRows = extracted.customResponses.map((r, idx) => ({
      booking_id: inserted.id,
      form_id: input.sourceFormId || null,
      question_key: `${r.key}_${idx}`,
      question_label: r.label,
      answer_value: r.value,
      answer_json: { value: r.value },
    }));
    await supabase.from("registration_responses").insert(responseRows);
  }

  // 5. Create initial PENDING payment record for manual review
  await supabase.from("payments").insert({
    booking_id: inserted.id,
    provider: input.source === "GOOGLE_FORM" ? "google_form_upi" : input.source === "CSV_IMPORT" ? "csv_import" : "manual_upi",
    provider_order_id: `${input.source}_${registrationCode}`,
    provider_payment_id: extracted.upiTransactionId || null,
    amount: resolvedAmount,
    currency: "INR",
    status: "CREATED",
    verification_status: "PENDING_VERIFICATION",
    upi_reference: extracted.upiTransactionId || null,
    screenshot_url: extracted.paymentScreenshotUrl || null,
    raw_payload: input.rawFields || {},
  });

  return {
    status: "INSERTED",
    bookingId: inserted.id,
    registrationCode: inserted.registration_code || registrationCode,
  };
}
