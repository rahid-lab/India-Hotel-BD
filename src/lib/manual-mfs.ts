import { isExchangeRateConfigured } from "@/lib/exchange-rates";
import {
  getPaymentMethodInfo,
  isPaymentMethodConfigured,
  type ManualPaymentMethod,
  type PaymentMethodInfo,
} from "@/lib/payment-config";

export function getMfsReceiverNumber(method: ManualPaymentMethod) {
  return getPaymentMethodInfo(method)?.receivingNumber;
}

export function getMfsPaymentMethods(): Record<ManualPaymentMethod, PaymentMethodInfo> {
  return {
    BKASH: getPaymentMethodInfo("BKASH"),
    NAGAD: getPaymentMethodInfo("NAGAD"),
    ROCKET: getPaymentMethodInfo("ROCKET"),
  };
}

export function isManualMfsConfigured() {
  return process.env.MFS_MANUAL_PAYMENTS_ENABLED === "true" &&
    isPaymentMethodConfigured("BKASH") &&
    isPaymentMethodConfigured("NAGAD") &&
    isPaymentMethodConfigured("ROCKET") &&
    isExchangeRateConfigured();
}
