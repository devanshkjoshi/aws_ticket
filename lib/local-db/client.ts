import {
  CLOUDCRAFT_EVENT_SEED,
  CLOUDCRAFT_DEFAULT_SCHEDULE,
  CLOUDCRAFT_DEFAULT_FAQS,
  CLOUDCRAFT_DEFAULT_INCLUSIONS,
} from "@/lib/cloudcraft-seed";

function getNodeModules() {
  const getBuiltin = (process as any)?.getBuiltinModule;
  if (typeof getBuiltin !== "function") {
    throw new Error("Local JSON DB is only supported in the Node.js server runtime.");
  }
  return {
    fs: getBuiltin("fs") as typeof import("fs"),
    path: getBuiltin("path") as typeof import("path"),
  };
}

function randomHex(byteLen: number): string {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

type Row = Record<string, any>;
type DbTables = Record<string, Row[]>;

const TABLE_NAMES = [
  "events",
  "event_settings",
  "pass_types",
  "bookings",
  "payments",
  "passes",
  "entry_logs",
  "registration_responses",
  "registration_notes",
  "registration_forms",
  "sync_logs",
  "csv_imports",
  "email_settings",
  "email_templates",
  "email_jobs",
  "email_logs",
  "bulk_batches",
  "audit_logs",
  "app_settings",
  "discount_coupons",
  "admin_users",
  "attendee_profiles",
];

function createSeedDatabase(): DbTables {
  const nowIso = new Date().toISOString();
  const db: DbTables = {};
  for (const t of TABLE_NAMES) db[t] = [];

  db.events.push({
    id: CLOUDCRAFT_EVENT_SEED.id,
    slug: CLOUDCRAFT_EVENT_SEED.slug,
    title: CLOUDCRAFT_EVENT_SEED.title,
    subtitle: CLOUDCRAFT_EVENT_SEED.subtitle,
    category: CLOUDCRAFT_EVENT_SEED.category,
    description: CLOUDCRAFT_EVENT_SEED.description,
    tagline: CLOUDCRAFT_EVENT_SEED.tagline,
    eyebrow: CLOUDCRAFT_EVENT_SEED.eyebrow,
    event_date: CLOUDCRAFT_EVENT_SEED.eventDate,
    event_time: CLOUDCRAFT_EVENT_SEED.eventTime,
    venue_name: CLOUDCRAFT_EVENT_SEED.venueName,
    venue_location: CLOUDCRAFT_EVENT_SEED.venueLocation,
    venue_map_url: CLOUDCRAFT_EVENT_SEED.venueMapUrl,
    banner_image_url: CLOUDCRAFT_EVENT_SEED.bannerImageUrl,
    sales_start_at: CLOUDCRAFT_EVENT_SEED.salesStartAt,
    sales_end_at: CLOUDCRAFT_EVENT_SEED.salesEndAt,
    is_sales_active: true,
    status: "PUBLISHED",
    is_featured: true,
    total_capacity: CLOUDCRAFT_EVENT_SEED.totalCapacity,
    schedule_json: CLOUDCRAFT_DEFAULT_SCHEDULE,
    inclusions_json: CLOUDCRAFT_DEFAULT_INCLUSIONS,
    faqs_json: CLOUDCRAFT_DEFAULT_FAQS,
    tracks_json: [],
    offers_json: [],
    has_food_option: true,
    food_options_json: CLOUDCRAFT_EVENT_SEED.foodOptions,
    collect_gender: true,
    extra_info: CLOUDCRAFT_EVENT_SEED.extraInfo,
    contact_email: CLOUDCRAFT_EVENT_SEED.contactEmail,
    contact_phone: "",
    contact_instagram: CLOUDCRAFT_EVENT_SEED.contactInstagram,
    convenience_fee: 0,
    tax_rate_percent: 0,
    tax_label: "GST",
    tax_apply_on: "TICKET_AND_FEE",
    created_at: nowIso,
    updated_at: nowIso,
  });

  db.pass_types.push({
    id: "cloudcraft-workshop-pass",
    event_id: CLOUDCRAFT_EVENT_SEED.id,
    name: CLOUDCRAFT_EVENT_SEED.passName,
    description: CLOUDCRAFT_EVENT_SEED.passDescription,
    price: CLOUDCRAFT_EVENT_SEED.price,
    early_bird_price: null,
    early_bird_slots: 0,
    early_bird_claimed: 0,
    capacity: CLOUDCRAFT_EVENT_SEED.totalCapacity,
    sold_count: 0,
    is_active: true,
    requires_approval: false,
    created_at: nowIso,
    updated_at: nowIso,
  });

  db.registration_forms.push({
    id: "form-cloudcraft-sheet-1",
    event_id: CLOUDCRAFT_EVENT_SEED.id,
    name: "CloudCraft – AWS Hands-On Workshop (Google Sheet)",
    google_form_id: "1r-iG7AweYvxHsn9SA9szL4jd4rJH-tjwuie78afmn9c",
    google_form_url:
      "https://docs.google.com/spreadsheets/d/1r-iG7AweYvxHsn9SA9szL4jd4rJH-tjwuie78afmn9c/edit?resourcekey=&gid=721793727#gid=721793727",
    webhook_secret: `whsec_local_${randomHex(12)}`,
    field_mapping_json: {},
    default_pass_category: "Workshop Pass",
    default_amount: 99,
    is_active: true,
    total_synced_count: 5,
    last_synced_at: nowIso,
    last_sync_status: "SUCCESS",
    created_at: nowIso,
    updated_at: nowIso,
  });

  const sampleAttendees = [
    {
      id: "11111111-1111-4111-8111-000000000001",
      regCode: "REG26-CC0001",
      name: "Aarav Patel",
      email: "aarav.patel.sample@ljku.edu.in",
      mobile: "9876543210",
      enrollment: "24CS1001",
      dept: "Computer Engineering",
      sem: "5th Sem",
      food: "Regular",
      utr: "432100001001",
      tshirt: "L",
    },
    {
      id: "11111111-1111-4111-8111-000000000002",
      regCode: "REG26-CC0002",
      name: "Diya Shah",
      email: "diya.shah.sample@ljku.edu.in",
      mobile: "9876543211",
      enrollment: "24IT1014",
      dept: "Information Technology",
      sem: "3rd Sem",
      food: "Jain",
      utr: "432100001002",
      tshirt: "M",
    },
    {
      id: "11111111-1111-4111-8111-000000000003",
      regCode: "REG26-CC0003",
      name: "Kabir Mehta",
      email: "kabir.mehta.sample@ljku.edu.in",
      mobile: "9876543212",
      enrollment: "23CE1042",
      dept: "Computer Science & Design",
      sem: "7th Sem",
      food: "Regular",
      utr: "432100001003",
      tshirt: "XL",
    },
    {
      id: "11111111-1111-4111-8111-000000000004",
      regCode: "REG26-CC0004",
      name: "Meera Joshi",
      email: "meera.joshi.sample@ljku.edu.in",
      mobile: "9876543213",
      enrollment: "24AI1008",
      dept: "AI & Data Science",
      sem: "5th Sem",
      food: "Jain",
      utr: "432100001004",
      tshirt: "S",
    },
    {
      id: "11111111-1111-4111-8111-000000000005",
      regCode: "REG26-CC0005",
      name: "Rohan Desai",
      email: "rohan.desai.sample@ljku.edu.in",
      mobile: "9876543214",
      enrollment: "25CE1019",
      dept: "Computer Engineering",
      sem: "3rd Sem",
      food: "Regular",
      utr: "432100001005",
      tshirt: "M",
    },
  ];

  sampleAttendees.forEach((s, idx) => {
    const submittedAt = new Date(Date.now() - (5 - idx) * 600_000).toISOString();
    const customAnswers = {
      "T-Shirt Size": s.tshirt,
      "Food Preference": s.food,
    };

    db.bookings.push({
      id: s.id,
      event_id: CLOUDCRAFT_EVENT_SEED.id,
      pass_type_id: "cloudcraft-workshop-pass",
      registration_code: s.regCode,
      registration_source: "GOOGLE_FORM",
      source_form_id: "form-cloudcraft-sheet-1",
      google_response_id: `sheet_721793727_row_${idx + 2}`,
      full_name: s.name,
      enrollment_id: s.enrollment,
      college_institution: "LJ University",
      department: s.dept,
      year_semester: s.sem,
      mobile_number: s.mobile,
      email: s.email,
      gender: idx % 2 === 0 ? "Male" : "Female",
      food_option: s.food,
      selected_track: "EC2 · S3 · IAM · Lambda",
      pass_category: "Workshop Pass",
      num_passes: 1,
      amount: 99,
      base_amount: 99,
      discount_amount: 0,
      convenience_fee: 0,
      tax_amount: 0,
      tax_breakdown_json: [],
      currency: "INR",
      status: "PENDING",
      payment_status: "PENDING_VERIFICATION",
      ticket_status: "NOT_GENERATED",
      email_status: "NOT_SENT",
      upi_transaction_id: s.utr,
      payment_screenshot_url: null,
      submitted_at: submittedAt,
      custom_answers_json: customAnswers,
      raw_submission_json: customAnswers,
      created_at: submittedAt,
      updated_at: submittedAt,
    });

    db.payments.push({
      id: `22222222-2222-4222-8222-00000000000${idx + 1}`,
      booking_id: s.id,
      provider: "google_form_upi",
      provider_order_id: `GOOGLE_FORM_${s.regCode}`,
      provider_payment_id: s.utr,
      amount: 99,
      currency: "INR",
      status: "CREATED",
      verification_status: "PENDING_VERIFICATION",
      upi_reference: s.utr,
      screenshot_url: null,
      raw_payload: customAnswers,
      created_at: submittedAt,
      updated_at: submittedAt,
    });
  });

  return db;
}

function getDbFilePath(customPath?: string): string {
  const { path } = getNodeModules();
  return customPath || process.env.LOCAL_DB_PATH || path.join(process.cwd(), ".local-db.json");
}

function loadDb(filePath: string): DbTables {
  const { fs } = getNodeModules();
  if (!fs.existsSync(filePath)) {
    const seeded = createSeedDatabase();
    fs.writeFileSync(filePath, JSON.stringify(seeded, null, 2), "utf8");
    return seeded;
  }

  try {
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as DbTables;
    for (const t of TABLE_NAMES) {
      if (!Array.isArray(parsed[t])) parsed[t] = [];
    }
    return parsed;
  } catch {
    const seeded = createSeedDatabase();
    fs.writeFileSync(filePath, JSON.stringify(seeded, null, 2), "utf8");
    return seeded;
  }
}

function saveDb(filePath: string, db: DbTables): void {
  const { fs } = getNodeModules();
  fs.writeFileSync(filePath, JSON.stringify(db, null, 2), "utf8");
}

type FilterPredicate = (row: Row) => boolean;

function matchIlike(value: any, pattern: string): boolean {
  if (value === null || value === undefined) return false;
  const str = String(value).toLowerCase();
  const pat = String(pattern || "").toLowerCase();
  if (!pat.includes("%")) return str === pat;
  const escaped = pat.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*");
  return new RegExp(`^${escaped}$`, "i").test(str);
}

function splitTopLevelCommas(expr: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (ch === "(") depth++;
    else if (ch === ")" && depth > 0) depth--;
    if (ch === "," && depth === 0) {
      parts.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function buildOrPredicate(expr: string): FilterPredicate {
  const clauses = splitTopLevelCommas(expr);
  const predicates: FilterPredicate[] = clauses.map((clause) => {
    const dot1 = clause.indexOf(".");
    if (dot1 === -1) return () => false;
    const col = clause.slice(0, dot1);
    const rest = clause.slice(dot1 + 1);
    const dot2 = rest.indexOf(".");
    if (dot2 === -1) return () => false;
    const op = rest.slice(0, dot2);
    const rawVal = rest.slice(dot2 + 1);

    return (row: Row) => {
      const val = row[col];
      if (op === "eq") return String(val ?? "") === rawVal;
      if (op === "neq") return String(val ?? "") !== rawVal;
      if (op === "ilike") return matchIlike(val, rawVal);
      if (op === "is") return rawVal === "null" ? val === null || val === undefined : String(val) === rawVal;
      if (op === "in") {
        const inner = rawVal.replace(/^\(/, "").replace(/\)$/, "");
        const items = inner.split(",").map((s) => s.trim());
        return items.includes(String(val ?? ""));
      }
      return false;
    };
  });

  return (row: Row) => predicates.some((fn) => fn(row));
}

function hydrateRow(db: DbTables, table: string, row: Row, selectExpr: string): Row {
  const copy: Row = { ...row };
  const relMatches = Array.from(selectExpr.matchAll(/([a-zA-Z0-9_]+)\s*\([^)]*\)/g));
  for (const m of relMatches) {
    const rel = m[1];
    if (rel === "events" && "event_id" in copy) {
      copy.events = db.events.find((e) => e.id === copy.event_id) || null;
    } else if (rel === "pass_types") {
      if ("pass_type_id" in copy) {
        copy.pass_types = db.pass_types.find((pt) => pt.id === copy.pass_type_id) || null;
      } else if (table === "events") {
        copy.pass_types = db.pass_types.filter((pt) => pt.event_id === copy.id);
      }
    } else if (rel === "passes") {
      if ("pass_id" in copy) {
        copy.passes = db.passes.find((p) => p.id === copy.pass_id) || null;
      } else if (table === "bookings") {
        copy.passes = db.passes.filter((p) => p.booking_id === copy.id);
      }
    } else if (rel === "payments" && table === "bookings") {
      copy.payments = db.payments.filter((p) => p.booking_id === copy.id);
    } else if (rel === "bookings" && "booking_id" in copy) {
      const b = db.bookings.find((bk) => bk.id === copy.booking_id);
      if (b) {
        const hydratedB: Row = { ...b };
        if (m[0].includes("payments(")) {
          hydratedB.payments = db.payments.filter((p) => p.booking_id === b.id);
        }
        copy.bookings = hydratedB;
      } else {
        copy.bookings = null;
      }
    } else if (rel === "registration_forms" && "form_id" in copy) {
      copy.registration_forms =
        db.registration_forms.find((f) => f.id === copy.form_id) || null;
    }
  }
  return copy;
}

class LocalQueryBuilder implements PromiseLike<{ data: any; error: any; count?: number }> {
  private filePath: string;
  private table: string;
  private op: "select" | "insert" | "update" | "upsert" | "delete" = "select";
  private selectExpr = "*";
  private wantCount = false;
  private headOnly = false;
  private filters: FilterPredicate[] = [];
  private orders: Array<{ col: string; ascending: boolean }> = [];
  private limitVal: number | null = null;
  private rangeBounds: [number, number] | null = null;
  private singleMode: "none" | "single" | "maybeSingle" = "none";
  private payload: any = null;
  private upsertConflict = "id";

  constructor(filePath: string, table: string) {
    this.filePath = filePath;
    this.table = table;
  }

  select(columns = "*", opts?: { count?: "exact"; head?: boolean }) {
    if (this.op === "select") {
      this.selectExpr = columns;
    } else {
      this.selectExpr = columns;
    }
    if (opts?.count === "exact") this.wantCount = true;
    if (opts?.head) this.headOnly = true;
    return this;
  }

  insert(data: Row | Row[]) {
    this.op = "insert";
    this.payload = data;
    return this;
  }

  update(data: Row) {
    this.op = "update";
    this.payload = data;
    return this;
  }

  upsert(data: Row | Row[], opts?: { onConflict?: string }) {
    this.op = "upsert";
    this.payload = data;
    if (opts?.onConflict) this.upsertConflict = opts.onConflict;
    return this;
  }

  delete(opts?: { count?: "exact" }) {
    this.op = "delete";
    if (opts?.count === "exact") this.wantCount = true;
    return this;
  }

  eq(col: string, val: any) {
    this.filters.push((row) => row[col] === val);
    return this;
  }

  neq(col: string, val: any) {
    this.filters.push((row) => row[col] !== val);
    return this;
  }

  in(col: string, vals: any[]) {
    const set = new Set(vals || []);
    this.filters.push((row) => set.has(row[col]));
    return this;
  }

  is(col: string, val: any) {
    this.filters.push((row) =>
      val === null ? row[col] === null || row[col] === undefined : row[col] === val
    );
    return this;
  }

  not(col: string, op: string, val: any) {
    if (op === "is" && val === null) {
      this.filters.push((row) => row[col] !== null && row[col] !== undefined);
    } else if (op === "eq") {
      this.filters.push((row) => row[col] !== val);
    }
    return this;
  }

  ilike(col: string, pattern: string) {
    this.filters.push((row) => matchIlike(row[col], pattern));
    return this;
  }

  gte(col: string, val: any) {
    this.filters.push((row) => String(row[col] ?? "") >= String(val));
    return this;
  }

  lte(col: string, val: any) {
    this.filters.push((row) => String(row[col] ?? "") <= String(val));
    return this;
  }

  or(expr: string) {
    this.filters.push(buildOrPredicate(expr));
    return this;
  }

  order(col: string, opts?: { ascending?: boolean; nullsFirst?: boolean }) {
    this.orders.push({ col, ascending: opts?.ascending !== false });
    return this;
  }

  limit(n: number) {
    this.limitVal = n;
    return this;
  }

  range(from: number, to: number) {
    this.rangeBounds = [from, to];
    return this;
  }

  single() {
    this.singleMode = "single";
    return this;
  }

  maybeSingle() {
    this.singleMode = "maybeSingle";
    return this;
  }

  private execute(): { data: any; error: any; count?: number } {
    const db = loadDb(this.filePath);
    const rows = db[this.table] || (db[this.table] = []);
    const nowIso = new Date().toISOString();

    if (this.op === "insert") {
      const items = Array.isArray(this.payload) ? this.payload : [this.payload];
      const inserted: Row[] = [];
      for (const item of items) {
        const record: Row = {
          id: item.id || crypto.randomUUID(),
          created_at: item.created_at || nowIso,
          updated_at: item.updated_at || nowIso,
          ...item,
        };
        if (this.table === "passes" && rows.some((p) => p.booking_id && p.booking_id === record.booking_id)) {
          return { data: null, error: { code: "23505", message: "Duplicate pass for booking_id" } };
        }
        rows.push(record);
        inserted.push(hydrateRow(db, this.table, record, this.selectExpr));
      }
      saveDb(this.filePath, db);
      if (this.singleMode !== "none") {
        return { data: inserted[0] || null, error: null };
      }
      return { data: inserted, error: null };
    }

    if (this.op === "upsert") {
      const items = Array.isArray(this.payload) ? this.payload : [this.payload];
      const results: Row[] = [];
      for (const item of items) {
        const keyVal = item[this.upsertConflict];
        const idx = keyVal !== undefined ? rows.findIndex((r) => r[this.upsertConflict] === keyVal) : -1;
        if (idx >= 0) {
          rows[idx] = { ...rows[idx], ...item, updated_at: nowIso };
          results.push(hydrateRow(db, this.table, rows[idx], this.selectExpr));
        } else {
          const record: Row = {
            id: item.id || crypto.randomUUID(),
            created_at: item.created_at || nowIso,
            updated_at: item.updated_at || nowIso,
            ...item,
          };
          rows.push(record);
          results.push(hydrateRow(db, this.table, record, this.selectExpr));
        }
      }
      saveDb(this.filePath, db);
      if (this.singleMode !== "none") {
        return { data: results[0] || null, error: null };
      }
      return { data: results, error: null };
    }

    if (this.op === "update") {
      const updated: Row[] = [];
      for (let i = 0; i < rows.length; i++) {
        if (this.filters.every((fn) => fn(rows[i]))) {
          rows[i] = { ...rows[i], ...this.payload, updated_at: this.payload.updated_at || nowIso };
          updated.push(hydrateRow(db, this.table, rows[i], this.selectExpr));
        }
      }
      saveDb(this.filePath, db);
      if (this.singleMode === "single") {
        if (updated.length === 0) return { data: null, error: { message: "No matching row updated." } };
        return { data: updated[0], error: null };
      }
      if (this.singleMode === "maybeSingle") {
        return { data: updated[0] || null, error: null };
      }
      return { data: updated, error: null };
    }

    if (this.op === "delete") {
      const kept: Row[] = [];
      let removed = 0;
      for (const r of rows) {
        if (this.filters.every((fn) => fn(r))) {
          removed++;
        } else {
          kept.push(r);
        }
      }
      db[this.table] = kept;
      saveDb(this.filePath, db);
      return { data: null, error: null, ...(this.wantCount ? { count: removed } : {}) };
    }

    // SELECT
    let matched = rows.filter((r) => this.filters.every((fn) => fn(r)));
    for (let i = this.orders.length - 1; i >= 0; i--) {
      const { col, ascending } = this.orders[i];
      matched = [...matched].sort((a, b) => {
        const av = a[col];
        const bv = b[col];
        if (av === bv) return 0;
        if (av === null || av === undefined) return 1;
        if (bv === null || bv === undefined) return -1;
        const cmp = av < bv ? -1 : 1;
        return ascending ? cmp : -cmp;
      });
    }

    const totalCount = matched.length;
    if (this.rangeBounds) {
      matched = matched.slice(this.rangeBounds[0], this.rangeBounds[1] + 1);
    } else if (this.limitVal !== null) {
      matched = matched.slice(0, this.limitVal);
    }

    if (this.headOnly) {
      return { data: null, error: null, ...(this.wantCount ? { count: totalCount } : {}) };
    }

    const hydrated = matched.map((r) => hydrateRow(db, this.table, r, this.selectExpr));
    if (this.singleMode === "single") {
      if (hydrated.length === 0) return { data: null, error: { message: "Row not found" } };
      return { data: hydrated[0], error: null };
    }
    if (this.singleMode === "maybeSingle") {
      return { data: hydrated[0] || null, error: null };
    }
    return {
      data: hydrated,
      error: null,
      ...(this.wantCount ? { count: totalCount } : {}),
    };
  }

  then<TResult1 = { data: any; error: any; count?: number }, TResult2 = never>(
    onfulfilled?: ((value: { data: any; error: any; count?: number }) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> {
    try {
      const res = this.execute();
      return Promise.resolve(res).then(onfulfilled, onrejected);
    } catch (err) {
      return Promise.reject(err).then(onfulfilled, onrejected);
    }
  }
}

export function createLocalDbClient(customPath?: string): any {
  const filePath = getDbFilePath(customPath);
  return {
    from(table: string) {
      return new LocalQueryBuilder(filePath, table);
    },
    async rpc(fnName: string, args: Record<string, any> = {}) {
      if (fnName !== "verify_and_mark_entry") {
        return { data: null, error: { message: `Unsupported local RPC: ${fnName}` } };
      }
      const db = loadDb(filePath);
      const token = String(args.p_qr_token || "").trim();
      const eventId = args.p_event_id ? String(args.p_event_id) : null;
      const scannedBy = args.p_scanned_by ? String(args.p_scanned_by) : null;

      const pass = db.passes.find(
        (p) =>
          p.qr_token === token ||
          p.qr_token?.toLowerCase() === token.toLowerCase() ||
          p.pass_code?.toUpperCase() === token.toUpperCase()
      );

      if (!pass) {
        return {
          data: { status: "INVALID", message: "Invalid QR token." },
          error: null,
        };
      }

      if (eventId && (!pass.event_id || pass.event_id !== eventId)) {
        return {
          data: {
            status: "INVALID",
            message: `Wrong event! This pass belongs to "${pass.event_title || "another event"}".`,
            attendee_name: pass.attendee_name,
            enrollment_id: pass.enrollment_id,
            pass_code: pass.pass_code,
            pass_type: pass.pass_type_name,
          },
          error: null,
        };
      }

      const nowIso = new Date().toISOString();
      if (pass.entry_status === "ENTERED" || pass.status === "USED") {
        db.entry_logs.push({
          id: crypto.randomUUID(),
          pass_id: pass.id,
          event_id: pass.event_id || null,
          qr_token_scanned: token,
          scan_result: "ALREADY_USED",
          scan_type: "ENTRY",
          scanned_by: scannedBy,
          scanned_at: nowIso,
          created_at: nowIso,
        });
        saveDb(filePath, db);
        return {
          data: {
            status: "ALREADY_USED",
            message: "Pass has already been used for entry.",
            attendee_name: pass.attendee_name,
            enrollment_id: pass.enrollment_id,
            pass_code: pass.pass_code,
            pass_type: pass.pass_type_name,
            entered_at: pass.entered_at,
          },
          error: null,
        };
      }

      if (pass.status !== "ACTIVE") {
        return {
          data: { status: "INVALID", message: `Pass is not active (${pass.status}).` },
          error: null,
        };
      }

      pass.entry_status = "ENTERED";
      pass.status = "USED";
      pass.entered_at = nowIso;
      pass.entry_scanned_by = scannedBy;
      pass.updated_at = nowIso;

      db.entry_logs.push({
        id: crypto.randomUUID(),
        pass_id: pass.id,
        event_id: pass.event_id || null,
        qr_token_scanned: token,
        scan_result: "SUCCESS",
        scan_type: "ENTRY",
        scanned_by: scannedBy,
        scanner_note: "Checked in via QR",
        scanned_at: nowIso,
        created_at: nowIso,
      });
      saveDb(filePath, db);

      return {
        data: {
          status: "SUCCESS",
          message: "Valid Pass. Entry Allowed.",
          attendee_name: pass.attendee_name,
          enrollment_id: pass.enrollment_id,
          pass_code: pass.pass_code,
          pass_type: pass.pass_type_name,
          entered_at: nowIso,
        },
        error: null,
      };
    },
  };
}
