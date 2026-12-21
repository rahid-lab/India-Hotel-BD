export const PAYMENT_METHODS = {
  BKASH: {
    label: "bKash",
    instruction: "Send Money only. Do not use Cash Out.",
  },
  NAGAD: {
    label: "Nagad",
    instruction: "Send Money only. Do not use Cash Out.",
  },
  ROCKET: {
    label: "Rocket",
    instruction: "Send Money only. Do not use Cash Out.",
  },
} as const;

export type ManualPaymentMethod = keyof typeof PAYMENT_METHODS;
export type PaymentMethodInfo = {
  label: string;
  receivingNumber: string;
  instruction: string;
};

const BANGLADESH_PHONE_PATTERN = /^01[3-9]\d{8}$/;
const RECEIVER_ENV_KEYS: Record<ManualPaymentMethod, string> = {
  BKASH: "MFS_BKASH_RECEIVER_NUMBER",
  NAGAD: "MFS_NAGAD_RECEIVER_NUMBER",
  ROCKET: "MFS_ROCKET_RECEIVER_NUMBER",
};

export function getPaymentMethodInfo(method: ManualPaymentMethod): PaymentMethodInfo;
export function getPaymentMethodInfo(method: string): PaymentMethodInfo | undefined;
export function getPaymentMethodInfo(method: string): PaymentMethodInfo | undefined {
  const normalized = method.toUpperCase();
  if (!Object.prototype.hasOwnProperty.call(PAYMENT_METHODS, normalized)) return undefined;
  const key = normalized as ManualPaymentMethod;
  const receivingNumber =
    process.env[RECEIVER_ENV_KEYS[key]]?.trim() ||
    process.env.MFS_RECEIVER_NUMBER?.trim() ||
    "";
  return {
    ...PAYMENT_METHODS[key],
    receivingNumber,
  };
}

export function isPaymentMethodConfigured(method: ManualPaymentMethod | string) {
  const info = getPaymentMethodInfo(method);
  return Boolean(info && BANGLADESH_PHONE_PATTERN.test(info.receivingNumber));
}
