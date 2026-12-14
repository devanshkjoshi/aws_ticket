import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { createAdminClient, isSupabaseConfigured } from "@/utils/supabase/admin";
import { getAdminSession, ADMIN_COOKIE_NAME } from "@/lib/admin/auth";
import { hashPassword } from "@/lib/admin/password";

async function requireOrganizerSession() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  const session = await getAdminSession(sessionCookie);

  if (!session || session.role !== "organizer") {
    return null;
  }
  return session;
}

export async function GET(request: NextRequest) {
  const session = await requireOrganizerSession();
  if (!session) {
    return NextResponse.json(
      { error: "Forbidden. Organizer privileges required." },
      { status: 403 }
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      source: "env",
      users: [
        {
          id: "env-1",
          name: "Devansh Joshi (Lead Organizer)",
          username: process.env.ADMIN_USERNAME || "admin",
          email: "admin@awssbg.ljiet",
          role: "organizer",
          is_active: true,
          created_at: new Date().toISOString(),
        },
        {
          id: "env-2",
          name: "Gate Scanner Team",
          username: process.env.SCANNER_USERNAME || "scanner",
          email: "scanner@awssbg.ljiet",
          role: "scanner",
          is_active: true,
          created_at: new Date().toISOString(),
        },
      ],
    });
  }

  try {
    const supabase = createAdminClient();
    const { data: users, error } = await supabase
      .from("admin_users")
      .select("id, name, username, email, role, is_active, created_at, updated_at")
      .order("role", { ascending: false })
      .order("created_at", { ascending: true });

    if (error) {
      // Column might not exist yet before SQL migration is executed
      return NextResponse.json({
        source: "env_fallback",
        migration_required: true,
        error: error.message,
        users: [
          {
            id: "env-1",
            name: "Devansh Joshi (Lead Organizer)",
            username: process.env.ADMIN_USERNAME || "admin",
            email: "admin@awssbg.ljiet",
            role: "organizer",
            is_active: true,
            created_at: new Date().toISOString(),
          },
          {
            id: "env-2",
            name: "Gate Scanner Team",
            username: process.env.SCANNER_USERNAME || "scanner",
            email: "scanner@awssbg.ljiet",
            role: "scanner",
            is_active: true,
            created_at: new Date().toISOString(),
          },
        ],
      });
    }

    return NextResponse.json({
      source: "database",
      users: users || [],
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to load admin users." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const session = await requireOrganizerSession();
  if (!session) {
    return NextResponse.json(
      { error: "Forbidden. Organizer privileges required." },
      { status: 403 }
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase database is not configured." },
      { status: 400 }
    );
  }

  try {
    const body = await request.json();
    const { action } = body;
    const supabase = createAdminClient();

    // 1. CREATE A NEW USER
    if (action === "create") {
      const { name, username, email, role, password } = body;

      if (!name || !username || !password) {
        return NextResponse.json(
          { error: "Name, username, and password are required." },
          { status: 400 }
        );
      }

      const cleanUsername = username.trim().toLowerCase();
      const cleanEmail = (email || `${cleanUsername}@awssbg.ljiet`).trim().toLowerCase();
      const assignedRole = role === "scanner" ? "scanner" : "organizer";

      const passwordHash = await hashPassword(password);

      const { data, error } = await supabase
        .from("admin_users")
        .insert({
          name: name.trim(),
          username: cleanUsername,
          email: cleanEmail,
          role: assignedRole,
          password_hash: passwordHash,
          is_active: true,
          updated_at: new Date().toISOString(),
        })
        .select("id, name, username, email, role, is_active, created_at")
        .single();

      if (error) {
        return NextResponse.json(
          { error: error.message || "Failed to create user in database." },
          { status: 400 }
        );
      }

      return NextResponse.json({
        success: true,
        message: `Account '${cleanUsername}' created successfully in database.`,
        user: data,
      });
    }

    // 2. UPDATE USER PASSWORD
    if (action === "update_password") {
      const { userId, newPassword } = body;

      if (!userId || !newPassword) {
        return NextResponse.json(
          { error: "User ID and new password are required." },
          { status: 400 }
        );
      }

      const passwordHash = await hashPassword(newPassword);

      const { error } = await supabase
        .from("admin_users")
        .update({
          password_hash: passwordHash,
          updated_at: new Date().toISOString(),
        })
        .eq("id", userId);

      if (error) {
        return NextResponse.json(
          { error: error.message || "Failed to update password." },
          { status: 400 }
        );
      }

      return NextResponse.json({
        success: true,
        message: "Password updated successfully in database.",
      });
    }

    // 3. TOGGLE ACTIVE STATUS
    if (action === "toggle_active") {
      const { userId, isActive } = body;

      if (!userId || typeof isActive !== "boolean") {
        return NextResponse.json(
          { error: "User ID and active state are required." },
          { status: 400 }
        );
      }

      const { error } = await supabase
        .from("admin_users")
        .update({
          is_active: isActive,
          updated_at: new Date().toISOString(),
        })
        .eq("id", userId);

      if (error) {
        return NextResponse.json(
          { error: error.message || "Failed to update user status." },
          { status: 400 }
        );
      }

      return NextResponse.json({
        success: true,
        message: `User status changed to ${isActive ? "Active" : "Inactive"}.`,
      });
    }

    // 4. DELETE USER
    if (action === "delete") {
      const { userId } = body;
      if (!userId) {
        return NextResponse.json({ error: "User ID is required." }, { status: 400 });
      }

      const { error } = await supabase.from("admin_users").delete().eq("id", userId);

      if (error) {
        return NextResponse.json(
          { error: error.message || "Failed to delete user." },
          { status: 400 }
        );
      }

      return NextResponse.json({
        success: true,
        message: "User deleted from database successfully.",
      });
    }

    return NextResponse.json({ error: "Invalid action." }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Admin user management error." },
      { status: 500 }
    );
  }
}
