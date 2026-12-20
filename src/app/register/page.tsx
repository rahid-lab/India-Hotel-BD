import { Suspense } from "react";
import { LoginForm } from "@/components/login-form";

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="container loading-box">লোড হচ্ছে…</div>}>
      <LoginForm mode="register" />
    </Suspense>
  );
}
