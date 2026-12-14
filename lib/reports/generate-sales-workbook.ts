import ExcelJS from "exceljs";
import { createAdminClient } from "@/utils/supabase/admin";

function formatIST(dateStr: string | null | undefined): string {
  if (!dateStr) return "-";
  try {
    const d = new Date(dateStr);
    return d.toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  } catch {
    return dateStr;
  }
}

export interface SalesReportData {
  eventTitle?: string;
  summary: {
    totalSoldPasses: number;
    totalRevenue: number;
    razorpay: { count: number; amount: number; pctRevenue: number; pctPasses: number };
    cash: { count: number; amount: number; pctRevenue: number; pctPasses: number };
    upi: { count: number; amount: number; pctRevenue: number; pctPasses: number };
    free: { count: number; amount: number; pctRevenue: number; pctPasses: number };
    gateStats: {
      enteredCount: number;
      notEnteredCount: number;
      enteredPct: number;
      notEnteredPct: number;
    };
  };
  passes: Array<{
    sNo: number;
    bookingId: string;
    eventId?: string | null;
    eventTitle: string;
    passId?: string;
    passCode: string;
    name: string;
    enrollment: string;
    department: string;
    yearSemester: string;
    mobile: string;
    email: string;
    gender: string;
    foodOption: string;
    selectedTrack: string;
    passType: string;
    passStatus: string;
    entryStatus: string;
    enteredAt: string;
    paymentMode: string;
    amount: number;
    paymentReference: string;
    bookingDate: string;
    rawDate: string;
  }>;
}

