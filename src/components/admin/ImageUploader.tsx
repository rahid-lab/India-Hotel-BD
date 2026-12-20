"use client";

import Image from "next/image";
import { ChangeEvent, DragEvent, useEffect, useMemo, useRef, useState } from "react";
import { HOTEL_IMAGE_PLACEHOLDER, shouldUnoptimizeImage } from "@/lib/hotel-images";

type UploadItem = {
  id: string;
  previewUrl: string;
  file?: File;
  url?: string;
  status: "uploading" | "uploaded" | "failed";
};

type ImageUploaderProps = {
  onChange: (urls: string[]) => void;
  initialUrls?: string[];
};

const MAX_IMAGES = 10;
const MAX_FILE_SIZE = 5 * 1024 * 1024;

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
  return fallback;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string" && item.length > 0);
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

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    onChangeRef.current(uploadedUrls);
  }, [uploadedUrls]);

  useEffect(() => () => {
    objectUrls.current.forEach((url) => URL.revokeObjectURL(url));
    objectUrls.current.clear();
  }, []);

  function revokePreview(url: string) {
    if (objectUrls.current.delete(url)) URL.revokeObjectURL(url);
  }

  async function uploadItems(itemsToUpload: UploadItem[]) {
    const formData = new FormData();
    itemsToUpload.forEach((item) => {
      if (item.file) formData.append("files", item.file);
    });
    const ids = new Set(itemsToUpload.map((item) => item.id));
    setItems((current) =>
      current.map((item) => ids.has(item.id) ? { ...item, status: "uploading" } : item),
    );

    try {
      const response = await fetch("/api/upload", { method: "POST", body: formData });
      const data: unknown = await response.json().catch(() => null);
      if (!response.ok) throw new Error(responseError(data, "ছবি আপলোড করা যায়নি।"));
      if (
        typeof data !== "object" ||
        data === null ||
        !("urls" in data) ||
        !isStringArray(data.urls) ||
        data.urls.length !== itemsToUpload.length
      ) {
        throw new Error("Cloudinary থেকে ছবির URL পাওয়া যায়নি।");
      }

      const urls = data.urls;
      itemsToUpload.forEach((item) => revokePreview(item.previewUrl));
      setItems((current) => current.map((item) => {
        const index = itemsToUpload.findIndex((upload) => upload.id === item.id);
        return index === -1
          ? item
          : { ...item, url: urls[index], status: "uploaded" };
      }));
      setError("");
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "ছবি আপলোড করা যায়নি।";
      setItems((current) => current.map((item) =>
        ids.has(item.id) ? { ...item, status: "failed" } : item,
      ));
      setError(message);
    }
  }

  function addFiles(files: File[]) {
    const accepted = files.filter((file) => file.type.startsWith("image/") && file.size <= MAX_FILE_SIZE);
    const messages: string[] = [];
    if (accepted.length !== files.length) {
      messages.push("শুধু ছবি এবং সর্বোচ্চ ৫ MB-এর ফাইল নির্বাচন করুন।");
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
        accept="image/*"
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
        <small>সর্বোচ্চ ১০টি ছবি · প্রতিটি ৫ MB পর্যন্ত</small>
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
