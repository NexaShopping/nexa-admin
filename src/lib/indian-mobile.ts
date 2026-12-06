export function indianMobileInput(value: string): string {
  const digits = value.replace(/\D/g, "");
  const hasCountryCode = value.trimStart().startsWith("+91") || (digits.startsWith("91") && digits.length > 10);
  return (hasCountryCode ? digits.slice(2) : digits).slice(0, 10);
}

export function indianMobileE164(value: string): string | null {
  const mobile = indianMobileInput(value);
  return /^[6-9]\d{9}$/.test(mobile) ? `+91${mobile}` : null;
}
