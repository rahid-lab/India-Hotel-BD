"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { HotelCard, HotelCardData } from "@/components/hotel-card";
import { getAmenityLabel } from "@/lib/hotel-amenities";
import HotelCardSkeleton from "@/components/ui/HotelCardSkeleton";
import { uniqueLocations } from "@/lib/hotel-locations";
import type { HotelLocation } from "@/lib/hotel-locations";

const HOTEL_PAGE_SIZE = 12;

function formatLocalDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function dateValue(offset: number) {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + offset);
  return formatLocalDate(date);
}

function followingDate(value: string) {
  const date = new Date(`${value}T00:00:00`);
  date.setDate(date.getDate() + 1);
  return formatLocalDate(date);
}

export function HotelResults() {
  const searchParams = useSearchParams();
  const initialCity = searchParams.get("city") || "";
  const initialState = searchParams.get("state") || "";
  const initialDistrict = searchParams.get("district") || "";
  const initialCheckIn = searchParams.get("checkIn") || "";
  const initialCheckOut = searchParams.get("checkOut") || "";
  const initialSource = searchParams.get("source") === "custom" ? "custom" : "";
  const initialGuests = searchParams.get("guests") || "2";
  const initialStay = { checkIn: initialCheckIn, checkOut: initialCheckOut };
  const stayKey = JSON.stringify(initialStay);
  const initialLocations = {
    city: initialCity,
    state: initialState,
    district: initialDistrict,
  };
  const locationsKey = JSON.stringify(initialLocations);
  const [draftLocationState, setDraftLocationState] = useState({
    key: locationsKey,
    value: initialLocations,
  });
  const [activeLocationState, setActiveLocationState] = useState({
    key: locationsKey,
    value: initialLocations,
  });
  const [draftStayState, setDraftStayState] = useState({
    key: stayKey,
    value: initialStay,
  });
  const [activeStayState, setActiveStayState] = useState({
    key: stayKey,
    value: initialStay,
  });
  const [filterError, setFilterError] = useState("");
  const locationInputs = draftLocationState.key === locationsKey
    ? draftLocationState.value
    : initialLocations;
  const locationFilters = activeLocationState.key === locationsKey
    ? activeLocationState.value
    : initialLocations;
  const stayInputs = draftStayState.key === stayKey ? draftStayState.value : initialStay;
  const stayFilters = activeStayState.key === stayKey ? activeStayState.value : initialStay;
  const [resultState, setResultState] = useState<{
    query: string;
    loading: boolean;
    hotels: HotelCardData[];
    total: number;
    error: string;
    warning: string;
  }>({ query: "", loading: true, hotels: [], total: 0, error: "", warning: "" });
  const [availableLocations, setAvailableLocations] = useState<HotelLocation[]>([]);
  const [locationsLoading, setLocationsLoading] = useState(true);
  const [locationsError, setLocationsError] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState("");
  const [stars, setStars] = useState(0);
  const [amenity, setAmenity] = useState("");
  const [sort, setSort] = useState("popular");

  function updateLocationInput(key: keyof typeof initialLocations, value: string) {
    const nextLocations = { ...locationInputs, [key]: value };
    if (key === "state") {
      nextLocations.district = "";
      nextLocations.city = "";
    } else if (key === "district") {
      nextLocations.city = "";
    }
    setDraftLocationState({
      key: locationsKey,
      value: nextLocations,
    });
  }

  function applyLocationFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { checkIn, checkOut } = stayInputs;
    if (Boolean(checkIn) !== Boolean(checkOut) || (checkIn && checkOut && checkOut <= checkIn)) {
      setFilterError("সরাসরি হোটেল খুঁজতে সঠিক চেক-ইন ও চেক-আউটের তারিখ দুটোই দিন।");
      return;
    }
    if (
      checkIn &&
      !locationInputs.city.trim() &&
      !locationInputs.district.trim() &&
      !locationInputs.state.trim()
    ) {
      setFilterError("StayAPI-তে খুঁজতে একটি শহর, জেলা অথবা রাজ্য নির্বাচন করুন।");
      return;
    }
    setFilterError("");
    setActiveLocationState({
      key: locationsKey,
      value: {
        city: locationInputs.city.trim(),
        state: locationInputs.state.trim(),
        district: locationInputs.district.trim(),
      },
    });
    setActiveStayState({ key: stayKey, value: stayInputs });
  }

  function updateCheckIn(value: string) {
    setDraftStayState({
      key: stayKey,
      value: {
        checkIn: value,
        checkOut: value && stayInputs.checkOut <= value
          ? followingDate(value)
          : stayInputs.checkOut,
      },
    });
  }

  function resetFilters() {
    const resetLocations = { city: initialCity, state: "", district: "" };
    setDraftLocationState({ key: locationsKey, value: resetLocations });
    setActiveLocationState({ key: locationsKey, value: resetLocations });
    setDraftStayState({ key: stayKey, value: initialStay });
    setActiveStayState({ key: stayKey, value: initialStay });
    setFilterError("");
    setStars(0);
    setAmenity("");
  }

  const stateOptions = uniqueLocations([
    ...availableLocations.map((location) => location.state),
    locationInputs.state,
  ]);
  const districtOptions = uniqueLocations([
    ...availableLocations
      .filter((location) => !locationInputs.state || location.state === locationInputs.state)
      .map((location) => location.district),
    locationInputs.district,
  ]);
  const cityOptions = uniqueLocations([
    ...availableLocations
      .filter((location) =>
        (!locationInputs.state || location.state === locationInputs.state) &&
        (!locationInputs.district || location.district === locationInputs.district),
      )
      .map((location) => location.city),
    locationInputs.city,
  ]);

  const query = useMemo(() => {
    const query = new URLSearchParams({ sort });
    query.set("limit", String(HOTEL_PAGE_SIZE));
    if (initialSource) query.set("source", initialSource);
    if (locationFilters.city) query.set("city", locationFilters.city);
    if (locationFilters.state) query.set("state", locationFilters.state);
    if (locationFilters.district) query.set("district", locationFilters.district);
    if (stayFilters.checkIn) query.set("checkIn", stayFilters.checkIn);
    if (stayFilters.checkOut) query.set("checkOut", stayFilters.checkOut);
    if (initialGuests) query.set("guests", initialGuests);
    if (stars) query.set("stars", String(stars));
    if (amenity) query.set("amenity", amenity);
    return query.toString();
  }, [
    amenity,
    initialGuests,
    initialSource,
    locationFilters.city,
    locationFilters.district,
    locationFilters.state,
    sort,
    stayFilters.checkIn,
    stayFilters.checkOut,
    stars,
  ]);

  useEffect(() => {
    let active = true;
    fetch("/api/hotels/locations")
      .then(async (response) => {
        const data: { error?: string; locations?: HotelLocation[] } | null =
          await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(data?.error || `অবস্থানের তালিকা লোড হয়নি। (HTTP ${response.status})`);
        }
        if (!Array.isArray(data?.locations)) {
          throw new Error("সার্ভার থেকে অবস্থানের সঠিক তালিকা পাওয়া যায়নি।");
        }
        return data.locations;
      })
      .then((items) => {
        if (active) {
          setAvailableLocations(items);
          setLocationsError("");
        }
      })
      .catch((caught: unknown) => {
        if (active) {
          setLocationsError(caught instanceof Error ? caught.message : "অবস্থানের তালিকা লোড হয়নি।");
        }
      })
      .finally(() => { if (active) setLocationsLoading(false); });
    return () => { active = false; };
  }, []);

  const currentResults = resultState.query === query ? resultState : null;
  const hotels = currentResults?.hotels || [];
  const total = currentResults?.total || 0;
  const loading = !currentResults || currentResults.loading;
  const error = currentResults?.error || "";
  const warning = currentResults?.warning || "";

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    fetch(`/api/hotels?${query}`, { signal: controller.signal })
      .then(async (response) => {
        const data: { error?: string; hotels?: HotelCardData[]; total?: number; warning?: string } | null =
          await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(data?.error || `হোটেল লোড করা যায়নি। (HTTP ${response.status})`);
        }
        if (
          !data ||
          !Array.isArray(data.hotels) ||
          typeof data.total !== "number" ||
          !Number.isInteger(data.total)
        ) {
          throw new Error("সার্ভার থেকে হোটেলের সঠিক তালিকা পাওয়া যায়নি।");
        }
        return { hotels: data.hotels, total: data.total, warning: data.warning || "" };
      })
      .then(({ hotels: items, total: resultTotal, warning: resultWarning }) => {
        if (active) {
          setResultState({
            query,
            loading: false,
            hotels: items,
            total: resultTotal,
            error: "",
            warning: resultWarning,
          });
          setMoreError("");
        }
      })
      .catch((caught: unknown) => {
        if (active && !controller.signal.aborted) {
          setResultState({
            query,
            loading: false,
            hotels: [],
            total: 0,
            error: caught instanceof Error ? caught.message : "হোটেল লোড করা যায়নি।",
            warning: "",
          });
        }
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [query]);

  const title = useMemo(
    () => locationFilters.city ? `${locationFilters.city} শহরের হোটেল` : "সব হোটেল",
    [locationFilters.city],
  );

  async function loadMoreHotels() {
    if (!currentResults || loadingMore || hotels.length >= total) return;
    setLoadingMore(true);
    setMoreError("");

    try {
      const nextQuery = new URLSearchParams(query);
      nextQuery.set("offset", String(hotels.length));
      const response = await fetch(`/api/hotels?${nextQuery}`);
      const data: { error?: string; hotels?: HotelCardData[]; total?: number; warning?: string } | null =
        await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error || `হোটেল লোড করা যায়নি। (HTTP ${response.status})`);
      }
      if (
        !data ||
        !Array.isArray(data.hotels) ||
        typeof data.total !== "number" ||
        !Number.isInteger(data.total)
      ) {
        throw new Error("সার্ভার থেকে হোটেলের সঠিক তালিকা পাওয়া যায়নি।");
      }
      const pageHotels = data.hotels;
      const pageTotal = data.total;
      setResultState((current) => current.query === query
        ? {
            ...current,
            hotels: [...current.hotels, ...pageHotels],
            total: pageTotal,
            warning: current.warning || data.warning || "",
          }
        : current);
    } catch (caught) {
      setMoreError(caught instanceof Error ? caught.message : "আরও হোটেল লোড করা যায়নি।");
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <>
      <div className="page-head container">
        <div className="breadcrumbs"><Link href="/">হোম</Link><span>›</span><span>হোটেল</span></div>
        <h1>{title}</h1>
        <p>পছন্দের থাকার জায়গাটি বেছে নিন—সব দাম প্রতি রাতের।</p>
      </div>
      <section className="container results-layout">
        <aside className="filter-panel">
          <h2>⌕&nbsp; ফিল্টার</h2>
          <form className="filter-group" onSubmit={applyLocationFilters}>
            <h3>📍 অবস্থান</h3>
            <div className="field">
              <label htmlFor="filter-state">রাজ্য</label>
              <select
                id="filter-state"
                value={locationInputs.state}
                disabled={locationsLoading}
                onChange={(event) => updateLocationInput("state", event.target.value)}
              >
                <option value="">সব রাজ্য</option>
                {stateOptions.map((state) => <option key={state} value={state}>{state}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="filter-district">জেলা</label>
              <select
                id="filter-district"
                value={locationInputs.district}
                disabled={locationsLoading}
                onChange={(event) => updateLocationInput("district", event.target.value)}
              >
                <option value="">সব জেলা</option>
                {districtOptions.map((district) => <option key={district} value={district}>{district}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="filter-city">শহর</label>
              <select
                id="filter-city"
                value={locationInputs.city}
                disabled={locationsLoading}
                onChange={(event) => updateLocationInput("city", event.target.value)}
              >
                <option value="">সব শহর</option>
                {cityOptions.map((city) => <option key={city} value={city}>{city}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="filter-check-in">চেক-ইন (তারিখভিত্তিক খোঁজ)</label>
              <input
                id="filter-check-in"
                type="date"
                min={dateValue(0)}
                value={stayInputs.checkIn}
                onChange={(event) => updateCheckIn(event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="filter-check-out">চেক-আউট</label>
              <input
                id="filter-check-out"
                type="date"
                min={stayInputs.checkIn ? followingDate(stayInputs.checkIn) : dateValue(1)}
                value={stayInputs.checkOut}
                onChange={(event) => setDraftStayState({
                  key: stayKey,
                  value: { ...stayInputs, checkOut: event.target.value },
                })}
              />
            </div>
            {filterError && <p className="error-text" role="alert">{filterError}</p>}
            {locationsError && <p className="error-text" role="alert">{locationsError}</p>}
            <p className="hotel-location">StayAPI-তে হোটেল ও তারিখভিত্তিক মূল্য খুঁজতে শহর, জেলা বা রাজ্য এবং দুই তারিখ দিন।</p>
            <button className="btn btn-outline btn-block" type="submit">হোটেল খুঁজুন</button>
          </form>
          <div className="filter-group">
            <h3>⭐ হোটেলের রেটিং</h3>
            {[5, 4, 3].map((rating) => (
              <label className="check-row" key={rating}>
                <input type="radio" name="stars" checked={stars === rating} onChange={() => setStars(rating)} />
                {"★".repeat(rating)}{"☆".repeat(5 - rating)} {rating} স্টার
              </label>
            ))}
            <label className="check-row"><input type="radio" name="stars" checked={stars === 0} onChange={() => setStars(0)} /> সব রেটিং</label>
          </div>
          <div className="filter-group">
            <h3>🏨 সুবিধা</h3>
            {["WiFi", "Pool", "Restaurant", "Gym", "Parking", "Breakfast"].map((item) => (
              <label className="check-row" key={item}>
                <input type="radio" name="amenity" checked={amenity === item} onChange={() => setAmenity(item)} />
                {getAmenityLabel(item)}
              </label>
            ))}
            <label className="check-row"><input type="radio" name="amenity" checked={amenity === ""} onChange={() => setAmenity("")} /> সব সুবিধা</label>
          </div>
          <button className="btn btn-ghost" onClick={resetFilters} type="button">↺ ফিল্টার রিসেট করুন</button>
        </aside>
        <div>
          <div className="results-top">
            <p><strong>{loading ? "লোড হচ্ছে…" : `${total}টি হোটেল`}</strong> পাওয়া গেছে</p>
            <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
              সাজান:
              <select className="sort-select" value={sort} onChange={(event) => setSort(event.target.value)}>
                <option value="popular">জনপ্রিয়</option>
                <option value="price-low">দাম কম</option>
                <option value="rating">রেটিং</option>
              </select>
            </label>
          </div>
          {error && <div className="notice" role="alert">{error}</div>}
          {warning && <div className="notice" role="status">{warning}</div>}
          {loading ? (
            <div className="hotel-list" aria-label="হোটেল লোড হচ্ছে" aria-busy="true">
              {Array.from({ length: 6 }, (_, index) => (
                <HotelCardSkeleton key={index} />
              ))}
            </div>
          ) : hotels.length ? (
            <>
              <div className="hotel-list">{hotels.map((hotel, index) => (
                <HotelCard key={hotel.id} hotel={hotel} priority={index === 0} />
              ))}</div>
              {moreError && <p className="error-text" role="alert">{moreError}</p>}
              {hotels.length < total && (
                <div className="hotel-load-more">
                  <button className="btn btn-outline" type="button" onClick={loadMoreHotels} disabled={loadingMore}>
                    {loadingMore ? "লোড হচ্ছে…" : `আরও হোটেল দেখুন (${hotels.length}/${total})`}
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="empty-state">
              <h2>এই ফিল্টারে হোটেল নেই</h2>
              <p>
                {warning
                  ? "উপরের সতর্কতাটি দেখে পরে আবার খুঁজুন বা অন্য গন্তব্য বেছে নিন।"
                  : !stayFilters.checkIn
                    ? "এখনো কোনো হোটেল তালিকাভুক্ত নেই। শহর ও চেক-ইন/চেক-আউটের তারিখ দিয়ে লাইভ খুঁজুন।"
                    : "অন্য তারিখ বা কাছাকাছি গন্তব্য দিয়ে আবার চেষ্টা করুন।"}
              </p>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
