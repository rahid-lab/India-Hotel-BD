"use client";

import { Suspense } from "react";
import { LoginForm } from "@/components/login-form";

export default function LoginPage() {
  return <Suspense fallback={<div className="container loading-box">লোড হচ্ছে…</div>}><LoginForm /></Suspense>;
}
