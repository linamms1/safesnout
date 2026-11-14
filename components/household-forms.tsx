"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Copy, Mail } from "lucide-react";
import { toast } from "sonner";
import {
  acceptInvite,
  createHousehold,
  createInvite,
  updateHousehold,
  updateMyMembership,
} from "@/app/actions/household";
import { FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { TimeZoneSelect } from "@/components/timezone-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { initialFormState } from "@/lib/form";

export function CreateHouseholdForm({ defaultDisplayName }: { defaultDisplayName: string }) {
  const [state, action] = useActionState(createHousehold, initialFormState);
  return (
    <form action={action} className="flex flex-col gap-4">
      <FormMessage state={state} />
      <div className="grid gap-2">
        <Label htmlFor="name">Household name</Label>
        <Input id="name" name="name" placeholder="The Rivera-Lee home" required maxLength={120} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="display_name">Your name (shown to household members)</Label>
        <Input id="display_name" name="display_name" defaultValue={defaultDisplayName} required maxLength={80} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="timezone">Time zone</Label>
        <TimeZoneSelect />
        <p className="text-sm text-muted-foreground">Meal times and logs are shown in this time zone.</p>
      </div>
      <SubmitButton pendingText="Creating...">Create household</SubmitButton>
    </form>
  );
}

export function HouseholdSettingsForm({
  name,
  timezone,
  canEdit,
}: {
  name: string;
  timezone: string;
  canEdit: boolean;
}) {
  const [state, action] = useActionState(updateHousehold, initialFormState);
  return (
    <form action={action} className="flex flex-col gap-4">
      <FormMessage state={state} />
      <fieldset disabled={!canEdit} className="flex flex-col gap-4">
        <div className="grid gap-2">
          <Label htmlFor="hh-name">Household name</Label>
          <Input id="hh-name" name="name" defaultValue={name} required maxLength={120} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="hh-timezone">Time zone</Label>
          <TimeZoneSelect id="hh-timezone" defaultValue={timezone} />
        </div>
        {canEdit && <SubmitButton>Save household</SubmitButton>}
      </fieldset>
      {!canEdit && <p className="text-sm text-muted-foreground">Only an owner can change these.</p>}
    </form>
  );
}

export function MyMembershipForm({ displayName, notifyEmail }: { displayName: string; notifyEmail: boolean }) {
  const [state, action] = useActionState(updateMyMembership, initialFormState);
  const [notify, setNotify] = useState(notifyEmail);
  return (
    <form action={action} className="flex flex-col gap-4">
      <FormMessage state={state} />
      <div className="grid gap-2">
        <Label htmlFor="my-name">Your name</Label>
        <Input id="my-name" name="display_name" defaultValue={displayName} required maxLength={80} />
      </div>
      <div className="flex min-h-11 items-center justify-between gap-3">
        <Label htmlFor="notify_email">Email me alerts and reminders</Label>
        <Switch id="notify_email" checked={notify} onCheckedChange={setNotify} />
        {notify && <input type="hidden" name="notify_email" value="on" />}
      </div>
      <SubmitButton>Save my settings</SubmitButton>
    </form>
  );
}

export function InviteForm() {
  const [state, action] = useActionState(createInvite, initialFormState);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state.ok]);
  return (
    <form ref={formRef} action={action} className="flex flex-col gap-3">
      <FormMessage state={state} />
      <div className="grid gap-2">
        <Label htmlFor="invite-email">Invite by email</Label>
        <Input id="invite-email" name="email" type="email" placeholder="jordan@example.com" required />
      </div>
      <SubmitButton pendingText="Creating invite...">Create invite</SubmitButton>
    </form>
  );
}

export function InviteLinkActions({ link, email, householdName }: { link: string; email: string; householdName: string }) {
  const subject = `Join ${householdName} on SafeSnout`;
  const body = `You're invited to share pet care for ${householdName} on SafeSnout.\n\nOpen this link, then sign up or sign in with ${email}:\n${link}`;
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        type="button"
        variant="outline"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(link);
            toast.success("Invite link copied");
          } catch {
            toast.error("Could not copy. Long-press the link to copy it.");
          }
        }}
      >
        <Copy aria-hidden /> Copy link
      </Button>
      <Button
        variant="outline"
        render={<a href={`mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`} />}
      >
        <Mail aria-hidden /> Send email
      </Button>
    </div>
  );
}

export function AcceptInviteForm({ token }: { token: string }) {
  const [state, action] = useActionState(acceptInvite, initialFormState);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="token" value={token} />
      <FormMessage state={state} />
      <SubmitButton pendingText="Joining...">Join household</SubmitButton>
    </form>
  );
}
