export default function HotelCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="flex overflow-hidden rounded-xl bg-white shadow-card"
    >
      <div className="h-40 w-40 shrink-0 animate-pulse bg-gray-200 shadow-inner" />
      <div className="min-w-0 flex-1 space-y-3 p-4">
        <div className="h-5 w-3/4 animate-pulse rounded bg-gray-200 shadow-inner" />
        <div className="h-4 w-1/2 animate-pulse rounded bg-gray-200 shadow-inner" />
        <div className="h-6 w-1/3 animate-pulse rounded bg-gray-200 shadow-inner" />
      </div>
    </div>
  );
}
