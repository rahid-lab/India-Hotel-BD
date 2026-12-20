import { z } from "zod";

export const sendOtpRequestSchema = z.object({
  intent: z.enum(["login", "register"]),
  name: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().regex(/^\+?[0-9][0-9\s-]{8,16}$/),
}).superRefine((input, context) => {
  if (input.intent === "register" && !input.name) {
    context.addIssue({ code: "custom", path: ["name"], message: "নাম দিন।" });
  }
});

export const verifyOtpRequestSchema = z.object({
  phone: z.string().trim().min(9).max(20),
  intent: z.enum(["login", "register"]),
  code: z.string().regex(/^\d{6}$/),
});
