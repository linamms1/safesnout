"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ACTIVE_HOUSEHOLD_COOKIE, requireHousehold, requireUser } from "@/lib/household";
import { friendlyDbError, str, type FormState } from "@/lib/form";
import { isValidTimeZone } from "@/lib/time";

const householdSchema = z.object({
  name: z.string().min(1, "Enter a household name").max(120),
  timezone: z.string().refine(isValidTimeZone, "Choose a valid time zone"),
});

async function setActiveHousehold(id: string) {
  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_HOUSEHOLD_COOKIE, id, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 365,
  });
}

export async function createHousehold(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = householdSchema.safeParse({ name: str(formData, "name"), timezone: str(formData, "timezone") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { supabase, user } = await requireUser();
  const displayName =
    str(formData, "display_name") || (user.user_metadata?.display_name as string | undefined) || "";
  const { data, error } = await supabase.rpc("create_household", {
    p_name: parsed.data.name,
    p_timezone: parsed.data.timezone,
    p_display_name: displayName,
  });
  if (error) return { error: friendlyDbError(error.message) };
  await setActiveHousehold(data as string);
  redirect("/pets/new");
}

export async function switchHousehold(formData: FormData) {
  const id = str(formData, "household_id");
  const ctx = await requireHousehold();
  if (ctx.memberships.some((m) => m.household.id === id)) await setActiveHousehold(id);
  redirect("/today");
}

export async function updateHousehold(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireHousehold();
  if (!ctx.isOwner) return { error: "Only an owner can edit the household." };
  const parsed = householdSchema.safeParse({ name: str(formData, "name"), timezone: str(formData, "timezone") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { supabase } = await requireUser();
  const { error } = await supabase.from("households").update(parsed.data).eq("id", ctx.household.id);
  if (error) return { error: friendlyDbError(error.message) };
  revalidatePath("/", "layout");
  return { message: "Household saved.", ok: Date.now() };
}

export async function createInvite(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireHousehold();
  if (!ctx.isOwner) return { error: "Only an owner can invite people." };
  const email = str(formData, "email").toLowerCase();
  if (!z.email().safeParse(email).success) return { error: "Enter a valid email address." };
  if (email === ctx.user.email.toLowerCase()) return { error: "You are already in this household." };

  const { supabase } = await requireUser();
  const { data: existing } = await supabase
    .from("household_members")
    .select("id, user_id")
    .eq("household_id", ctx.household.id)
    .ilike("email", email)
    .maybeSingle();
  if (existing?.user_id) return { error: "That person is already a member of this household." };

  const { error } = await supabase
    .from("invites")
    .insert({ household_id: ctx.household.id, email, created_by: ctx.me.id });
  if (error) return { error: friendlyDbError(error.message) };
  revalidatePath("/settings");
  return { message: `Invite created for ${email}. Copy the link or open it in your email app below.`, ok: Date.now() };
}

export async function revokeInvite(formData: FormData) {
  const ctx = await requireHousehold();
  const { supabase } = await requireUser();
  if (ctx.isOwner) {
    await supabase
      .from("invites")
      .update({ status: "revoked" })
      .eq("id", str(formData, "invite_id"))
      .eq("household_id", ctx.household.id);
  }
  revalidatePath("/settings");
}

export async function removeMember(formData: FormData) {
  const ctx = await requireHousehold();
  const memberId = str(formData, "member_id");
  if (!ctx.isOwner || memberId === ctx.me.id) return;
  const { supabase } = await requireUser();
  await supabase.from("household_members").delete().eq("id", memberId).eq("household_id", ctx.household.id);
  revalidatePath("/settings");
}

export async function updateMyMembership(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireHousehold();
  const displayName = str(formData, "display_name");
  if (!displayName) return { error: "Enter your name." };
  const { supabase } = await requireUser();
  const { error } = await supabase
    .from("household_members")
    .update({ display_name: displayName, notify_email: formData.get("notify_email") === "on" })
    .eq("id", ctx.me.id);
  if (error) return { error: friendlyDbError(error.message) };
  revalidatePath("/", "layout");
  return { message: "Your settings were saved.", ok: Date.now() };
}

export async function acceptInvite(_prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase, user } = await requireUser();
  const token = str(formData, "token");
  const { data, error } = await supabase.rpc("accept_invite", {
    p_token: token,
    p_display_name: (user.user_metadata?.display_name as string | undefined) ?? null,
  });
  if (error) return { error: friendlyDbError(error.message) };
  await setActiveHousehold(data as string);
  redirect("/today");
}
