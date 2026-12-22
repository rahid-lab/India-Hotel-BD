import {
  Document,
  Image,
  Page,
  StyleSheet,
  Text,
  View,
} from "@react-pdf/renderer";
import type { DocumentProps } from "@react-pdf/renderer";
import type { Prisma } from "@prisma/client";
import type { ReactElement, ReactNode } from "react";
import "@/lib/pdf/fonts";
import {
  formatBDT,
  formatDateBN,
  formatINR,
  toBengali,
} from "@/lib/pdf/bn-numerals";

type BookingFromDatabase = Prisma.BookingGetPayload<{
  include: {
    hotel: true;
    room: true;
    user: {
      select: {
        phone: true;
        email: true;
      };
    };
  };
}>;

export type ReceiptBooking = Omit<BookingFromDatabase, "user"> & {
  user: Pick<BookingFromDatabase["user"], "phone" | "email">;
};

const styles = StyleSheet.create({
  page: {
    paddingTop: 16,
    paddingHorizontal: 30,
    paddingBottom: 14,
    backgroundColor: "#ffffff",
    color: "#182b3d",
    fontFamily: "HindSiliguri",
    fontSize: 8.5,
    // Hind Siliguri's Bengali glyphs need more than the font's ~1.62em vertical metrics.
    lineHeight: 1.7,
  },
  header: {
    marginBottom: 6,
    paddingBottom: 6,
    borderBottomColor: "#102b46",
    borderBottomWidth: 2,
  },
  headerTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  brand: {
    color: "#102b46",
    fontFamily: "HindSiliguri",
    fontSize: 17,
    fontWeight: "bold",
  },
  brandSubtitle: {
    color: "#ad8743",
    fontSize: 8.5,
    fontWeight: "bold",
    marginTop: 3,
  },
  headerRight: {
    alignItems: "flex-end",
  },
  receiptTitle: {
    color: "#102b46",
    fontSize: 12.5,
    fontWeight: "bold",
  },
  receiptReference: {
    color: "#435466",
    fontSize: 7.5,
    marginTop: 2,
  },
  headerMeta: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 5,
  },
  headerMetaText: {
    color: "#526171",
    fontSize: 7,
  },
  statusBadge: {
    backgroundColor: "#e5f5e9",
    borderRadius: 20,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  statusBadgePending: {
    backgroundColor: "#fff5dc",
  },
  statusBadgeCancelled: {
    backgroundColor: "#fde9e7",
  },
  statusBadgeCompleted: {
    backgroundColor: "#eaf3fb",
  },
  statusBadgeNeutral: {
    backgroundColor: "#eef1ee",
  },
  statusBadgeText: {
    color: "#17633b",
    fontSize: 7,
    fontWeight: "bold",
  },
  statusBadgePendingText: {
    color: "#8a6111",
  },
  statusBadgeCancelledText: {
    color: "#a33b31",
  },
  statusBadgeCompletedText: {
    color: "#245b88",
  },
  statusBadgeNeutralText: {
    color: "#53645a",
  },
  sectionBlock: {
    marginBottom: 5,
  },
  sectionTopRule: {
    borderTopColor: "#102b46",
    borderTopWidth: 2,
    marginBottom: 3,
  },
  sectionTitle: {
    color: "#102b46",
    fontSize: 10.5,
    fontWeight: "bold",
    marginBottom: 3,
  },
  sectionGoldRule: {
    borderTopColor: "#b28a43",
    borderTopWidth: 1,
    marginBottom: 5,
  },
  infoGrid: {
    flexDirection: "row",
    marginBottom: 4,
  },
  infoColumn: {
    width: "50%",
  },
  hotelCard: {
    paddingRight: 4,
  },
  guestCard: {
    paddingLeft: 4,
  },
  infoHeader: {
    backgroundColor: "#102b46",
    borderColor: "#cad4df",
    borderWidth: 0.6,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  infoHeaderText: {
    color: "#ffffff",
    fontSize: 9,
    fontWeight: "bold",
  },
  infoCard: {
    minHeight: 58,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderColor: "#cad4df",
    borderTopWidth: 0,
    borderRightWidth: 0.6,
    borderBottomWidth: 0.6,
    borderLeftWidth: 0.6,
    backgroundColor: "#f8fafc",
  },
  hotelTitleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  hotelName: {
    color: "#1d2c3b",
    fontSize: 10.5,
    fontWeight: "bold",
    marginBottom: 2,
  },
  hotelNameBn: {
    color: "#526171",
    fontSize: 8.5,
    marginBottom: 3,
  },
  stars: {
    color: "#b7791f",
    fontSize: 8,
  },
  hotelAddress: {
    color: "#435466",
    fontSize: 8.2,
    lineHeight: 1.7,
  },
  verifiedBadge: {
    color: "#236943",
    fontSize: 7.5,
    fontWeight: "bold",
    marginTop: 3,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 2,
  },
  detailLabel: {
    color: "#283b4e",
    fontSize: 8,
    fontWeight: "bold",
    width: "29%",
  },
  detailValue: {
    color: "#293b4d",
    fontSize: 8,
    width: "71%",
    lineHeight: 1.7,
  },
  staySection: {
    marginBottom: 7,
  },
  stayRow: {
    flexDirection: "row",
    minHeight: 26,
  },
  stayLabelCell: {
    width: "18%",
    justifyContent: "center",
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderColor: "#cad4df",
    borderWidth: 0.6,
    backgroundColor: "#f1f5f9",
  },
  stayValueCell: {
    width: "32%",
    justifyContent: "center",
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderColor: "#cad4df",
    borderWidth: 0.6,
    backgroundColor: "#ffffff",
  },
  stayLabel: {
    color: "#33475a",
    fontSize: 8,
    fontWeight: "bold",
  },
  stayValue: {
    color: "#1f2f40",
    fontSize: 8.2,
    fontWeight: "bold",
    lineHeight: 1.7,
    wordBreak: "normal",
  },
  priceTable: {
    marginBottom: 5,
    borderColor: "#cad4df",
    borderWidth: 0.6,
  },
  priceHeaderRow: {
    flexDirection: "row",
    backgroundColor: "#102b46",
  },
  priceHeaderLabel: {
    width: "76%",
    paddingHorizontal: 8,
    paddingVertical: 4,
    color: "#ffffff",
    fontSize: 8.2,
    fontWeight: "bold",
  },
  priceHeaderValue: {
    width: "24%",
    paddingHorizontal: 8,
    paddingVertical: 4,
    color: "#ffffff",
    fontSize: 8.2,
    fontWeight: "bold",
    textAlign: "right",
  },
  priceRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    borderBottomColor: "#cad4df",
    borderBottomWidth: 0.5,
  },
  priceLabel: {
    color: "#34485b",
    fontSize: 8.2,
    width: "76%",
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  priceValue: {
    color: "#24384c",
    fontSize: 8.2,
    width: "24%",
    paddingHorizontal: 8,
    paddingVertical: 4,
    textAlign: "right",
  },
  priceTotalRow: {
    backgroundColor: "#f1f5f9",
    borderTopColor: "#102b46",
    borderTopWidth: 1.5,
  },
  inrTotal: {
    color: "#102b46",
    fontSize: 9,
    fontWeight: "bold",
    paddingVertical: 5,
  },
  bdtBox: {
    backgroundColor: "#f1f5f9",
  },
  bdtTotal: {
    color: "#236943",
    fontSize: 9.5,
    fontWeight: "bold",
  },
  rateText: {
    color: "#526171",
    fontSize: 7,
    fontWeight: "normal",
  },
  paymentSection: {
    marginBottom: 7,
  },
  paymentRow: {
    flexDirection: "row",
    minHeight: 25,
  },
  paymentLabelCell: {
    width: "18%",
    justifyContent: "center",
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderColor: "#cad4df",
    borderWidth: 0.6,
    backgroundColor: "#f1f5f9",
  },
  paymentValueCell: {
    width: "32%",
    justifyContent: "center",
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderColor: "#cad4df",
    borderWidth: 0.6,
    backgroundColor: "#ffffff",
  },
  paymentLabel: {
    color: "#33475a",
    fontSize: 8,
    fontWeight: "bold",
  },
  paymentValue: {
    color: "#24384c",
    fontSize: 8,
    lineHeight: 1.7,
  },
  noteBox: {
    backgroundColor: "#f8fafc",
    borderColor: "#dbe3eb",
    borderLeftColor: "#236943",
    borderLeftWidth: 3,
    borderWidth: 1,
    marginBottom: 5,
    padding: 4,
  },
  noteText: {
    color: "#34485b",
    fontSize: 8,
    lineHeight: 1.7,
  },
  footerGrid: {
    flexDirection: "row",
    alignItems: "stretch",
    marginTop: 2,
  },
  contactCard: {
    width: "66%",
    paddingTop: 5,
    paddingRight: 8,
    borderTopColor: "#dbe3eb",
    borderTopWidth: 0.8,
  },
  verificationBox: {
    width: "34%",
    backgroundColor: "#f8fafc",
    borderColor: "#dbe3eb",
    borderRadius: 4,
    borderWidth: 1,
    padding: 6,
  },
  verificationTitle: {
    color: "#102b46",
    fontSize: 8,
    fontWeight: "bold",
    textAlign: "center",
    marginBottom: 4,
  },
  verificationRow: {
    alignItems: "center",
  },
  qrPanel: {
    alignItems: "center",
    width: "100%",
  },
  qrImage: {
    height: 52,
    width: 52,
  },
  barcodeImage: {
    height: 28,
    width: 210,
  },
  verificationLabel: {
    color: "#526171",
    fontSize: 7,
    marginTop: 2,
    textAlign: "center",
  },
  contactTitle: {
    color: "#102b46",
    fontSize: 9.5,
    fontWeight: "bold",
    marginBottom: 2,
  },
  contactLine: {
    color: "#526171",
    fontSize: 7.5,
    lineHeight: 1.7,
  },
  contactMeta: {
    color: "#526171",
    fontSize: 6.5,
    lineHeight: 1.7,
    marginTop: 2,
  },
  footer: {
    borderColor: "#dbe3eb",
    borderTopWidth: 1,
    color: "#64748b",
    fontSize: 6.7,
    lineHeight: 1.7,
    marginTop: 5,
    paddingTop: 4,
    textAlign: "center",
  },
  barcodeSection: {
    alignItems: "center",
    backgroundColor: "#f8fafc",
    borderColor: "#dbe3eb",
    borderRadius: 4,
    borderWidth: 1,
    marginBottom: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  barcodeTitle: {
    color: "#102b46",
    fontSize: 8,
    fontWeight: "bold",
    marginBottom: 2,
  },
});

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.sectionBlock}>
      <View style={styles.sectionTopRule} />
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.sectionGoldRule} />
      {children}
    </View>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

