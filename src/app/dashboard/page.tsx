"use client";

import { Suspense } from "react";
import { DashboardContent } from "@/components/dashboard-content";

export default function DashboardPage() {
  return <Suspense fallback={<div className="container loading-box">ড্যাশবোর্ড লোড হচ্ছে…</div>}><DashboardContent /></Suspense>;
}
