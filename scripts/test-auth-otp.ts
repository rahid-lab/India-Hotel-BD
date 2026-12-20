import assert from "node:assert/strict";
import {
  sendOtpRequestSchema,
  verifyOtpRequestSchema,
} from "../src/lib/auth/otp";

const phone = "+8801712345678";

assert.equal(
  sendOtpRequestSchema.safeParse({
    intent: "register",
    name: "Tania",
    phone,
  }).success,
  true,
  "phone registration must not require passport data",
);

assert.equal(
  sendOtpRequestSchema.safeParse({ intent: "login", phone }).success,
  true,
  "phone login must not require a name or passport",
);

assert.equal(
  sendOtpRequestSchema.safeParse({ intent: "register", phone }).success,
  false,
  "phone registration still requires a customer name",
);

assert.equal(
  verifyOtpRequestSchema.safeParse({
    intent: "login",
    phone,
    code: "123456",
  }).success,
  true,
  "phone OTP verification must not require passport data",
);

console.log("Passport-free phone OTP request checks passed.");
