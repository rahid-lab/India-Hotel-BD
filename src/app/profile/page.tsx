import { redirect } from "next/navigation";
import { ProfileContent } from "@/components/profile-content";
import { getSession } from "@/lib/security";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const session = await getSession();
  if (!session || session.role !== "user") {
    redirect("/login?next=%2Fprofile");
  }

  return <ProfileContent />;
}
