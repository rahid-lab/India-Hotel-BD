const bnDigits = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];

export function toBengali(input: string | number): string {
  return String(input).replace(/\d/g, (digit) => bnDigits[Number(digit)]);
}

export function formatBDT(amount: number): string {
  return `৳${toBengali(amount.toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ","))}`;
}

export function formatINR(amount: number): string {
  return `₹${toBengali(amount.toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ","))}`;
}

export function formatDateBN(date: Date): string {
  const day = String(date.getUTCDate()).padStart(2, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const year = date.getUTCFullYear();
  return toBengali(`${day}/${month}/${year}`);
}
