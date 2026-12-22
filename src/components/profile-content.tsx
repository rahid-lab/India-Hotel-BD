"use client";

import Image from "next/image";
import {
  useEffect,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { parseApiResponse } from "@/lib/api-response";
import { isCloudinaryImageUrl } from "@/lib/cloudinary-image-url";

type UserProfile = {
  firstName: string;
  lastName: string;
  phone: string | null;
  email: string | null;
  address: string;
  avatarUrl: string | null;
  maskedNid: string | null;
  nidVerified: boolean;
};

type ProfileForm = {
  firstName: string;
  lastName: string;
  address: string;
  nid: string;
};

type PhotoUploadSignature = {
  signature: string;
  timestamp: number;
  folder: string;
  publicId: string;
  apiKey: string;
  cloudName: string;
};

function isPhotoUploadSignature(value: unknown): value is PhotoUploadSignature {
  return typeof value === "object" &&
    value !== null &&
    "signature" in value && typeof value.signature === "string" &&
    "timestamp" in value && typeof value.timestamp === "number" &&
    "folder" in value && typeof value.folder === "string" &&
    "publicId" in value && typeof value.publicId === "string" &&
    "apiKey" in value && typeof value.apiKey === "string" &&
    "cloudName" in value && typeof value.cloudName === "string";
}

function getUploadError(value: unknown, fallback: string) {
  if (
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof value.error === "object" &&
    value.error !== null &&
    "message" in value.error &&
    typeof value.error.message === "string"
  ) {
    return value.error.message;
  }
  return fallback;
}

export function ProfileContent() {
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [form, setForm] = useState<ProfileForm>({
    firstName: "",
    lastName: "",
    address: "",
    nid: "",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      try {
        const response = await fetch("/api/me/profile", { cache: "no-store" });
        if (response.status === 401) {
          router.replace("/login?next=%2Fprofile");
          return;
        }
        const result = await parseApiResponse<{
          user?: UserProfile;
          error?: string;
        }>(response, "প্রোফাইল সার্ভারের উত্তর বোঝা যায়নি।");
        if (!response.ok || !result.user) {
          throw new Error(result.error || "প্রোফাইল লোড করা যায়নি।");
        }
        if (active) {
          setProfile(result.user);
          setForm({
            firstName: result.user.firstName,
            lastName: result.user.lastName,
            address: result.user.address,
            nid: "",
          });
        }
      } catch (caught) {
        if (active) {
          setError(
            caught instanceof Error
              ? caught.message
              : "প্রোফাইল লোড করা যায়নি।",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadProfile();
    return () => {
      active = false;
    };
  }, [router]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");

    const payload: Omit<ProfileForm, "nid"> & { nid?: string } = {
      firstName: form.firstName,
      lastName: form.lastName,
      address: form.address,
    };
    if (form.nid.trim()) payload.nid = form.nid.trim();

    try {
      const response = await fetch("/api/me/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await parseApiResponse<{
        user?: UserProfile;
        error?: string;
      }>(response, "প্রোফাইল সংরক্ষণের উত্তর বোঝা যায়নি।");
      const savedProfile = result.user;
      if (!response.ok || !savedProfile) {
        throw new Error(result.error || "প্রোফাইল সংরক্ষণ করা যায়নি।");
      }

      setProfile(savedProfile);
      setForm((current) => ({
        ...current,
        firstName: savedProfile.firstName,
        lastName: savedProfile.lastName,
        address: savedProfile.address,
        nid: "",
      }));
      window.dispatchEvent(new Event("profile-updated"));
      router.refresh();
      toast.success("প্রোফাইল সংরক্ষণ হয়েছে");
    } catch (caught) {
      const message =
        caught instanceof Error
          ? caught.message
          : "প্রোফাইল সংরক্ষণ করা যায়নি।";
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  async function uploadPhoto(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const photo = input.files?.[0];
    if (!photo || !profile) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(photo.type)) {
      toast.error("JPG, PNG অথবা WebP ছবি নির্বাচন করুন।");
      input.value = "";
      return;
    }
    if (photo.size > 5 * 1024 * 1024) {
      toast.error("ছবির সাইজ সর্বোচ্চ 5 MB হতে পারবে।");
      input.value = "";
      return;
    }

    setUploadingPhoto(true);
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 30_000);
    try {
      const signatureResponse = await fetch("/api/me/profile/photo/signature", {
        method: "POST",
        signal: controller.signal,
      });
      const signatureData = await parseApiResponse<unknown>(
        signatureResponse,
        "ছবি আপলোডের অনুমতি পাওয়া যায়নি।",
      );
      if (!signatureResponse.ok) {
        throw new Error(getUploadError(signatureData, "ছবি আপলোডের অনুমতি পাওয়া যায়নি।"));
      }
      if (!isPhotoUploadSignature(signatureData)) {
        throw new Error("ছবি আপলোডের নিরাপদ সেটিং পাওয়া যায়নি।");
      }

      const uploadBody = new FormData();
      uploadBody.set("file", photo);
      uploadBody.set("api_key", signatureData.apiKey);
      uploadBody.set("timestamp", String(signatureData.timestamp));
      uploadBody.set("folder", signatureData.folder);
      uploadBody.set("public_id", signatureData.publicId);
      uploadBody.set("transformation", "c_thumb,g_face,h_256,w_256");
      uploadBody.set("overwrite", "true");
      uploadBody.set("invalidate", "true");
      uploadBody.set("signature", signatureData.signature);

      const cloudinaryResponse = await fetch(
        `https://api.cloudinary.com/v1_1/${encodeURIComponent(signatureData.cloudName)}/image/upload`,
        { method: "POST", body: uploadBody, signal: controller.signal },
      );
      const cloudinaryResult: unknown = await cloudinaryResponse.json().catch(() => null);
      if (!cloudinaryResponse.ok) {
        throw new Error(getUploadError(cloudinaryResult, "Cloudinary-তে ছবি আপলোড করা যায়নি।"));
      }
      if (
        typeof cloudinaryResult !== "object" ||
        cloudinaryResult === null ||
        !("secure_url" in cloudinaryResult) ||
        typeof cloudinaryResult.secure_url !== "string"
      ) {
        throw new Error("Cloudinary থেকে প্রোফাইল ছবির URL পাওয়া যায়নি।");
      }

      if (!isCloudinaryImageUrl(
        cloudinaryResult.secure_url,
        signatureData.cloudName,
        `${signatureData.folder}/${signatureData.publicId}`,
      )) {
        throw new Error("Cloudinary থেকে প্রোফাইল ছবির নিরাপদ URL পাওয়া যায়নি।");
      }
      const uploadedAvatarUrl = cloudinaryResult.secure_url;

      const response = await fetch("/api/me/profile/photo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          avatarUrl: uploadedAvatarUrl,
          publicId: signatureData.publicId,
        }),
        signal: controller.signal,
      });
      const result = await parseApiResponse<{
        avatarUrl?: string;
        error?: string;
      }>(response, "ছবি আপলোডের সার্ভার উত্তর বোঝা যায়নি।");
      const avatarUrl = result.avatarUrl;
      if (!response.ok || !avatarUrl) {
        throw new Error(result.error || "প্রোফাইল ছবি আপলোড করা যায়নি।");
      }

      setProfile((current) =>
        current ? { ...current, avatarUrl } : current,
      );
      window.dispatchEvent(new Event("profile-updated"));
      toast.success("প্রোফাইল ছবি আপডেট হয়েছে");
    } catch (caught) {
      const message =
        controller.signal.aborted
          ? "ছবি আপলোডে সময় বেশি লাগছে। নেটওয়ার্ক দেখে আবার চেষ্টা করুন।"
          : caught instanceof Error
          ? caught.message
          : "প্রোফাইল ছবি আপলোড করা যায়নি।";
      setError(message);
      toast.error(message);
    } finally {
      window.clearTimeout(timeout);
      setUploadingPhoto(false);
      input.value = "";
    }
  }

  if (loading) {
    return <div className="container loading-box">প্রোফাইল লোড হচ্ছে…</div>;
  }
  if (error && !profile) {
    return <div className="container empty-state profile-load-error">{error}</div>;
  }
  if (!profile) return null;

  return (
    <div className="container profile-page">
      <div className="dashboard-heading">
        <div>
          <span className="kicker">আপনার অ্যাকাউন্ট</span>
          <h1>আমার প্রোফাইল</h1>
          <p>ব্যক্তিগত তথ্য ও পরিচয় যাচাইয়ের অবস্থা দেখুন।</p>
        </div>
        <Link className="btn btn-outline" href="/dashboard">
          ড্যাশবোর্ডে ফিরুন
        </Link>
      </div>

      <motion.section
        className="profile-form-card"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
      >
        <div className="profile-section-heading">
          <div>
            <h2>ব্যক্তিগত তথ্য</h2>
            <p>নাম ও ঠিকানা আপডেট করুন। নিবন্ধিত মোবাইল নম্বর OTP দিয়ে সুরক্ষিত।</p>
          </div>
          <div className="profile-photo-uploader">
            {profile.avatarUrl ? (
              <Image
                src={profile.avatarUrl}
                alt={`${profile.firstName} এর প্রোফাইল ছবি`}
                width={72}
                height={72}
                className="profile-photo"
              />
            ) : (
              <div className="avatar" aria-hidden="true">
                {profile.firstName.slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="profile-photo-control">
              <input
                id="profile-photo"
                className="sr-only"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                aria-label="প্রোফাইল ছবি নির্বাচন করুন"
                disabled={uploadingPhoto}
                onChange={uploadPhoto}
              />
              <label className="btn btn-outline" htmlFor="profile-photo">
                {uploadingPhoto
                  ? "ছবি আপলোড হচ্ছে…"
                  : profile.avatarUrl
                    ? "ছবি পরিবর্তন"
                    : "ছবি যোগ করুন"}
              </label>
              <small>JPG, PNG বা WebP · সর্বোচ্চ 5 MB</small>
            </div>
          </div>
        </div>

        <form className="profile-form-grid" onSubmit={saveProfile}>
          <div className="field">
            <label htmlFor="profile-first-name">প্রথম নাম</label>
            <input
              id="profile-first-name"
              autoComplete="given-name"
              maxLength={50}
              required
              value={form.firstName}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  firstName: event.target.value,
                }))
              }
            />
          </div>
          <div className="field">
            <label htmlFor="profile-last-name">পদবি / শেষ নাম</label>
            <input
              id="profile-last-name"
              autoComplete="family-name"
              maxLength={80}
              value={form.lastName}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  lastName: event.target.value,
                }))
              }
            />
          </div>
          <div className="field">
            <label htmlFor="profile-phone">মোবাইল নম্বর</label>
            <input
              id="profile-phone"
              autoComplete="tel"
              readOnly
              value={profile.phone ?? ""}
            />
            <small>
              {profile.phone
                ? "মোবাইল নম্বর পরিবর্তনে OTP যাচাই প্রয়োজন।"
                : profile.email || "এই অ্যাকাউন্টে ফোন নম্বর যুক্ত নেই।"}
            </small>
          </div>
          <div className="field">
            <label htmlFor="profile-nid">জাতীয় পরিচয়পত্র (NID)</label>
            <input
              id="profile-nid"
              autoComplete="off"
              inputMode="numeric"
              maxLength={17}
              placeholder={
                profile.maskedNid
                  ? `সংরক্ষিত NID: ${profile.maskedNid}`
                  : "১০, ১৩ বা ১৭ সংখ্যার NID"
              }
              value={form.nid}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  nid: event.target.value.replace(/\D/g, "").slice(0, 17),
                }))
              }
            />
            <small>
              {profile.maskedNid
                ? "আগের NID রাখতে ফাঁকা রাখুন; পরিবর্তন করতে নতুন নম্বর লিখুন।"
                : "NID নম্বর এনক্রিপ্ট করে সংরক্ষণ করা হবে।"}
            </small>
          </div>
          <div className="field profile-field-full">
            <label htmlFor="profile-address">ঠিকানা</label>
            <textarea
              id="profile-address"
              autoComplete="street-address"
              maxLength={250}
              rows={3}
              placeholder="বাড়ি/সড়ক, এলাকা, শহর, জেলা"
              value={form.address}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  address: event.target.value,
                }))
              }
            />
          </div>

          <section className="verification-section profile-field-full" aria-label="ঐচ্ছিক পরিচয় তথ্য">
            <h3>ঐচ্ছিক পরিচয় তথ্য</h3>
            <div className="verification-grid">
              <div className="verification-card">
                <div>
                  <strong>NID</strong>
                  <span>{profile.maskedNid ?? "এখনো যোগ করা হয়নি"}</span>
                </div>
                <span
                  className={`status-pill${profile.nidVerified ? "" : " pending"}`}
                >
                  {profile.nidVerified
                    ? "যাচাইকৃত"
                    : profile.maskedNid
                      ? "যাচাই অপেক্ষমাণ"
                      : "যাচাই শুরু হয়নি"}
                </span>
              </div>
            </div>
            <p className="verification-note">
              NID যাচাইয়ের বাহ্যিক সেবা এখনো সংযুক্ত নেই। তাই NID যোগ করলে সেটি
              “যাচাই অপেক্ষমাণ” দেখাবে—যাচাই সম্পন্ন হয়েছে বলে দেখানো হবে না।
            </p>
          </section>

          {error && (
            <p className="error-text profile-field-full" role="alert">
              {error}
            </p>
          )}
          <div className="profile-form-actions profile-field-full">
            <button className="btn btn-primary" type="submit" disabled={saving}>
              {saving ? "সংরক্ষণ হচ্ছে…" : "পরিবর্তন সংরক্ষণ"}
            </button>
          </div>
        </form>
      </motion.section>
    </div>
  );
}
