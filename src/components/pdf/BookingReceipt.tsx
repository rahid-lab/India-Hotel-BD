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

type ReceiptBooking = Omit<BookingFromDatabase, "user"> & {
  user: Pick<BookingFromDatabase["user"], "phone" | "email">;
};

const styles = StyleSheet.create({
  page: {
    padding: 22,
    backgroundColor: "#f8fafc",
    color: "#1f2937",
    fontFamily: "NotoSansBengali",
    fontSize: 9,
    lineHeight: 1.45,
  },
  header: {
    backgroundColor: "#1e3a8a",
    borderRadius: 12,
    color: "#ffffff",
    marginBottom: 7,
    padding: 12,
  },
  headerTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  brand: {
    color: "#ffffff",
    fontFamily: "NotoSansBengali",
    fontSize: 14,
    fontWeight: "bold",
  },
  brandSubtitle: {
    color: "#dbeafe",
    fontSize: 7,
    marginTop: 2,
  },
  receiptTitle: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "bold",
    textAlign: "right",
  },
  receiptSubtitle: {
    color: "#dbeafe",
    fontSize: 9,
    textAlign: "right",
  },
  headerMeta: {
    borderColor: "#5570a8",
    borderTopWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingTop: 8,
  },
  headerMetaText: {
    color: "#ffffff",
    fontSize: 8,
  },
  section: {
    backgroundColor: "#ffffff",
    borderColor: "#dbe3ee",
    borderRadius: 9,
    borderWidth: 1,
    marginBottom: 5,
    padding: 8,
  },
  sectionTitle: {
    color: "#1e40af",
    fontSize: 8,
    fontWeight: "bold",
    marginBottom: 5,
  },
  hotelHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 2,
  },
  hotelName: {
    color: "#111827",
    fontSize: 12,
    fontWeight: "bold",
  },
  hotelNameBn: {
    color: "#4b5563",
    fontSize: 9,
    marginBottom: 5,
  },
  stars: {
    color: "#d97706",
    fontSize: 10,
  },
  hotelAddress: {
    color: "#4b5563",
    fontSize: 8,
  },
  verifiedBadge: {
    color: "#047857",
    fontSize: 8,
    fontWeight: "bold",
    marginTop: 5,
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 3,
  },
  detailLabel: {
    color: "#6b7280",
    fontSize: 7,
    width: "38%",
  },
  detailValue: {
    color: "#111827",
    fontSize: 7,
    textAlign: "right",
    width: "62%",
  },
  infoGrid: {
    flexDirection: "row",
  },
  infoColumn: {
    width: "50%",
  },
  leftColumn: {
    paddingRight: 8,
  },
  financialGrid: {
    flexDirection: "row",
  },
  pricePanel: {
    marginRight: 6,
    width: "57%",
  },
  paymentPanel: {
    width: "40%",
  },
  priceRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 5,
  },
  priceLabel: {
    color: "#4b5563",
    fontSize: 7,
    width: "72%",
  },
  priceValue: {
    color: "#111827",
    fontSize: 7,
    textAlign: "right",
    width: "28%",
  },
  priceDivider: {
    borderColor: "#e5e7eb",
    borderTopWidth: 1,
    marginVertical: 5,
  },
  inrTotal: {
    color: "#1f2937",
    fontSize: 8,
    fontWeight: "bold",
  },
  bdtBox: {
    backgroundColor: "#eff6ff",
    borderColor: "#bfdbfe",
    borderRadius: 7,
    borderWidth: 1,
    marginTop: 7,
    padding: 7,
  },
  bdtTotal: {
    color: "#1e40af",
    fontSize: 10,
    fontWeight: "bold",
  },
  rateText: {
    color: "#4b5563",
    fontSize: 7,
    marginTop: 2,
  },
  paymentStatus: {
    color: "#92400e",
    fontSize: 10,
    fontWeight: "bold",
    lineHeight: 1.5,
    marginTop: 6,
  },
  paidStatus: {
    color: "#047857",
    fontSize: 8,
    fontWeight: "bold",
  },
  policyNote: {
    backgroundColor: "#fffbeb",
    borderColor: "#fde68a",
    borderRadius: 8,
    borderWidth: 1,
    color: "#78350f",
    fontSize: 7,
    marginBottom: 5,
    padding: 7,
  },
  bottomGrid: {
    flexDirection: "row",
    marginBottom: 5,
  },
  qrCard: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: "#dbe3ee",
    borderRadius: 9,
    borderWidth: 1,
    marginRight: 8,
    padding: 6,
    width: "34%",
  },
  qrImage: {
    height: 70,
    width: 70,
  },
  qrLabel: {
    color: "#1e40af",
    fontSize: 7,
    fontWeight: "bold",
    marginTop: 3,
    textAlign: "center",
  },
  qrReference: {
    color: "#4b5563",
    fontSize: 6,
    textAlign: "center",
  },
  contactCard: {
    backgroundColor: "#ffffff",
    borderColor: "#dbe3ee",
    borderRadius: 9,
    borderWidth: 1,
    flexGrow: 1,
    padding: 8,
  },
  contactTitle: {
    color: "#1e40af",
    fontSize: 9,
    fontWeight: "bold",
    marginBottom: 5,
  },
  contactLine: {
    color: "#4b5563",
    fontSize: 7,
    marginBottom: 3,
  },
  footerNote: {
    color: "#1f2937",
    fontSize: 8,
    fontWeight: "bold",
    textAlign: "center",
  },
  footer: {
    borderColor: "#dbe3ee",
    borderTopWidth: 1,
    color: "#6b7280",
    fontSize: 6,
    marginTop: 6,
    paddingTop: 4,
    textAlign: "center",
  },
});

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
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
  const groupedAmount = new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 0,
  }).format(amount);
  return `$${toBengali(groupedAmount)}`;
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
  if (status === "confirmed") return "নিশ্চিত";
  if (status === "completed") return "সম্পন্ন";
  if (status === "cancelled") return "বাতিল";
  return status;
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
): ReactElement<DocumentProps> {
  const roomTotalINR = Number(booking.basePriceINR);
  const markupINR = Number(booking.markupINR);
  const finalPriceINR = Number(booking.finalPriceINR);
  const displayPrice = Number(booking.displayPrice);
  const exchangeRate = Number(booking.exchangeRate);
  const amountDue = formatDisplayPrice(booking.displayCurrency, displayPrice);
  const stars = "★".repeat(Math.max(0, Math.min(5, booking.hotel.starRating)));
  const paymentIsDemo = booking.paymentStatus === "DEMO";
  const generatedAt = new Intl.DateTimeFormat("bn-BD", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "Asia/Dhaka",
  }).format(new Date());
  const address = [
    booking.hotel.address,
    booking.hotel.city,
    booking.hotel.district,
    booking.hotel.state,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <Document title={`বুকিং রসিদ ${booking.bookingRef}`}>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <View>
              <Text style={styles.brand}>India Hotel BD</Text>
              <Text style={styles.brandSubtitle}>বাংলাদেশ থেকে ভারত ভ্রমণ</Text>
            </View>
            <View>
              <Text style={styles.receiptTitle}>বুকিং রসিদ</Text>
            </View>
          </View>
          <View style={styles.headerMeta}>
            <Text style={styles.headerMetaText}>রেফারেন্স: {booking.bookingRef}</Text>
            <Text style={styles.headerMetaText}>
              তারিখ: {formatDateBN(booking.createdAt)}
            </Text>
          </View>
        </View>

        <Section title="হোটেলের তথ্য">
          <View style={styles.hotelHeading}>
            <Text style={styles.hotelName}>{booking.hotel.name}</Text>
            <Text style={styles.stars}>{stars}</Text>
          </View>
          <Text style={styles.hotelNameBn}>{booking.hotel.nameBn}</Text>
          <Text style={styles.hotelAddress}>{address}</Text>
          {booking.hotel.verified && (
            <Text style={styles.verifiedBadge}>✓ যাচাইকৃত হোটেল</Text>
          )}
        </Section>

        <Section title="অতিথির তথ্য">
          <View style={styles.infoGrid}>
            <View style={[styles.infoColumn, styles.leftColumn]}>
              <DetailRow label="নাম" value={booking.guestName} />
            </View>
            <View style={styles.infoColumn}>
              <DetailRow label="মোবাইল" value={booking.user.phone ?? "দেওয়া নেই"} />
              <DetailRow
                label="ইমেইল"
                value={booking.user.email || "দেওয়া নেই"}
              />
            </View>
          </View>
        </Section>

        <Section title="থাকার তথ্য">
          <View style={styles.infoGrid}>
            <View style={[styles.infoColumn, styles.leftColumn]}>
              <DetailRow
                label="চেক-ইন"
                value={formatDateWithWeekday(booking.checkIn)}
              />
              <DetailRow
                label="চেক-আউট"
                value={formatDateWithWeekday(booking.checkOut)}
              />
              <DetailRow
                label="রাত সংখ্যা"
                value={`${toBengali(booking.nights)} রাত`}
              />
            </View>
            <View style={styles.infoColumn}>
              <DetailRow label="রুম টাইপ" value={booking.room.name} />
              <DetailRow
                label="অতিথি"
                value={`${toBengali(booking.guests)} জন`}
              />
              <DetailRow label="রুম সংখ্যা" value="১টি" />
            </View>
          </View>
        </Section>

        <View style={styles.financialGrid}>
          <View style={[styles.section, styles.pricePanel]}>
            <Text style={styles.sectionTitle}>মূল্যের বিবরণ</Text>
            <View style={styles.priceRow}>
              <Text style={styles.priceLabel}>
                রুম ({formatINR(booking.nights ? roomTotalINR / booking.nights : roomTotalINR)} × {toBengali(booking.nights)} রাত)
              </Text>
              <Text style={styles.priceValue}>{formatINR(roomTotalINR)}</Text>
            </View>
            {markupINR !== 0 && (
              <View style={styles.priceRow}>
                <Text style={styles.priceLabel}>মূল্য সমন্বয়</Text>
                <Text style={styles.priceValue}>{formatINR(markupINR)}</Text>
              </View>
            )}
            <View style={styles.priceDivider} />
            <View style={styles.priceRow}>
              <Text style={styles.inrTotal}>মোট (INR)</Text>
              <Text style={styles.inrTotal}>{formatINR(finalPriceINR)}</Text>
            </View>
            <View style={styles.bdtBox}>
              <Text style={styles.bdtTotal}>
                মোট ({booking.displayCurrency}): {amountDue}
              </Text>
              {booking.displayCurrency === "BDT" && (
                <Text style={styles.rateText}>
                  রেট: 1 INR = {toBengali(exchangeRate.toFixed(2))} BDT
                </Text>
              )}
            </View>
          </View>

          <View style={[styles.section, styles.paymentPanel]}>
            <Text style={styles.sectionTitle}>পেমেন্ট</Text>
            <DetailRow
              label="মাধ্যম"
              value={paymentMethodLabel(booking.paymentMethod)}
            />
            <DetailRow
              label="তারিখ"
              value={paymentIsDemo ? "পরীক্ষামূলক—প্রযোজ্য নয়" : "রেকর্ড নেই"}
            />
            <DetailRow
              label="লেনদেন নম্বর (TrxID)"
              value={paymentIsDemo ? "পরীক্ষামূলক—নেই" : "রেকর্ড নেই"}
            />
            <Text style={paymentIsDemo ? styles.paymentStatus : styles.paidStatus}>
              {paymentIsDemo
                ? "পরীক্ষামূলক পেমেন্ট\nএটি আসল পেমেন্ট নয়"
                : paymentStatusLabel(booking.paymentStatus)}
            </Text>
          </View>
        </View>

        <Text style={styles.policyNote}>
          চেক-ইনের সময় এই রিসিট ও পাসপোর্ট সঙ্গে রাখুন। চেক-ইন/চেক-আউট সময় এবং বাতিলের শর্তের জন্য হোটেলের নীতিমালা নিশ্চিত করুন।
        </Text>

        <View style={styles.bottomGrid}>
          <View style={styles.qrCard}>
            {/* React-PDF Image has no alt prop; adjacent text describes the QR. */}
            {/* eslint-disable-next-line jsx-a11y/alt-text */}
            <Image src={qrDataUrl} style={styles.qrImage} />
            <Text style={styles.qrLabel}>QR কোড দিয়ে বুকিং যাচাই করুন</Text>
            <Text style={styles.qrReference}>{booking.bookingRef}</Text>
          </View>
          <View style={styles.contactCard}>
            <Text style={styles.contactTitle}>India Hotel BD</Text>
            <Text style={styles.contactLine}>ফোন / WhatsApp: +880 1821-771878</Text>
            <Text style={styles.contactLine}>ইমেইল: rahidhsanrahi@gmail.com</Text>
            <Text style={styles.contactLine}>অফিস: সুনামগঞ্জ জজ কোর্টের সামনে</Text>
            <Text style={styles.contactLine}>indiahotelbd.com</Text>
          </View>
        </View>

        <Text style={styles.footerNote}>
          ✍ চেক-ইনের সময় এই রসিদ ও পাসপোর্ট সঙ্গে রাখুন
        </Text>
        <Text style={styles.footer}>
          © {toBengali(new Date().getFullYear())} India Hotel BD · সর্বস্বত্ব সংরক্ষিত
          {"\n"}রসিদ স্বয়ংক্রিয়ভাবে তৈরি · রেফারেন্স: {booking.bookingRef} · তৈরির সময়: {generatedAt}
          {"\n"}স্ট্যাটাস: {bookingStatusLabel(booking.status)}
        </Text>
      </Page>
    </Document>
  );
}

export default function BookingReceipt({
  booking,
  qrDataUrl,
}: {
  booking: ReceiptBooking;
  qrDataUrl: string;
}) {
  return createBookingReceiptDocument(booking, qrDataUrl);
}
