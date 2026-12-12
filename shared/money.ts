export const CURRENCIES = ["AUD", "USD", "EUR", "GBP", "NZD", "JPY", "CAD", "CHF", "SGD", "HKD", "THB", "IDR", "VND", "MXN", "ZAR", "NOK", "SEK", "DKK", "CNY", "KRW", "INR", "AED", "FJD"] as const;

const ZERO_DECIMAL = new Set(["JPY", "KRW", "IDR", "VND"]);

export const minorUnits = (currency: string) => (ZERO_DECIMAL.has(currency) ? 0 : 2);

/** Amounts are stored as integers in the currency's minor unit (cents). */
export const toMinor = (amount: number, currency: string) => Math.round(amount * 10 ** minorUnits(currency));
export const fromMinor = (minor: number, currency: string) => minor / 10 ** minorUnits(currency);

export function formatMoney(minor: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency, currencyDisplay: "narrowSymbol" }).format(fromMinor(minor, currency));
  } catch {
    return `${fromMinor(minor, currency)} ${currency}`;
  }
}

export const isCurrency = (v: unknown): v is string => typeof v === "string" && /^[A-Z]{3}$/.test(v);
