/**
 * Barcode helpers (GTIN-8, UPC-A/GTIN-12, EAN-13, GTIN-14). Pure, used both in the
 * browser (manual entry, scanner) and on the server (before any lookup).
 */

export function isValidGtinCheckDigit(code: string): boolean {
  if (!/^\d+$/.test(code) || ![8, 12, 13, 14].includes(code.length)) return false;
  const digits = code.split("").map(Number);
  const check = digits.pop()!;
  // Weights 3,1,3,1... from the rightmost data digit.
  let sum = 0;
  for (let i = digits.length - 1, w = 3; i >= 0; i--, w = w === 3 ? 1 : 3) sum += digits[i] * w;
  return (10 - (sum % 10)) % 10 === check;
}

export type BarcodeCheck =
  | { ok: true; code: string }
  | { ok: false; error: string };

/**
 * Validate and normalize a scanned or typed barcode. Scanners often read a UPC-A
 * as EAN-13 with a leading zero; that is normalized back to the 12-digit form.
 */
export function normalizeBarcode(input: string): BarcodeCheck {
  const digits = input.replace(/[\s-]/g, "");
  if (!/^\d+$/.test(digits)) return { ok: false, error: "A barcode has digits only." };
  if (digits.length < 8 || digits.length > 14) return { ok: false, error: "Enter 8 to 14 digits." };
  if (![8, 12, 13, 14].includes(digits.length)) {
    return { ok: false, error: "That is not a valid barcode length (8, 12, 13, or 14 digits)." };
  }
  if (!isValidGtinCheckDigit(digits)) {
    return { ok: false, error: "That barcode's check digit is wrong. Check the digits and try again." };
  }
  let code = digits;
  if (code.length === 14 && code.startsWith("0")) code = code.slice(1);
  if (code.length === 13 && code.startsWith("0")) code = code.slice(1);
  return { ok: true, code };
}
