"use client";

import { Toaster as SonnerToaster } from "sonner";

export function Toaster() {
  return (
    <SonnerToaster
      position="top-right"
      duration={4000}
      richColors
      closeButton
      toastOptions={{
        classNames: {
          toast: "shadow-card-elevated rounded-xl border border-gray-100",
          title: "font-semibold",
          description: "text-gray-600",
        },
      }}
    />
  );
}
