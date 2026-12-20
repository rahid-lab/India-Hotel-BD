type Brand = "bkash" | "nagad" | "rocket" | "google";

export function BrandIcon({ brand, size = 20 }: { brand: Brand; size?: number }) {
  if (brand === "google") {
    return (
      <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none">
        <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v2.95h3.87c2.27-2.09 3.57-5.17 3.57-8.59Z" />
        <path fill="#34A853" d="M12 24c3.24 0 5.96-1.08 7.95-2.93l-3.87-2.95c-1.08.72-2.46 1.15-4.08 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.04A12 12 0 0 0 12 24Z" />
        <path fill="#FBBC05" d="M5.27 14.31a7.2 7.2 0 0 1 0-4.62V6.65H1.27a12 12 0 0 0 0 10.7l4-3.04Z" />
        <path fill="#EA4335" d="M12 4.73c1.77 0 3.36.61 4.61 1.82l3.45-3.45C17.95 1.14 15.24 0 12 0A12 12 0 0 0 1.27 6.65l4 3.04C6.22 6.84 8.87 4.73 12 4.73Z" />
      </svg>
    );
  }

  const brandStyle = {
    bkash: { color: "#e2136e", letter: "b" },
    nagad: { color: "#f58220", letter: "N" },
    rocket: { color: "#8c3494", letter: "R" },
  }[brand];

  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24">
      <rect width="24" height="24" rx="7" fill={brandStyle.color} />
      <text
        x="12"
        y="17"
        fill="white"
        fontFamily="Arial, sans-serif"
        fontSize="16"
        fontWeight="700"
        textAnchor="middle"
      >
        {brandStyle.letter}
      </text>
    </svg>
  );
}
