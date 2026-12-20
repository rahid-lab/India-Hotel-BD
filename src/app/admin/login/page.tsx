"use client";

import { Suspense } from "react";
import { AdminLogin } from "@/components/admin-login";

export default function AdminLoginPage() {
  return <Suspense fallback={<div className="container loading-box">লোড হচ্ছে…</div>}><AdminLogin /></Suspense>;
}