export async function fetchSalesReportData(eventId?: string): Promise<SalesReportData> {
  const supabase = createAdminClient();

  let eventTitleLabel = "All AWS Events";
  if (eventId && eventId !== "ALL") {
    const { data: evRow } = await supabase
      .from("events")
      .select("title")
      .eq("id", eventId)
      .maybeSingle();
    if (evRow?.title) eventTitleLabel = evRow.title;
  }

  let query = supabase
    .from("bookings")
    .select("*, events(title), passes(*), payments(*)")
    .eq("status", "CONFIRMED")
    .order("created_at", { ascending: true });

  if (eventId && eventId !== "ALL") {
    query = query.eq("event_id", eventId);
  }

  const { data: bookings, error } = await query;

  if (error) {
    throw new Error(`Failed to fetch bookings from Supabase: ${error.message}`);
  }

  let totalSoldPasses = 0;
  let totalRevenue = 0;

  let razorpayCount = 0;
  let razorpayAmount = 0;

  let cashCount = 0;
  let cashAmount = 0;

  let upiCount = 0;
  let upiAmount = 0;

  let freeCount = 0;
  let freeAmount = 0;

  let enteredCount = 0;
  let notEnteredCount = 0;

  const processedPasses: SalesReportData["passes"] = [];

  (bookings || []).forEach((b: any, idx: number) => {
    const pass = Array.isArray(b.passes) ? b.passes[0] : b.passes;
    const paymentsArr = Array.isArray(b.payments) ? b.payments : b.payments ? [b.payments] : [];
    const sortedPayments = [...paymentsArr].sort(
      (a: any, c: any) =>
        new Date(c.updated_at || c.created_at || 0).getTime() -
        new Date(a.updated_at || a.created_at || 0).getTime()
    );
    const payment = sortedPayments.find((p: any) => p.status === "SUCCESS") || sortedPayments[0] || null;

    let mode = Number(b.amount) === 0 ? "Free / Complimentary" : "Cash";
    let paymentRef = "-";

    if (payment) {
      paymentRef =
        payment.provider_payment_id ||
        payment.raw_payload?.payload?.payment?.entity?.id ||
        payment.raw_payload?.id ||
        payment.provider_order_id ||
        "-";

      const rawMethod = String(payment.raw_payload?.payment_method || "").toLowerCase();
      const prov = String(payment.provider || "").toLowerCase();

      if (rawMethod === "free" || rawMethod === "other" || prov === "free_rsvp" || prov === "coupon_100" || Number(b.amount) === 0) {
        mode = "Free / Complimentary";
      } else if (rawMethod === "cash" || prov === "cash" || /admin_cash/i.test(payment.provider_payment_id || "")) {
        mode = "Cash";
      } else if (rawMethod === "upi" || prov === "upi" || /admin_upi/i.test(payment.provider_payment_id || "")) {
        mode = "UPI";
      } else if (rawMethod === "razorpay" || prov === "razorpay") {
        mode = "Razorpay";
      } else if (prov === "manual_admin" || prov === "manual") {
        mode = payment.raw_payload?.payment_method || "Cash";
      } else {
        mode = payment.raw_payload?.payment_method || "Cash";
      }
    } else {
      mode = Number(b.amount) === 0 ? "Free / Complimentary" : "Cash";
      paymentRef = "Admin Direct Entry";
    }

    const amt = Number(b.amount) || 0;

    totalSoldPasses++;
    totalRevenue += amt;

    if (mode === "Razorpay") {
      razorpayCount++;
      razorpayAmount += amt;
    } else if (mode === "Cash") {
      cashCount++;
      cashAmount += amt;
    } else if (mode === "UPI") {
      upiCount++;
      upiAmount += amt;
    } else if (mode === "Free / Complimentary") {
      freeCount++;
      freeAmount += amt;
    }

    const isEntered = pass?.entry_status === "ENTERED";
    if (isEntered) {
      enteredCount++;
    } else {
      notEnteredCount++;
    }

    const evObj = Array.isArray(b.events) ? b.events[0] : b.events;

    processedPasses.push({
      sNo: idx + 1,
      bookingId: b.id,
      eventId: b.event_id || null,
      eventTitle: pass?.event_title || evObj?.title || "AWS Event",
      passId: pass?.id,
      passCode: pass?.pass_code || "N/A",
      name: b.full_name || "-",
      enrollment: b.enrollment_id || "-",
      department: b.department || "-",
      yearSemester: b.year_semester || "1st Year",
      mobile: b.mobile_number || "-",
      email: b.email || "-",
      gender: b.gender || "-",
      foodOption: b.food_option || "Not Included",
      selectedTrack: b.selected_track || "-",
      passType: pass?.pass_type_name || "Entry Pass",
      passStatus: pass?.status || "ACTIVE",
      entryStatus: pass?.entry_status || "NOT_ENTERED",
      enteredAt: formatIST(pass?.entered_at),
      paymentMode: mode,
      amount: amt,
      paymentReference: paymentRef,
      bookingDate: formatIST(b.created_at),
      rawDate: b.created_at,
    });
  });

  return {
    eventTitle: eventTitleLabel,
    summary: {
      totalSoldPasses,
      totalRevenue,
      razorpay: {
        count: razorpayCount,
        amount: razorpayAmount,
        pctRevenue: totalRevenue > 0 ? (razorpayAmount / totalRevenue) * 100 : 0,
        pctPasses: totalSoldPasses > 0 ? (razorpayCount / totalSoldPasses) * 100 : 0,
      },
      cash: {
        count: cashCount,
        amount: cashAmount,
        pctRevenue: totalRevenue > 0 ? (cashAmount / totalRevenue) * 100 : 0,
        pctPasses: totalSoldPasses > 0 ? (cashCount / totalSoldPasses) * 100 : 0,
      },
      upi: {
        count: upiCount,
        amount: upiAmount,
        pctRevenue: totalRevenue > 0 ? (upiAmount / totalRevenue) * 100 : 0,
        pctPasses: totalSoldPasses > 0 ? (upiCount / totalSoldPasses) * 100 : 0,
      },
      free: {
        count: freeCount,
        amount: freeAmount,
        pctRevenue: 0,
        pctPasses: totalSoldPasses > 0 ? (freeCount / totalSoldPasses) * 100 : 0,
      },
      gateStats: {
        enteredCount,
        notEnteredCount,
        enteredPct: totalSoldPasses > 0 ? (enteredCount / totalSoldPasses) * 100 : 0,
        notEnteredPct: totalSoldPasses > 0 ? (notEnteredCount / totalSoldPasses) * 100 : 0,
      },
    },
    passes: processedPasses,
  };
}

