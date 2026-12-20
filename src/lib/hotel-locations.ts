export type HotelLocation = {
  state: string;
  district: string;
  city: string;
};

export function uniqueLocations(values: string[]) {
  const locations = new Map<string, string>();
  for (const value of values) {
    const trimmed = value.trim();
    if (trimmed && !locations.has(trimmed.toLocaleLowerCase())) {
      locations.set(trimmed.toLocaleLowerCase(), trimmed);
    }
  }
  return [...locations.values()].sort((a, b) => a.localeCompare(b));
}
