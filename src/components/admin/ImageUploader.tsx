"use client";

import Image from "next/image";
import { ChangeEvent, DragEvent, useEffect, useMemo, useRef, useState } from "react";
import { HOTEL_IMAGE_PLACEHOLDER, shouldUnoptimizeImage } from "@/lib/hotel-images";

type UploadItem = {
  id: string;
  previewUrl: string;
  file?: File;
  url?: string;
  error?: string;
  status: "uploading" | "uploaded" | "failed";
};

type ImageUploaderProps = {
  onChange: (urls: string[], isUploading: boolean) => void;
  initialUrls?: string[];
};

const MAX_IMAGES = 10;
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

type CloudinaryUploadSignature = {
  signature: string;
  timestamp: number;
  folder: string;
  publicId: string;
  apiKey: string;
  cloudName: string;
};

function initialItems(urls: string[] = []): UploadItem[] {
  return urls.slice(0, MAX_IMAGES).map((url, index) => ({
    id: `initial-${index}`,
    previewUrl: url || HOTEL_IMAGE_PLACEHOLDER,
    url: url || HOTEL_IMAGE_PLACEHOLDER,
    status: "uploaded",
  }));
}

function responseError(data: unknown, fallback: string) {
  if (typeof data === "object" && data !== null && "error" in data && typeof data.error === "string") {
    return data.error;
  }
  if (
    typeof data === "object" &&
    data !== null &&
    "error" in data &&
    typeof data.error === "object" &&
    data.error !== null &&
    "message" in data.error &&
    typeof data.error.message === "string"
  ) {
    return data.error.message;
  }
  return fallback;
}

function isCloudinaryUploadSignature(value: unknown): value is CloudinaryUploadSignature {
  return typeof value === "object" &&
    value !== null &&
    "signature" in value && typeof value.signature === "string" &&
    "timestamp" in value && typeof value.timestamp === "number" &&
    "folder" in value && typeof value.folder === "string" &&
    "publicId" in value && typeof value.publicId === "string" &&
    "apiKey" in value && typeof value.apiKey === "string" &&
    "cloudName" in value && typeof value.cloudName === "string";
}

