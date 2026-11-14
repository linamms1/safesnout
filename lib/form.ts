export interface FormState {
  error?: string;
  message?: string;
  fieldErrors?: Record<string, string>;
  /** Changes on every successful submit so client forms can react (reset, toast). */
  ok?: number;
}

export const initialFormState: FormState = {};

export function str(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}

export function optionalStr(formData: FormData, key: string): string | null {
  const v = str(formData, key);
  return v === "" ? null : v;
}

/** Turn a Postgres/Supabase error into a message safe to show users. */
export function friendlyDbError(message: string | undefined): string {
  if (!message) return "Something went wrong. Please try again.";
  if (/row-level security|permission denied|42501/i.test(message)) {
    return "You don't have permission to do that in this household.";
  }
  return message;
}
