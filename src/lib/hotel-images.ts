export const HOTEL_IMAGE_PLACEHOLDER = "/placeholder.svg";

export function parseHotelImages(serializedImages: string, legacyImage: string): string[] {
  try {
    const parsed: unknown = JSON.parse(serializedImages);
    if (Array.isArray(parsed)) {
      const images = parsed.filter(
        (value): value is string => typeof value === "string" && value.trim().length > 0,
      );
      if (images.length > 0) return images;
    }
  } catch (error) {
    console.error("Could not parse hotel image list:", error);
  }

  return legacyImage.trim() ? [legacyImage.trim()] : [HOTEL_IMAGE_PLACEHOLDER];
}

export function shouldUnoptimizeImage(src: string) {
  if (src.startsWith("/")) return false;
  try {
    const hostname = new URL(src).hostname;
    return hostname !== "res.cloudinary.com" && hostname !== "images.unsplash.com";
  } catch {
    return true;
  }
}
