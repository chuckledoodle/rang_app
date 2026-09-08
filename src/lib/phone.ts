import { getLocales } from "expo-localization";

// Phone numbers are normalized to E.164 on the client before they go to the
// server, which normalizes again. Both sides must agree, so keep this dumb:
// country dial code plus the national digits, with a leading trunk zero
// dropped where that is the convention.

export type Country = { code: string; name: string; dial: string };

export const COUNTRIES: Country[] = [
  { code: "AR", name: "Argentina", dial: "54" },
  { code: "AU", name: "Australia", dial: "61" },
  { code: "AT", name: "Austria", dial: "43" },
  { code: "BE", name: "Belgium", dial: "32" },
  { code: "BR", name: "Brazil", dial: "55" },
  { code: "CA", name: "Canada", dial: "1" },
  { code: "CL", name: "Chile", dial: "56" },
  { code: "CN", name: "China", dial: "86" },
  { code: "CO", name: "Colombia", dial: "57" },
  { code: "CZ", name: "Czechia", dial: "420" },
  { code: "DK", name: "Denmark", dial: "45" },
  { code: "EG", name: "Egypt", dial: "20" },
  { code: "FI", name: "Finland", dial: "358" },
  { code: "FR", name: "France", dial: "33" },
  { code: "DE", name: "Germany", dial: "49" },
  { code: "GH", name: "Ghana", dial: "233" },
  { code: "GR", name: "Greece", dial: "30" },
  { code: "HK", name: "Hong Kong", dial: "852" },
  { code: "IN", name: "India", dial: "91" },
  { code: "ID", name: "Indonesia", dial: "62" },
  { code: "IE", name: "Ireland", dial: "353" },
  { code: "IL", name: "Israel", dial: "972" },
  { code: "IT", name: "Italy", dial: "39" },
  { code: "JM", name: "Jamaica", dial: "1" },
  { code: "JP", name: "Japan", dial: "81" },
  { code: "KE", name: "Kenya", dial: "254" },
  { code: "MY", name: "Malaysia", dial: "60" },
  { code: "MX", name: "Mexico", dial: "52" },
  { code: "MA", name: "Morocco", dial: "212" },
  { code: "NL", name: "Netherlands", dial: "31" },
  { code: "NZ", name: "New Zealand", dial: "64" },
  { code: "NG", name: "Nigeria", dial: "234" },
  { code: "NO", name: "Norway", dial: "47" },
  { code: "PK", name: "Pakistan", dial: "92" },
  { code: "PE", name: "Peru", dial: "51" },
  { code: "PH", name: "Philippines", dial: "63" },
  { code: "PL", name: "Poland", dial: "48" },
  { code: "PT", name: "Portugal", dial: "351" },
  { code: "PR", name: "Puerto Rico", dial: "1" },
  { code: "RO", name: "Romania", dial: "40" },
  { code: "SA", name: "Saudi Arabia", dial: "966" },
  { code: "SG", name: "Singapore", dial: "65" },
  { code: "ZA", name: "South Africa", dial: "27" },
  { code: "KR", name: "South Korea", dial: "82" },
  { code: "ES", name: "Spain", dial: "34" },
  { code: "LK", name: "Sri Lanka", dial: "94" },
  { code: "SE", name: "Sweden", dial: "46" },
  { code: "CH", name: "Switzerland", dial: "41" },
  { code: "TW", name: "Taiwan", dial: "886" },
  { code: "TH", name: "Thailand", dial: "66" },
  { code: "TR", name: "Türkiye", dial: "90" },
  { code: "UA", name: "Ukraine", dial: "380" },
  { code: "AE", name: "United Arab Emirates", dial: "971" },
  { code: "GB", name: "United Kingdom", dial: "44" },
  { code: "US", name: "United States", dial: "1" },
  { code: "VN", name: "Vietnam", dial: "84" },
];

const US = COUNTRIES.find((c) => c.code === "US")!;

/** The device's region, or the US. */
export function defaultCountry(): Country {
  const region = getLocales()[0]?.regionCode?.toUpperCase();
  return COUNTRIES.find((c) => c.code === region) ?? US;
}

/** E.164 for the number as typed, or null if it is clearly not a number. */
export function toE164(country: Country, national: string): string | null {
  let digits = national.replace(/\D/g, "");
  if (country.dial === "1") {
    if (digits.length === 11 && digits.startsWith("1")) digits = digits.slice(1);
  } else if (digits.startsWith("0")) {
    digits = digits.slice(1);
  }
  if (digits.length < 6 || digits.length > 14) return null;
  const e164 = `+${country.dial}${digits}`;
  return e164.length <= 16 ? e164 : null;
}

/** Best-effort split of an E.164 number for editing. +1 defaults to the US. */
export function fromE164(e164: string): { country: Country; national: string } {
  const digits = e164.replace(/\D/g, "");
  const region = getLocales()[0]?.regionCode?.toUpperCase();
  let best: Country | null = null;
  for (const c of COUNTRIES) {
    if (!digits.startsWith(c.dial)) continue;
    if (!best || c.dial.length > best.dial.length || (c.dial === best.dial && c.code === region)) {
      best = c;
    }
  }
  if (best?.dial === "1" && region !== best.code) best = US;
  const country = best ?? defaultCountry();
  return { country, national: digits.slice(country.dial.length) };
}
