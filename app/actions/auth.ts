"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/routes";
import { str, type FormState } from "@/lib/form";

const emailSchema = z.email("Enter a valid email address");
const passwordSchema = z.string().min(8, "Password must be at least 8 characters");

async function siteOrigin() {
  const h = await headers();
  const proto = h.get("x-forwarded-proto") ?? "http";
  const host = h.get("x-forwarded-host") ?? h.get("host");
  return `${proto}://${host}`;
}

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = str(formData, "email");
  const password = String(formData.get("password") ?? "");
  const next = safeNextPath(str(formData, "next"));
  if (!emailSchema.safeParse(email).success || !password) {
    return { error: "Enter your email and password." };
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return {
      error: /confirm/i.test(error.message)
        ? "Please confirm your email address first."
        : "Incorrect email or password.",
    };
  }
  redirect(next);
}

export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  const displayName = str(formData, "display_name");
  const email = str(formData, "email");
  const password = String(formData.get("password") ?? "");
  const next = safeNextPath(str(formData, "next"));

  const fieldErrors: Record<string, string> = {};
  if (!displayName) fieldErrors.display_name = "Enter your name";
  const e = emailSchema.safeParse(email);
  if (!e.success) fieldErrors.email = e.error.issues[0].message;
  const p = passwordSchema.safeParse(password);
  if (!p.success) fieldErrors.password = p.error.issues[0].message;
  if (Object.keys(fieldErrors).length) return { fieldErrors, error: "Please fix the highlighted fields." };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { display_name: displayName },
      emailRedirectTo: `${await siteOrigin()}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) return { error: error.message };
  if (!data.session) {
    return { message: "Account created. Check your email to confirm your address, then sign in." };
  }
  redirect(next);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/sign-in");
}

export async function requestPasswordReset(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = str(formData, "email");
  if (!emailSchema.safeParse(email).success) return { error: "Enter a valid email address." };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${await siteOrigin()}/auth/callback?next=/reset-password`,
  });
  if (error) {
    return {
      error: /rate/i.test(error.message)
        ? "Too many reset emails were sent recently. Please wait a few minutes and try again."
        : error.message,
    };
  }
  // Same message whether or not the account exists.
  return { message: "If an account exists for that email, a password reset link is on its way." };
}

export async function updatePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  const p = passwordSchema.safeParse(password);
  if (!p.success) return { error: p.error.issues[0].message };
  if (password !== confirm) return { error: "The two passwords do not match." };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Your reset link has expired. Request a new one." };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };
  redirect("/today");
}
