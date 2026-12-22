const ALLOWED_IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp"] as const;

export function isCloudinaryImageUrl(
  value: string,
  cloudName: string,
  publicId: string,
) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }

  if (
    url.protocol !== "https:" ||
    url.hostname !== "res.cloudinary.com" ||
    url.port ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !url.pathname.startsWith(`/${cloudName}/image/upload/`)
  ) {
    return false;
  }

  const assetPath = `/${publicId}`;
  return url.pathname.endsWith(assetPath) ||
    ALLOWED_IMAGE_EXTENSIONS.some((extension) =>
      url.pathname.endsWith(`${assetPath}${extension}`),
    );
}
