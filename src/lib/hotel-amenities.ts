const amenityLabels: Record<string, string> = {
  air_conditioning: "শীতাতপ নিয়ন্ত্রণ",
  breakfast: "সকালের নাশতা",
  free_parking: "পার্কিং",
  free_wifi: "ওয়াই-ফাই",
  gym: "জিম",
  parking: "পার্কিং",
  parking_free: "পার্কিং",
  pool: "সুইমিং পুল",
  restaurant: "রেস্তোরাঁ",
  spa: "স্পা",
  wi_fi: "ওয়াই-ফাই",
  wifi: "ওয়াই-ফাই",
};

export function getAmenityLabel(amenity: string) {
  const key = amenity
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return amenityLabels[key] ?? amenity;
}