export async function generateSalesExcelWorkbook(eventId?: string): Promise<ExcelJS.Workbook> {
  const data = await fetchSalesReportData(eventId);
  const { summary, passes, eventTitle } = data;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "AWS Student Builder Group — LJIET Chapter";
  workbook.lastModifiedBy = "AWS SBG Admin Portal";
  workbook.created = new Date();
  workbook.modified = new Date();

  // =========================================================================
  // SHEET 1: Summary of Passes & Payment Modes
  // =========================================================================
  const sheet1 = workbook.addWorksheet("Passes & Revenue Summary", {
    views: [{ showGridLines: true }],
  });

  sheet1.columns = [
    { width: 4 },
    { width: 38 },
    { width: 22 },
    { width: 24 },
    { width: 20 },
    { width: 20 },
    { width: 4 },
  ];

  // Header Title
  sheet1.mergeCells("B2:F2");
  const title1 = sheet1.getCell("B2");
  title1.value = `AWS SBG LJIET — ${(eventTitle || "ALL EVENTS").toUpperCase()} — SALES SUMMARY`;
  title1.font = { name: "Arial", size: 13, bold: true, color: { argb: "FFFFFFFF" } };
  title1.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } };
  title1.alignment = { vertical: "middle", horizontal: "center" };
  sheet1.getRow(2).height = 36;

  sheet1.mergeCells("B3:F3");
  const sub1 = sheet1.getCell("B3");
  sub1.value = `Export Time: ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "full", timeStyle: "medium" })} | Live Database`;
  sub1.font = { name: "Arial", size: 9, italic: true, color: { argb: "FF475569" } };
  sub1.alignment = { vertical: "middle", horizontal: "center" };
  sheet1.getRow(3).height = 20;

  // Table Headers
  sheet1.getRow(5).height = 26;
  const colHeaders = [
    "Payment Category / Source",
    "Passes Sold (Count)",
    "Total Amount (₹)",
    "% of Total Revenue",
    "% of Total Passes",
  ];

  colHeaders.forEach((h, i) => {
    const cell = sheet1.getCell(5, i + 2);
    cell.value = h;
    cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E293B" } };
    cell.alignment = { vertical: "middle", horizontal: i === 0 ? "left" : "center" };
    cell.border = {
      top: { style: "thin", color: { argb: "FF64748B" } },
      bottom: { style: "medium", color: { argb: "FF0F172A" } },
      left: { style: "thin", color: { argb: "FF64748B" } },
      right: { style: "thin", color: { argb: "FF64748B" } },
    };
  });

  const summaryData = [
    {
      category: "Razorpay (Online Gateway)",
      count: summary.razorpay.count,
      amount: summary.razorpay.amount,
      pctRev: summary.razorpay.pctRevenue / 100,
      pctPass: summary.razorpay.pctPasses / 100,
      bg: "FFF8FAFC",
    },
    {
      category: "Cash Payments",
      count: summary.cash.count,
      amount: summary.cash.amount,
      pctRev: summary.cash.pctRevenue / 100,
      pctPass: summary.cash.pctPasses / 100,
      bg: "FFFFFFFF",
    },
    {
      category: "UPI Payments (Direct)",
      count: summary.upi.count,
      amount: summary.upi.amount,
      pctRev: summary.upi.pctRevenue / 100,
      pctPass: summary.upi.pctPasses / 100,
      bg: "FFF8FAFC",
    },
    {
      category: "Free / Complimentary Passes",
      count: summary.free.count,
      amount: summary.free.amount,
      pctRev: 0,
      pctPass: summary.free.pctPasses / 100,
      bg: "FFFFFFFF",
    },
  ];

  summaryData.forEach((row, i) => {
    const rNum = 6 + i;
    sheet1.getRow(rNum).height = 24;

    const cellCat = sheet1.getCell(rNum, 2);
    cellCat.value = row.category;
    cellCat.font = { name: "Arial", size: 10, color: { argb: "FF0F172A" } };
    cellCat.fill = { type: "pattern", pattern: "solid", fgColor: { argb: row.bg } };
    cellCat.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

    const cellCount = sheet1.getCell(rNum, 3);
    cellCount.value = row.count;
    cellCount.font = { name: "Arial", size: 10, bold: true, color: { argb: "FF0F172A" } };
    cellCount.fill = { type: "pattern", pattern: "solid", fgColor: { argb: row.bg } };
    cellCount.alignment = { vertical: "middle", horizontal: "center" };
    cellCount.numFmt = "#,##0";

    const cellAmt = sheet1.getCell(rNum, 4);
    cellAmt.value = row.amount;
    cellAmt.font = { name: "Arial", size: 10, bold: true, color: { argb: "FF0F172A" } };
    cellAmt.fill = { type: "pattern", pattern: "solid", fgColor: { argb: row.bg } };
    cellAmt.alignment = { vertical: "middle", horizontal: "right" };
    cellAmt.numFmt = "₹#,##0";

    const cellPctRev = sheet1.getCell(rNum, 5);
    cellPctRev.value = row.pctRev;
    cellPctRev.font = { name: "Arial", size: 10, color: { argb: "FF475569" } };
    cellPctRev.fill = { type: "pattern", pattern: "solid", fgColor: { argb: row.bg } };
    cellPctRev.alignment = { vertical: "middle", horizontal: "center" };
    cellPctRev.numFmt = "0.00%";

    const cellPctPass = sheet1.getCell(rNum, 6);
    cellPctPass.value = row.pctPass;
    cellPctPass.font = { name: "Arial", size: 10, color: { argb: "FF475569" } };
    cellPctPass.fill = { type: "pattern", pattern: "solid", fgColor: { argb: row.bg } };
    cellPctPass.alignment = { vertical: "middle", horizontal: "center" };
    cellPctPass.numFmt = "0.00%";

    [cellCat, cellCount, cellAmt, cellPctRev, cellPctPass].forEach((c) => {
      c.border = {
        top: { style: "thin", color: { argb: "FFE2E8F0" } },
        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
        left: { style: "thin", color: { argb: "FFE2E8F0" } },
        right: { style: "thin", color: { argb: "FFE2E8F0" } },
      };
    });
  });

  // Total Summary Row
  const totRow = 10;
  sheet1.getRow(totRow).height = 26;

  const tCat = sheet1.getCell(totRow, 2);
  tCat.value = "TOTAL PASSES SOLD (PAID & CONFIRMED)";
  tCat.font = { name: "Arial", size: 10, bold: true, color: { argb: "FF0F172A" } };
  tCat.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
  tCat.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

  const tCount = sheet1.getCell(totRow, 3);
  tCount.value = summary.totalSoldPasses;
  tCount.font = { name: "Arial", size: 11, bold: true, color: { argb: "FF0F172A" } };
  tCount.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
  tCount.alignment = { vertical: "middle", horizontal: "center" };
  tCount.numFmt = "#,##0";

  const tAmt = sheet1.getCell(totRow, 4);
  tAmt.value = summary.totalRevenue;
  tAmt.font = { name: "Arial", size: 11, bold: true, color: { argb: "FF0F172A" } };
  tAmt.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
  tAmt.alignment = { vertical: "middle", horizontal: "right" };
  tAmt.numFmt = "₹#,##0";

  const tPctRev = sheet1.getCell(totRow, 5);
  tPctRev.value = 1.0;
  tPctRev.font = { name: "Arial", size: 10, bold: true, color: { argb: "FF0F172A" } };
  tPctRev.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
  tPctRev.alignment = { vertical: "middle", horizontal: "center" };
  tPctRev.numFmt = "0.00%";

  const tPctPass = sheet1.getCell(totRow, 6);
  tPctPass.value = 1.0;
  tPctPass.font = { name: "Arial", size: 10, bold: true, color: { argb: "FF0F172A" } };
  tPctPass.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
  tPctPass.alignment = { vertical: "middle", horizontal: "center" };
  tPctPass.numFmt = "0.00%";

  [tCat, tCount, tAmt, tPctRev, tPctPass].forEach((c) => {
    c.border = {
      top: { style: "medium", color: { argb: "FF475569" } },
      bottom: { style: "double", color: { argb: "FF0F172A" } },
      left: { style: "thin", color: { argb: "FF94A3B8" } },
      right: { style: "thin", color: { argb: "FF94A3B8" } },
    };
  });

  // Additional Check-in / Gate stats block
  sheet1.getRow(13).height = 22;
  sheet1.mergeCells("B13:D13");
  const gateTitle = sheet1.getCell("B13");
  gateTitle.value = "VENUE ENTRY & CHECK-IN STATS";
  gateTitle.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
  gateTitle.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF475569" } };
  gateTitle.alignment = { vertical: "middle", horizontal: "center" };

  const gateStats = [
    {
      label: "Attended (Entered at Venue)",
      val: summary.gateStats.enteredCount,
      pct: summary.gateStats.enteredPct / 100,
    },
    {
      label: "Not Entered (Absent / Pending)",
      val: summary.gateStats.notEnteredCount,
      pct: summary.gateStats.notEnteredPct / 100,
    },
    {
      label: "Total Passes Issued",
      val: summary.totalSoldPasses,
      pct: 1.0,
    },
  ];

  gateStats.forEach((g, i) => {
    const r = 14 + i;
    sheet1.getRow(r).height = 20;

    const cLabel = sheet1.getCell(r, 2);
    cLabel.value = g.label;
    cLabel.font = { name: "Arial", size: 9.5, bold: i === 2 };
    cLabel.fill = { type: "pattern", pattern: "solid", fgColor: { argb: i === 2 ? "FFF1F5F9" : "FFFFFFFF" } };
    cLabel.border = {
      top: { style: "thin", color: { argb: "FFE2E8F0" } },
      bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
      left: { style: "thin", color: { argb: "FFE2E8F0" } },
      right: { style: "thin", color: { argb: "FFE2E8F0" } },
    };

    const cVal = sheet1.getCell(r, 3);
    cVal.value = g.val;
    cVal.font = { name: "Arial", size: 9.5, bold: true };
    cVal.alignment = { horizontal: "center" };
    cVal.numFmt = "#,##0";
    cVal.fill = { type: "pattern", pattern: "solid", fgColor: { argb: i === 2 ? "FFF1F5F9" : "FFFFFFFF" } };
    cVal.border = {
      top: { style: "thin", color: { argb: "FFE2E8F0" } },
      bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
      left: { style: "thin", color: { argb: "FFE2E8F0" } },
      right: { style: "thin", color: { argb: "FFE2E8F0" } },
    };

    const cPct = sheet1.getCell(r, 4);
    cPct.value = g.pct;
    cPct.font = { name: "Arial", size: 9.5, bold: i === 2, color: { argb: "FF475569" } };
    cPct.alignment = { horizontal: "center" };
    cPct.numFmt = "0.0%";
    cPct.fill = { type: "pattern", pattern: "solid", fgColor: { argb: i === 2 ? "FFF1F5F9" : "FFFFFFFF" } };
    cPct.border = {
      top: { style: "thin", color: { argb: "FFE2E8F0" } },
      bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
      left: { style: "thin", color: { argb: "FFE2E8F0" } },
      right: { style: "thin", color: { argb: "FFE2E8F0" } },
    };
  });

  // =========================================================================
  // SHEET 2: All Passes Details
  // =========================================================================
  const sheet2 = workbook.addWorksheet("All Passes Details", {
    views: [{ showGridLines: true, state: "frozen", ySplit: 1 }],
  });

  sheet2.columns = [
    { header: "S.No.", key: "sNo", width: 8 },
    { header: "Pass Code", key: "passCode", width: 16 },
    { header: "Event", key: "eventTitle", width: 28 },
    { header: "Attendee Name", key: "name", width: 24 },
    { header: "Enrollment No.", key: "enrollment", width: 18 },
    { header: "Department", key: "department", width: 18 },
    { header: "Year/Semester", key: "yearSemester", width: 14 },
    { header: "Mobile Number", key: "mobile", width: 16 },
    { header: "Email ID", key: "email", width: 28 },
    { header: "Gender", key: "gender", width: 12 },
    { header: "Food Option", key: "foodOption", width: 14 },
    { header: "Track", key: "selectedTrack", width: 18 },
    { header: "Pass Type", key: "passType", width: 16 },
    { header: "Pass Status", key: "passStatus", width: 14 },
    { header: "Entry Status", key: "entryStatus", width: 15 },
    { header: "Entered At (IST)", key: "enteredAt", width: 22 },
    { header: "Payment Mode", key: "paymentMode", width: 18 },
    { header: "Amount (₹)", key: "amount", width: 14 },
    { header: "Payment Reference / ID", key: "paymentReference", width: 30 },
    { header: "Booking Timestamp (IST)", key: "bookingDate", width: 22 },
  ];

  const headerRow2 = sheet2.getRow(1);
  headerRow2.height = 28;
  headerRow2.eachCell((cell) => {
    cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.border = {
      top: { style: "thin", color: { argb: "FF475569" } },
      bottom: { style: "medium", color: { argb: "FF0F172A" } },
      left: { style: "thin", color: { argb: "FF475569" } },
      right: { style: "thin", color: { argb: "FF475569" } },
    };
  });

  passes.forEach((item, index) => {
    const row = sheet2.addRow(item);
    row.height = 20;

    const isEven = index % 2 === 0;
    const bgColor = isEven ? "FFFFFFFF" : "FFF8FAFC";

    row.eachCell((cell, colNumber) => {
      cell.font = { name: "Arial", size: 9.5, color: { argb: "FF1E293B" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bgColor } };
      cell.border = {
        top: { style: "thin", color: { argb: "FFE2E8F0" } },
        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
        left: { style: "thin", color: { argb: "FFE2E8F0" } },
        right: { style: "thin", color: { argb: "FFE2E8F0" } },
      };

      if (colNumber === 1) {
        cell.alignment = { vertical: "middle", horizontal: "center" };
      } else if (colNumber === 2) {
        cell.alignment = { vertical: "middle", horizontal: "center" };
        cell.font = { name: "Arial", size: 9.5, bold: true, color: { argb: "FF4338CA" } };
      } else if (
        colNumber === 4 ||
        colNumber === 6 ||
        colNumber === 7 ||
        colNumber === 9 ||
        colNumber === 10 ||
        colNumber === 11 ||
        colNumber === 12
      ) {
        cell.alignment = { vertical: "middle", horizontal: "center" };
      } else if (colNumber === 15) {
        cell.alignment = { vertical: "middle", horizontal: "center" };
        if (cell.value === "ENTERED") {
          cell.font = { name: "Arial", size: 9.5, bold: true, color: { argb: "FF15803D" } };
        } else {
          cell.font = { name: "Arial", size: 9.5, color: { argb: "FF64748B" } };
        }
      } else if (colNumber === 16 || colNumber === 17) {
        cell.alignment = { vertical: "middle", horizontal: "center" };
        if (colNumber === 17) cell.font = { name: "Arial", size: 9.5, bold: true };
      } else if (colNumber === 18) {
        cell.alignment = { vertical: "middle", horizontal: "right" };
        cell.numFmt = "₹#,##0";
        cell.font = { name: "Arial", size: 9.5, bold: true, color: { argb: "FF0F172A" } };
      } else {
        cell.alignment = { vertical: "middle", horizontal: "left" };
      }
    });
  });

  return workbook;
}