function formatDisplayPrice(currency: string, amount: number) {
  if (currency === "BDT") return formatBDT(amount);
  if (currency === "INR") return formatINR(amount);
  const formattedAmount = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
  if (currency === "USD") return `$${toBengali(formattedAmount)}`;
  return `${currency} ${toBengali(formattedAmount)}`;
}

function formatINRPerNight(amount: number) {
  const formattedAmount = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return `₹${toBengali(formattedAmount)}`;
}

function formatDateWithWeekday(date: Date) {
  const weekday = new Intl.DateTimeFormat("bn-BD", {
    weekday: "long",
    timeZone: "UTC",
  }).format(date);
  return `${formatDateBN(date)} (${weekday})`;
}

function paymentMethodLabel(paymentMethod: string) {
  if (paymentMethod === "BKASH") return "bKash";
  if (paymentMethod === "NAGAD") return "Nagad";
  if (paymentMethod === "ROCKET") return "Rocket";
  if (paymentMethod === "CARD") return "কার্ড";
  if (paymentMethod === "SSLCOMMERZ_SANDBOX") return "SSLCommerz (পরীক্ষামূলক)";
  if (paymentMethod === "DEMO") return "পরীক্ষামূলক";
  return paymentMethod;
}

function bookingStatusLabel(status: string) {
  const normalizedStatus = status.trim().toLowerCase();
  if (normalizedStatus === "confirmed") return "নিশ্চিত (Confirmed)";
  if (normalizedStatus === "completed") return "সম্পন্ন (Completed)";
  if (normalizedStatus === "cancelled" || normalizedStatus === "canceled") {
    return "বাতিল (Cancelled)";
  }
  if (normalizedStatus === "pending_payment" || normalizedStatus === "provider_booking_pending") {
    return "অপেক্ষমাণ (Pending)";
  }
  return normalizedStatus.replaceAll("_", " ") || "অবস্থা অজানা";
}

