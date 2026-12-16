import crypto from "crypto";
import { NextResponse } from "next/server";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { requireAdminContext } from "@/lib/admin/session";
import { NO_STORE_HEADERS } from "@/lib/cache-revalidate";

export const dynamic = "force-dynamic";

const BUCKET_NAME = "email-assets";
const MAX_FILE_BYTES = 3 * 1024 * 1024; // 3 MB

const MIME_TO_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

/**
 * Uploads a logo or inline photo to public Supabase Storage so outgoing emails
 * use a reliable HTTPS image URL (not blocked by Gmail/Outlook like base64 URIs).
 */
export async function POST(request: Request) {
  const auth = await requireAdminContext(request);
  if (!auth.ok) return auth.response;

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        error:
          "Supabase Storage is not configured. Paste a public https:// image URL or pick a built-in site logo.",
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please choose an image file (PNG, JPG, GIF, or WebP)." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const ext = MIME_TO_EXT[file.type.toLowerCase()];
    if (!ext) {
      return NextResponse.json(
        { error: "Unsupported format. Please upload a PNG, JPG, GIF, or WebP image." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (file.size <= 0 || file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: "Image size must be between 1 byte and 3 MB." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const supabase = createAdminClient();

    // Ensure the public bucket exists
    const { data: buckets } = await supabase.storage.listBuckets();
    const exists = (buckets || []).some((b) => b.name === BUCKET_NAME);
    if (!exists) {
      const { error: createErr } = await supabase.storage.createBucket(BUCKET_NAME, {
        public: true,
        fileSizeLimit: MAX_FILE_BYTES,
        allowedMimeTypes: Object.keys(MIME_TO_EXT),
      });
      if (createErr && !/already exists/i.test(createErr.message)) {
        return NextResponse.json(
          { error: `Failed to initialize image storage bucket: ${createErr.message}` },
          { status: 500, headers: NO_STORE_HEADERS }
        );
      }
    }

    const rawName = (file.name || "image")
      .replace(/\.[^.]+$/, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 36) || "email-image";

    const objectPath = `${new Date().toISOString().slice(0, 10)}/${rawName}-${crypto
      .randomBytes(5)
      .toString("hex")}.${ext}`;

    const arrayBuf = await file.arrayBuffer();
    const { error: uploadErr } = await supabase.storage
      .from(BUCKET_NAME)
      .upload(objectPath, Buffer.from(arrayBuf), {
        contentType: file.type,
        cacheControl: "31536000",
        upsert: false,
      });

    if (uploadErr) {
      return NextResponse.json(
        { error: `Image upload failed: ${uploadErr.message}` },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const { data: publicUrlData } = supabase.storage
      .from(BUCKET_NAME)
      .getPublicUrl(objectPath);

    return NextResponse.json(
      {
        success: true,
        url: publicUrlData.publicUrl,
        path: objectPath,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to upload image." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
