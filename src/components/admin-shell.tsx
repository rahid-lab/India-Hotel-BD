"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BookOpenCheck, Building2, CircleDollarSign, LayoutDashboard, LogOut, Settings, Users, Warehouse } from "lucide-react";

const links = [
  { href: "/admin", label: "ড্যাশবোর্ড", Icon: LayoutDashboard },
  { href: "/admin/inventory", label: "ইনভেন্টরি", Icon: Warehouse },
  { href: "/admin/hotels", label: "হোটেল", Icon: Building2 },
  { href: "/admin/bookings", label: "বুকিং", Icon: BookOpenCheck },
  { href: "/admin/markups", label: "মূল্য সমন্বয়", Icon: CircleDollarSign },
  { href: "/admin/users", label: "ব্যবহারকারী", Icon: Users },
  { href: "/admin/settings", label: "সেটিংস", Icon: Settings },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/admin/login");
    router.refresh();
  }

  return (
    <div className="admin-layout">
      <aside className="admin-side">
        <Link className="brand" href="/admin"><span className="brand-mark">🏨</span><span>India Hotel BD<br /><small style={{ fontWeight: 400, opacity: .7 }}>অ্যাডমিন প্যানেল</small></span></Link>
        <nav aria-label="অ্যাডমিন নেভিগেশন">
          {links.map(({ href, label, Icon }) => (
            <Link
              className={pathname === href ? "active" : ""}
              href={href}
              key={href}
              aria-current={pathname === href ? "page" : undefined}
            ><Icon size={17} />{label}</Link>
          ))}
          <button className="btn btn-ghost" style={{ justifyContent: "flex-start", color: "#d5e4d9", marginTop: 16 }} onClick={logout}><LogOut size={16} /> লগআউট</button>
        </nav>
      </aside>
      <div className="admin-main">{children}</div>
    </div>
  );
}
