import { getSession } from "@/lib/security";

export async function isAdmin() {
  const session = await getSession();
  return session?.role === "admin";
}
