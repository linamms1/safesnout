/** Read an optional text value from search params for prefilling a form (trimmed, length-capped). */
export function prefillParam(value: string | string[] | undefined, max: number): string | undefined {
  const v = Array.isArray(value) ? value[0] : value;
  const trimmed = v?.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}
