import { z } from "zod";

const bangladeshPhone = /^01[3-9]\d{8}$/;
export const manualPaymentMethodValues = ["BKASH", "NAGAD", "ROCKET"] as const;

export const manualBookingSchema = z.object({
  hotelId: z.string().trim().min(1),
  roomId: z.string().trim().min(1),
  checkIn: z.string().date(),
  checkOut: z.string().date(),
  guests: z.number().int().min(1).max(8),
  guestName: z.string().trim().min(2, "অতিথির নাম কমপক্ষে ২ অক্ষরের হতে হবে।").max(80, "অতিথির নাম ৮০ অক্ষরের মধ্যে লিখুন।"),
  guestPhone: z.string().trim().regex(bangladeshPhone, "বাংলাদেশের সঠিক মোবাইল নম্বর দিন।"),
  guestEmail: z.string().trim().email("সঠিক ইমেইল ঠিকানা দিন।").max(254, "ইমেইল ঠিকানা ২৫৪ অক্ষরের মধ্যে লিখুন।").optional(),
  paymentMethod: z.enum(manualPaymentMethodValues),
  senderNumber: z.string().trim().regex(bangladeshPhone, "যে নম্বর থেকে টাকা পাঠিয়েছেন, সেটির সঠিক বাংলাদেশি মোবাইল নম্বর দিন।"),
  transactionId: z.string().trim()
    .min(6, "TrxID কমপক্ষে ৬ অক্ষরের হতে হবে.")
    .max(64, "TrxID ৬৪ অক্ষরের মধ্যে লিখুন.")
    .transform((value) => value.toUpperCase()),
});

export type ManualBookingInput = z.input<typeof manualBookingSchema>;
