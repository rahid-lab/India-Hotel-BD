"use client";

import { useEffect, type ReactNode } from "react";

type AdminRecordDetailsProps = {
  title: string;
  fields: Array<{ label: string; value: ReactNode }>;
  onClose: () => void;
};

export function AdminRecordDetails({ title, fields, onClose }: AdminRecordDetailsProps) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="modal-card admin-detail-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-detail-title"
      >
        <div className="modal-title">
          <h2 id="admin-detail-title">{title}</h2>
          <button className="modal-close" onClick={onClose} aria-label="বন্ধ করুন" autoFocus>×</button>
        </div>
        <dl className="admin-detail-grid">
          {fields.map(({ label, value }) => (
            <div className="admin-detail-field" key={label}>
              <dt>{label}</dt>
              <dd>{value ?? "—"}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
