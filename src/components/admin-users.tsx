"use client";

import { useEffect, useState } from "react";
import { AdminRecordDetails } from "@/components/admin/RecordDetails";
import { readAdminResponse } from "@/lib/admin-response";
import {
  isUserDeletable,
  MAX_BULK_USER_DELETIONS,
} from "@/lib/user-deletion";

type AdminUser = {
  id: string;
  name: string;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  passportVerified: boolean;
  nidVerified: boolean;
  bookingCount: number;
  createdAt: string;
};

export function AdminUsers() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [viewingUser, setViewingUser] = useState<AdminUser | null>(null);
  const deletableUsers = users
    .filter((user) => isUserDeletable(user.bookingCount))
    .slice(0, MAX_BULK_USER_DELETIONS);
  const selectedSet = new Set(selectedIds);
  const allDeletableSelected = deletableUsers.length > 0 &&
    deletableUsers.every((user) => selectedSet.has(user.id));

  useEffect(() => {
    fetch("/api/admin/users")
      .then((response) =>
        readAdminResponse<{ users: AdminUser[] }>(response, "ব্যবহারকারীর তথ্য লোড হয়নি।"),
      )
      .then((data) => setUsers(data.users))
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "ব্যবহারকারীর তথ্য লোড হয়নি।"))
      .finally(() => setLoading(false));
  }, []);

  function toggleUserSelection(id: string, checked: boolean) {
    setSelectedIds((current) => {
      if (checked) return current.includes(id) ? current : [...current, id];
      return current.filter((selectedId) => selectedId !== id);
    });
  }

  function toggleAllDeletableUsers(checked: boolean) {
    setSelectedIds(checked ? deletableUsers.map((user) => user.id) : []);
  }

  async function deleteSelectedUsers() {
    if (!selectedIds.length) return;
    if (!window.confirm(
      `${selectedIds.length}টি নির্বাচিত ব্যবহারকারীর অ্যাকাউন্ট স্থায়ীভাবে মুছে যাবে। যাদের বুকিংয়ের ইতিহাস আছে, তাদের মুছবে না। চালিয়ে যাবেন?`,
    )) return;
    setDeleting(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch("/api/admin/users/bulk-delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedIds }),
      });
      const data = await readAdminResponse<{ deletedCount: number }>(response, "ব্যবহারকারী মুছতে পারেনি।");
      const deletedIds = new Set(selectedIds);
      setUsers((current) => current.filter((user) => !deletedIds.has(user.id)));
      setSelectedIds([]);
      setSuccess(`${data.deletedCount} জন ব্যবহারকারী মুছে ফেলা হয়েছে।`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "ব্যবহারকারী মুছতে পারেনি।");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <div className="admin-title"><div><h1>ব্যবহারকারী</h1><p>অ্যাকাউন্ট ও বুকিং কার্যকলাপ।</p></div></div>
      {error && <div className="notice" role="alert" style={{ marginBottom: 15 }}>{error}</div>}
      {success && <div className="notice" role="status" style={{ marginBottom: 15 }}>{success}</div>}
      {loading ? <div className="admin-card">ব্যবহারকারীর তথ্য লোড হচ্ছে…</div> : users.length ? (
        <div className="admin-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
            <span className="hotel-location">
              নির্বাচিত: {selectedIds.length} · বুকিং নেই এমন ব্যবহারকারী মুছতে পারবেন; একবারে সর্বোচ্চ {MAX_BULK_USER_DELETIONS} জন।
            </span>
            <button
              className="btn btn-outline"
              onClick={() => void deleteSelectedUsers()}
              disabled={!selectedIds.length || deleting}
            >{deleting ? "মুছছে…" : `নির্বাচিতগুলো মুছুন (${selectedIds.length})`}</button>
          </div>
          <div className="table-wrap">
            <table className="booking-table">
              <thead><tr>
                <th><input
                  type="checkbox"
                  aria-label="বুকিং নেই এমন সব ব্যবহারকারী নির্বাচন করুন"
                  checked={allDeletableSelected}
                  onChange={(event) => toggleAllDeletableUsers(event.target.checked)}
                  disabled={!deletableUsers.length || deleting}
                /></th>
                <th>নাম</th><th>যোগাযোগ</th><th>বুকিং</th><th>যোগদান</th>
              </tr></thead>
              <tbody>{users.map((user) => {
                const canDelete = isUserDeletable(user.bookingCount);
                return (
                  <tr key={user.id}>
                    <td><input
                      type="checkbox"
                      aria-label={`${user.name} নির্বাচন করুন`}
                      checked={selectedSet.has(user.id)}
                      onChange={(event) => toggleUserSelection(user.id, event.target.checked)}
                      disabled={!canDelete || deleting || (!selectedSet.has(user.id) && selectedIds.length >= MAX_BULK_USER_DELETIONS)}
                      title={canDelete ? "এই ব্যবহারকারী মুছতে পারবেন" : "বুকিংয়ের ইতিহাস থাকা ব্যবহারকারী মুছতে পারবেন না"}
                    /></td>
                    <td><strong>{user.name}</strong><br /><button
                      className="small-btn"
                      aria-label={`${user.name} ব্যবহারকারীর বিস্তারিত দেখুন`}
                      onClick={() => setViewingUser(user)}
                    >বিস্তারিত দেখুন</button></td><td>{user.phone ?? user.email ?? "—"}</td>
                    <td>{user.bookingCount}</td><td>{new Date(user.createdAt).toLocaleDateString("bn-BD")}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        </div>
      ) : <div className="admin-card">কোনো ব্যবহারকারী নেই।</div>}
      {viewingUser && (
        <AdminRecordDetails
          title={`ব্যবহারকারীর বিস্তারিত · ${viewingUser.name}`}
          onClose={() => setViewingUser(null)}
          fields={[
            { label: "ব্যবহারকারী আইডি", value: viewingUser.id },
            { label: "নাম", value: viewingUser.name },
            { label: "প্রথম নাম", value: viewingUser.firstName },
            { label: "শেষ নাম", value: viewingUser.lastName },
            { label: "ফোন", value: viewingUser.phone },
            { label: "ইমেইল", value: viewingUser.email },
            { label: "ঠিকানা", value: viewingUser.address },
            { label: "মোট বুকিং", value: viewingUser.bookingCount },
            { label: "যোগদানের সময়", value: new Intl.DateTimeFormat("bn-BD", { dateStyle: "medium", timeStyle: "short" }).format(new Date(viewingUser.createdAt)) },
            { label: "পাসপোর্ট যাচাই", value: viewingUser.passportVerified ? "যাচাইকৃত" : "যাচাই হয়নি" },
            { label: "জাতীয় পরিচয়পত্র যাচাই", value: viewingUser.nidVerified ? "যাচাইকৃত" : "যাচাই হয়নি" },
          ]}
        />
      )}
    </>
  );
}
