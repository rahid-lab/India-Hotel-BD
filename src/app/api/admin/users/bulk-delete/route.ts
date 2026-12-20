import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdmin } from "@/lib/admin";
import { MAX_BULK_USER_DELETIONS } from "@/lib/user-deletion";
import { withSerializableRetry } from "@/lib/room-inventory";

export const dynamic = "force-dynamic";

const schema = z.object({
  ids: z.array(z.string().min(1)).min(1).max(MAX_BULK_USER_DELETIONS),
});

class UserSelectionNotFoundError extends Error {}
class UserHasBookingHistoryError extends Error {}
class SupabaseAuthDeletionUnavailableError extends Error {}
class SupabaseAuthDeletionFailedError extends Error {}

export async function POST(request: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "অনুমতি নেই।" }, { status: 401 });
  }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || new Set(parsed.data?.ids).size !== parsed.data?.ids.length) {
    return NextResponse.json({ error: "মুছতে নির্বাচিত user list সঠিক নয়।" }, { status: 400 });
  }

  try {
    const deletedCount = await withSerializableRetry(async (transaction) => {
      const selectedUsers = await transaction.user.findMany({
        where: { id: { in: parsed.data.ids } },
        select: {
          id: true,
          phone: true,
          supabaseAuthId: true,
          _count: { select: { bookings: true } },
        },
      });
      if (selectedUsers.length !== parsed.data.ids.length) {
        throw new UserSelectionNotFoundError();
      }
      if (selectedUsers.some((user) => user._count.bookings > 0)) {
        throw new UserHasBookingHistoryError();
      }

      const supabaseAuthIds = selectedUsers
        .map((user) => user.supabaseAuthId)
        .filter((id): id is string => id !== null);
      if (supabaseAuthIds.length) {
        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
        const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
        if (!supabaseUrl || !serviceRoleKey) {
          throw new SupabaseAuthDeletionUnavailableError();
        }
        const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
          auth: {
            autoRefreshToken: false,
            persistSession: false,
          },
        });
        for (const authUserId of supabaseAuthIds) {
          const { error } = await supabaseAdmin.auth.admin.deleteUser(authUserId);
          if (error && error.code !== "user_not_found") {
            console.error("Could not delete Supabase Auth user:", error.message);
            throw new SupabaseAuthDeletionFailedError();
          }
        }
      }

      const phones = selectedUsers
        .map((user) => user.phone)
        .filter((phone): phone is string => phone !== null);
      if (phones.length) {
        await transaction.otpChallenge.deleteMany({ where: { phone: { in: phones } } });
      }
      const result = await transaction.user.deleteMany({
        where: {
          id: { in: parsed.data.ids },
          bookings: { none: {} },
        },
      });
      if (result.count !== parsed.data.ids.length) {
        throw new UserHasBookingHistoryError();
      }
      return result.count;
    });

    return NextResponse.json({ deletedCount });
  } catch (error) {
    if (error instanceof UserSelectionNotFoundError) {
      return NextResponse.json({ error: "নির্বাচিত user পাওয়া যায়নি; তালিকা refresh করুন।" }, { status: 404 });
    }
    if (error instanceof UserHasBookingHistoryError) {
      return NextResponse.json(
        { error: "Booking history থাকা user মুছতে পারবেন না; booking ও payment record অক্ষত রাখতে হবে।" },
        { status: 409 },
      );
    }
    if (error instanceof SupabaseAuthDeletionUnavailableError) {
      return NextResponse.json(
        { error: "Supabase Auth user মুছতে server-only SUPABASE_SERVICE_ROLE_KEY সেট করুন।" },
        { status: 503 },
      );
    }
    if (error instanceof SupabaseAuthDeletionFailedError) {
      return NextResponse.json(
        { error: "Supabase Auth account মুছতে পারেনি; কোনো local account delete করা হয়নি।" },
        { status: 502 },
      );
    }
    throw error;
  }
}