function paymentStatusLabel(status: string) {
  if (status === "VERIFIED") return "যাচাইকৃত";
  if (status === "PENDING") return "অপেক্ষমাণ";
  if (status === "REJECTED") return "প্রত্যাখ্যাত";
  if (status === "FAILED") return "ব্যর্থ";
  if (status === "REFUNDED") return "টাকা ফেরত দেওয়া হয়েছে";
  if (status === "SANDBOX_PAID") return "পরীক্ষামূলক পেমেন্ট সম্পন্ন";
  if (status === "DEMO") return "পরীক্ষামূলক পেমেন্ট";
  return status;
}

export function createBookingReceiptDocument(
  booking: ReceiptBooking,
  qrDataUrl: string,
  barcodeDataUrl: string,
): ReactElement<DocumentProps> {
  const roomTotalINR = Number(booking.basePriceINR);
  const markupINR = Number(booking.markupINR);
  const finalPriceINR = Number(booking.finalPriceINR);
  const displayPrice = Number(booking.displayPrice);
  const exchangeRate = Number(booking.exchangeRate);
  const amountDue = formatDisplayPrice(booking.displayCurrency, displayPrice);
  const stars = "★".repeat(Math.max(0, Math.min(5, booking.hotel.starRating)));
  const paymentIsDemo = booking.paymentStatus === "DEMO";
  const paymentIsVerified = booking.paymentStatus === "VERIFIED";
  const normalizedBookingStatus = booking.status.trim().toLowerCase();
  const bookingIsCancelled =
    normalizedBookingStatus === "cancelled" || normalizedBookingStatus === "canceled";
  const bookingName = booking.hotel.name.trim();
  const secondaryHotelName = booking.hotel.nameBn.trim();
  const normalizeHotelName = (value: string) =>
    value.toLocaleLowerCase().replace(/[\s.,-]+/g, "");
  const showSecondaryHotelName =
    secondaryHotelName.length > 0 &&
    normalizeHotelName(secondaryHotelName) !== normalizeHotelName(bookingName);
  const generatedAt = new Intl.DateTimeFormat("bn-BD", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "Asia/Dhaka",
  }).format(new Date());
  const locationParts = [
    ...booking.hotel.address.split(","),
    booking.hotel.city,
    booking.hotel.district,
    booking.hotel.state,
  ]
    .map((part) => part.trim())
    .filter((part) => part && !["in", "india", "ind"].includes(part.toLowerCase()))
    .filter((part, index, parts) =>
      parts.findIndex((candidate) => candidate.toLowerCase() === part.toLowerCase()) === index,
    );
  const location = [...locationParts, "India"].join(", ");
  const paymentDate = booking.verifiedAt
    ? formatDateBN(booking.verifiedAt)
    : "তথ্য দেওয়া নেই";
  const bookingIsPending =
    normalizedBookingStatus === "pending_payment" ||
    normalizedBookingStatus === "provider_booking_pending";
  const bookingIsCompleted = normalizedBookingStatus === "completed";
  const bookingIsConfirmed = normalizedBookingStatus === "confirmed";
  const bookingStatusStyles = bookingIsCancelled
    ? [styles.statusBadge, styles.statusBadgeCancelled]
    : bookingIsPending
      ? [styles.statusBadge, styles.statusBadgePending]
      : bookingIsCompleted
        ? [styles.statusBadge, styles.statusBadgeCompleted]
        : bookingIsConfirmed
          ? [styles.statusBadge]
          : [styles.statusBadge, styles.statusBadgeNeutral];
  const bookingStatusTextStyles = bookingIsCancelled
    ? [styles.statusBadgeText, styles.statusBadgeCancelledText]
    : bookingIsPending
      ? [styles.statusBadgeText, styles.statusBadgePendingText]
      : bookingIsCompleted
        ? [styles.statusBadgeText, styles.statusBadgeCompletedText]
        : bookingIsConfirmed
          ? [styles.statusBadgeText]
          : [styles.statusBadgeText, styles.statusBadgeNeutralText];
  const paymentStatusStyles =
    booking.paymentStatus === "REJECTED" || booking.paymentStatus === "FAILED"
      ? [styles.statusBadge, styles.statusBadgeCancelled]
      : paymentIsVerified
        ? [styles.statusBadge]
        : booking.paymentStatus === "PENDING"
          ? [styles.statusBadge, styles.statusBadgePending]
          : [styles.statusBadge, styles.statusBadgeNeutral];
  const paymentStatusTextStyles =
    booking.paymentStatus === "REJECTED" || booking.paymentStatus === "FAILED"
      ? [styles.statusBadgeText, styles.statusBadgeCancelledText]
      : paymentIsVerified
        ? [styles.statusBadgeText]
        : booking.paymentStatus === "PENDING"
          ? [styles.statusBadgeText, styles.statusBadgePendingText]
          : [styles.statusBadgeText, styles.statusBadgeNeutralText];

  return (
    <Document title={`বুকিং রসিদ ${booking.bookingRef}`}>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <View>
              <Text style={styles.brand}>India Hotel BD</Text>
              <Text style={styles.brandSubtitle}>বাংলাদেশ থেকে ভারত ভ্রমণ</Text>
            </View>
            <View style={styles.headerRight}>
              <Text style={styles.receiptTitle}>বুকিং রসিদ</Text>
              <Text style={styles.receiptReference}>রেফারেন্স: {booking.bookingRef}</Text>
            </View>
          </View>
          <View style={styles.headerMeta}>
            <Text style={styles.headerMetaText}>
              তারিখ: {formatDateBN(booking.createdAt)}
            </Text>
            <View style={bookingStatusStyles}>
              <Text style={bookingStatusTextStyles}>
                {bookingStatusLabel(booking.status)}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.barcodeSection}>
          <Text style={styles.barcodeTitle}>বারকোড · {booking.bookingRef}</Text>
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          <Image src={barcodeDataUrl} style={styles.barcodeImage} />
        </View>

        <Section title="হোটেল ও অতিথির তথ্য">
          <View style={styles.infoGrid}>
            <View style={[styles.infoColumn, styles.hotelCard]}>
              <View style={styles.infoHeader}>
                <Text style={styles.infoHeaderText}>হোটেলের তথ্য</Text>
              </View>
              <View style={styles.infoCard}>
                <View style={styles.hotelTitleRow}>
                  <Text style={styles.hotelName}>{booking.hotel.name}</Text>
                  {stars && <Text style={styles.stars}>{stars}</Text>}
                </View>
                {showSecondaryHotelName && (
                  <Text style={styles.hotelNameBn}>{secondaryHotelName}</Text>
                )}
                <Text style={styles.hotelAddress}>{location}</Text>
                {booking.hotel.verified && (
                  <Text style={styles.verifiedBadge}>✓ যাচাইকৃত হোটেল</Text>
                )}
              </View>
            </View>
            <View style={[styles.infoColumn, styles.guestCard]}>
              <View style={styles.infoHeader}>
                <Text style={styles.infoHeaderText}>অতিথির তথ্য</Text>
              </View>
              <View style={styles.infoCard}>
                <DetailRow label="নাম:" value={booking.guestName} />
                <DetailRow
                  label="মোবাইল:"
                  value={booking.guestPhone || booking.user.phone || "তথ্য দেওয়া নেই"}
                />
                <DetailRow
                  label="ইমেইল:"
                  value={booking.guestEmail || booking.user.email || "তথ্য দেওয়া নেই"}
                />
              </View>
            </View>
          </View>
        </Section>

        <Section title="থাকার তথ্য">
          <View style={styles.stayRow}>
            <View style={styles.stayLabelCell}>
              <Text style={styles.stayLabel}>চেক-ইন</Text>
            </View>
            <View style={styles.stayValueCell}>
              <Text style={styles.stayValue}>{formatDateWithWeekday(booking.checkIn)}</Text>
            </View>
            <View style={styles.stayLabelCell}>
              <Text style={styles.stayLabel}>রুম টাইপ</Text>
            </View>
            <View style={styles.stayValueCell}>
              <Text style={styles.stayValue}>{booking.room.name}</Text>
            </View>
          </View>
          <View style={styles.stayRow}>
            <View style={styles.stayLabelCell}>
              <Text style={styles.stayLabel}>চেক-আউট</Text>
            </View>
            <View style={styles.stayValueCell}>
              <Text style={styles.stayValue}>{formatDateWithWeekday(booking.checkOut)}</Text>
            </View>
            <View style={styles.stayLabelCell}>
              <Text style={styles.stayLabel}>অতিথি</Text>
            </View>
            <View style={styles.stayValueCell}>
              <Text style={styles.stayValue}>{toBengali(booking.guests)} জন</Text>
            </View>
          </View>
          <View style={styles.stayRow}>
            <View style={styles.stayLabelCell}>
              <Text style={styles.stayLabel}>রাত সংখ্যা</Text>
            </View>
            <View style={styles.stayValueCell}>
              <Text style={styles.stayValue}>{toBengali(booking.nights)} রাত</Text>
            </View>
            <View style={styles.stayLabelCell}>
              <Text style={styles.stayLabel}>রুম সংখ্যা</Text>
            </View>
            <View style={styles.stayValueCell}>
              <Text style={styles.stayValue}>১টি</Text>
            </View>
          </View>
        </Section>

        <Section title="মূল্যের বিবরণ">
          <View style={styles.priceTable}>
            <View style={styles.priceHeaderRow}>
              <Text style={styles.priceHeaderLabel}>বিবরণ</Text>
              <Text style={styles.priceHeaderValue}>পরিমাণ</Text>
            </View>
            <View style={styles.priceRow}>
              <Text style={styles.priceLabel}>
                রুম সাবটোটাল ({formatINRPerNight(booking.nights ? roomTotalINR / booking.nights : roomTotalINR)} × {toBengali(booking.nights)} রাত)
              </Text>
              <Text style={styles.priceValue}>{formatINR(roomTotalINR)}</Text>
            </View>
            {markupINR !== 0 && (
              <View style={styles.priceRow}>
                <Text style={styles.priceLabel}>প্ল্যাটফর্ম মূল্য সমন্বয়</Text>
                <Text style={styles.priceValue}>{formatINR(markupINR)}</Text>
              </View>
            )}
            <View style={[styles.priceRow, styles.priceTotalRow]}>
              <Text style={[styles.priceLabel, styles.inrTotal]}>মোট (INR)</Text>
              <Text style={[styles.priceValue, styles.inrTotal]}>{formatINR(finalPriceINR)}</Text>
            </View>
            <View style={styles.priceRow}>
              <Text style={styles.priceLabel}>বিনিময় হার</Text>
              <Text style={styles.priceValue}>
                1 INR = {toBengali(exchangeRate.toFixed(2))} {booking.displayCurrency}
              </Text>
            </View>
            <View style={[styles.priceRow, styles.bdtBox]}>
              <Text style={[styles.priceLabel, styles.bdtTotal]}>
                মোট ({booking.displayCurrency})
              </Text>
              <Text style={[styles.priceValue, styles.bdtTotal]}>{amountDue}</Text>
            </View>
          </View>
        </Section>

        <Section title="পেমেন্টের তথ্য">
          <View style={styles.paymentRow}>
            <View style={styles.paymentLabelCell}>
              <Text style={styles.paymentLabel}>মাধ্যম</Text>
            </View>
            <View style={styles.paymentValueCell}>
              <Text style={styles.paymentValue}>{paymentMethodLabel(booking.paymentMethod)}</Text>
            </View>
            <View style={styles.paymentLabelCell}>
              <Text style={styles.paymentLabel}>তারিখ</Text>
            </View>
            <View style={styles.paymentValueCell}>
              <Text style={styles.paymentValue}>
                {paymentIsDemo ? "পরীক্ষামূলক—প্রযোজ্য নয়" : paymentDate}
              </Text>
            </View>
          </View>
          <View style={styles.paymentRow}>
            <View style={styles.paymentLabelCell}>
              <Text style={styles.paymentLabel}>লেনদেন নম্বর (TrxID)</Text>
            </View>
            <View style={styles.paymentValueCell}>
              <Text style={styles.paymentValue}>
                {paymentIsDemo ? "পরীক্ষামূলক—নেই" : booking.transactionId || "তথ্য দেওয়া নেই"}
              </Text>
            </View>
            <View style={styles.paymentLabelCell}>
              <Text style={styles.paymentLabel}>যাচাই</Text>
            </View>
            <View style={styles.paymentValueCell}>
              <View style={paymentStatusStyles}>
                <Text style={paymentStatusTextStyles}>
                  {paymentStatusLabel(booking.paymentStatus)}
                </Text>
              </View>
            </View>
          </View>
        </Section>

        <View style={styles.noteBox}>
          <Text style={styles.noteText}>
            <Text style={{ fontWeight: "bold" }}>গুরুত্বপূর্ণ:</Text>
            {" "}চেক-ইনের সময় এই রসিদ ও পাসপোর্ট সঙ্গে রাখুন। চেক-ইন/চেক-আউটের সময় এবং বাতিলের শর্তের জন্য হোটেলের নীতিমালা নিশ্চিত করুন।
          </Text>
        </View>

        <View style={styles.footerGrid}>
          <View style={styles.contactCard}>
            <Text style={styles.contactTitle}>India Hotel BD</Text>
            <Text style={styles.contactLine}>ফোন / WhatsApp: +880 1821-771878</Text>
            <Text style={styles.contactLine}>ইমেইল: rahidhsanrahi@gmail.com</Text>
            <Text style={styles.contactLine}>অফিস: সুনামগঞ্জ জজ কোর্টের সামনে</Text>
            <Text style={styles.contactLine}>ওয়েবসাইট: https://india-hotel-bd.vercel.app</Text>
          </View>
          <View style={styles.verificationBox}>
            <Text style={styles.verificationTitle}>
              QR কোড দিয়ে বুকিং যাচাই করুন
            </Text>
            <View style={styles.verificationRow}>
              <View style={styles.qrPanel}>
                {/* React-PDF Image has no alt prop; adjacent text describes the QR. */}
                {/* eslint-disable-next-line jsx-a11y/alt-text */}
                <Image src={qrDataUrl} style={styles.qrImage} />
                <Text style={styles.verificationLabel}>QR যাচাইকরণ কোড</Text>
              </View>
            </View>
          </View>
        </View>

        <Text style={styles.footer}>
          © {toBengali(new Date().getFullYear())} India Hotel BD। সর্বস্বত্ব সংরক্ষিত। ·
          {" "}রসিদ স্বয়ংক্রিয়ভাবে তৈরি · রেফারেন্স: {booking.bookingRef} · তৈরির সময়: {generatedAt}
        </Text>
      </Page>
    </Document>
  );
}

export default function BookingReceipt({
  booking,
  qrDataUrl,
  barcodeDataUrl,
}: {
  booking: ReceiptBooking;
  qrDataUrl: string;
  barcodeDataUrl: string;
}) {
  return createBookingReceiptDocument(booking, qrDataUrl, barcodeDataUrl);
}