async function uploadImage(file: File) {
  const signatureResponse = await fetch("/api/upload/signature", { method: "POST" });
  const signatureData: unknown = await signatureResponse.json().catch(() => null);
  if (!signatureResponse.ok) {
    throw new Error(responseError(signatureData, "ছবি আপলোডের অনুমতি পাওয়া যায়নি।"));
  }
  if (!isCloudinaryUploadSignature(signatureData)) {
    throw new Error("ছবি আপলোডের নিরাপদ সেটিং পাওয়া যায়নি।");
  }

  const formData = new FormData();
  formData.set("file", file);
  formData.set("api_key", signatureData.apiKey);
  formData.set("timestamp", String(signatureData.timestamp));
  formData.set("folder", signatureData.folder);
  formData.set("public_id", signatureData.publicId);
  formData.set("signature", signatureData.signature);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(signatureData.cloudName)}/image/upload`,
    { method: "POST", body: formData },
  );
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(responseError(data, "Cloudinary-তে ছবি আপলোড করা যায়নি।"));
  }
  if (
    typeof data !== "object" ||
    data === null ||
    !("secure_url" in data) ||
    typeof data.secure_url !== "string"
  ) {
    throw new Error("Cloudinary থেকে ছবির URL পাওয়া যায়নি।");
  }

  let uploadedUrl: URL;
  try {
    uploadedUrl = new URL(data.secure_url);
  } catch {
    throw new Error("Cloudinary থেকে ছবির নিরাপদ URL পাওয়া যায়নি।");
  }
  if (
    uploadedUrl.protocol !== "https:" ||
    uploadedUrl.hostname !== "res.cloudinary.com" ||
    !uploadedUrl.pathname.startsWith(`/${signatureData.cloudName}/image/upload/`)
  ) {
    throw new Error("Cloudinary থেকে ছবির নিরাপদ URL পাওয়া যায়নি।");
  }
  return uploadedUrl.toString();
}

export function ImageUploader({ onChange, initialUrls }: ImageUploaderProps) {
  const [items, setItems] = useState<UploadItem[]>(() => initialItems(initialUrls));
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const onChangeRef = useRef(onChange);
  const objectUrls = useRef(new Set<string>());
  const uploadedUrls = useMemo(
    () => items.flatMap((item) => item.status === "uploaded" && item.url ? [item.url] : []),
    [items],
  );
  const isUploading = items.some((item) => item.status === "uploading");

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    onChangeRef.current(uploadedUrls, isUploading);
  }, [uploadedUrls, isUploading]);

  useEffect(() => () => {
    objectUrls.current.forEach((url) => URL.revokeObjectURL(url));
    objectUrls.current.clear();
  }, []);

  function revokePreview(url: string) {
    if (objectUrls.current.delete(url)) URL.revokeObjectURL(url);
  }

  async function uploadItems(itemsToUpload: UploadItem[]) {
    const ids = new Set(itemsToUpload.map((item) => item.id));
    setItems((current) =>
      current.map((item) => ids.has(item.id) ? { ...item, error: undefined, status: "uploading" } : item),
    );

    const results = await Promise.allSettled(itemsToUpload.map((item) =>
      item.file
        ? uploadImage(item.file)
        : Promise.reject(new Error("আবার আপলোড করার জন্য ছবিটি নির্বাচন করুন।")),
    ));
    const resultById = new Map(itemsToUpload.map((item, index) => {
      const result = results[index];
      if (result.status === "fulfilled") revokePreview(item.previewUrl);
      return [item.id, result] as const;
    }));
    const firstFailure = results.find(
      (result): result is PromiseRejectedResult => result.status === "rejected",
    );

    setItems((current) => current.map((item) => {
      const result = resultById.get(item.id);
      if (!result) return item;
      return result.status === "fulfilled"
        ? { ...item, url: result.value, error: undefined, status: "uploaded" }
        : {
            ...item,
            error: result.reason instanceof Error
              ? result.reason.message
              : "ছবি আপলোড করা যায়নি।",
            status: "failed",
          };
    }));
    setError(
      firstFailure
        ? firstFailure.reason instanceof Error
          ? firstFailure.reason.message
          : "ছবি আপলোড করা যায়নি।"
        : "",
    );
  }

  function addFiles(files: File[]) {
    const accepted = files.filter((file) =>
      ALLOWED_IMAGE_TYPES.has(file.type.toLowerCase()) && file.size <= MAX_FILE_SIZE,
    );
    const messages: string[] = [];
    if (accepted.length !== files.length) {
      messages.push("শুধু JPG, PNG অথবা WebP ছবি এবং সর্বোচ্চ ৫ MB-এর ফাইল নির্বাচন করুন।");
    }
    if (items.length + accepted.length > MAX_IMAGES) {
      setError("সর্বোচ্চ ১০টি ছবি যোগ করা যাবে।");
      return;
    }
    if (accepted.length === 0) {
      setError(messages.join(" ") || "একটি ছবি নির্বাচন করুন।");
      return;
    }

    setError(messages.join(" "));
    const additions = accepted.map((file): UploadItem => {
      const previewUrl = URL.createObjectURL(file);
      objectUrls.current.add(previewUrl);
      return {
        id: crypto.randomUUID(),
        previewUrl,
        file,
        status: "uploading",
      };
    });
    setItems((current) => [...current, ...additions]);
    void uploadItems(additions);
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    if (files.length > 0) addFiles(files);
    event.currentTarget.value = "";
  }

  function handleDrop(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault();
    addFiles(Array.from(event.dataTransfer.files));
  }

  function removeItem(item: UploadItem) {
    revokePreview(item.previewUrl);
    setItems((current) => current.filter((candidate) => candidate.id !== item.id));
  }

  return (
    <div className="image-uploader">
      <input
        ref={inputRef}
        className="image-uploader-input"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        onChange={handleInputChange}
      />
      <button
        className="image-uploader-dropzone"
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(event) => event.preventDefault()}
        onDrop={handleDrop}
      >
        📷 ছবি টেনে এনে ছাড়ুন বা ক্লিক করুন
        <small>JPG, PNG বা WebP · সর্বোচ্চ ১০টি ছবি · প্রতিটি ৫ MB পর্যন্ত</small>
      </button>
      {error && <p className="error-text" role="alert">{error}</p>}
      {items.length > 0 && (
        <div className="image-uploader-grid">
          {items.map((item, index) => {
            const imageUrl = item.status === "uploaded" ? item.url || item.previewUrl : item.previewUrl;
            return (
              <div className="image-uploader-thumbnail" key={item.id}>
                <Image
                  src={imageUrl}
                  alt={`হোটেলের ছবি ${index + 1}`}
                  fill
                  sizes="(max-width: 600px) 40vw, 150px"
                  unoptimized={shouldUnoptimizeImage(imageUrl)}
                  style={{ objectFit: "cover" }}
                />
                {item.status === "uploading" && (
                  <div className="image-uploader-progress" role="status" aria-label="ছবি আপলোড হচ্ছে">
                    <span className="image-uploader-spinner" />
                  </div>
                )}
                {item.status === "uploaded" && <span className="image-uploader-badge uploaded">✅ আপলোড সম্পন্ন</span>}
                {item.status === "failed" && (
                  <div className="image-uploader-failed">
                    <span>❌ আপলোড ব্যর্থ</span>
                    <button type="button" onClick={() => void uploadItems([item])}>আবার চেষ্টা করুন</button>
                  </div>
                )}
                <button
                  className="image-uploader-remove"
                  type="button"
                  aria-label={`ছবি ${index + 1} সরান`}
                  onClick={() => removeItem(item)}
                >
                  ×
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
