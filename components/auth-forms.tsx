"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestPasswordReset, signIn, signUp, updatePassword } from "@/app/actions/auth";
import { FieldError, FormMessage } from "@/components/form-message";
import { SubmitButton } from "@/components/submit-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { initialFormState } from "@/lib/form";

function withNext(path: string, next?: string) {
  return next ? `${path}?next=${encodeURIComponent(next)}` : path;
}

export function SignInForm({ next, linkError }: { next?: string; linkError?: boolean }) {
  const [state, action] = useActionState(signIn, initialFormState);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Sign in</CardTitle>
        <CardDescription>Welcome back. Your household is waiting.</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={action} className="flex flex-col gap-4">
          <input type="hidden" name="next" value={next ?? ""} />
          {linkError && !state.error && (
            <FormMessage state={{ error: "That link is invalid or has expired. Please try again." }} />
          )}
          <FormMessage state={state} />
          <div className="grid gap-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" autoComplete="email" required />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="password">Password</Label>
            <Input id="password" name="password" type="password" autoComplete="current-password" required />
          </div>
          <SubmitButton pendingText="Signing in...">Sign in</SubmitButton>
          <div className="flex flex-col gap-1 text-center text-sm">
            <Link className="inline-flex min-h-11 items-center justify-center underline" href="/forgot-password">
              Forgot your password?
            </Link>
            <Link className="inline-flex min-h-11 items-center justify-center underline" href={withNext("/sign-up", next)}>
              New here? Create an account
            </Link>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export function SignUpForm({ next }: { next?: string }) {
  const [state, action] = useActionState(signUp, initialFormState);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Create your account</CardTitle>
        <CardDescription>Then create a household or join one from an invite link.</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={action} className="flex flex-col gap-4">
          <input type="hidden" name="next" value={next ?? ""} />
          <FormMessage state={state} />
          <div className="grid gap-2">
            <Label htmlFor="display_name">Your name</Label>
            <Input id="display_name" name="display_name" autoComplete="name" required aria-describedby="display_name-error" />
            <FieldError state={state} name="display_name" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" autoComplete="email" required aria-describedby="email-error" />
            <FieldError state={state} name="email" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="password">Password (8+ characters)</Label>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              aria-describedby="password-error"
            />
            <FieldError state={state} name="password" />
          </div>
          <SubmitButton pendingText="Creating account...">Create account</SubmitButton>
          <Link className="inline-flex min-h-11 items-center justify-center text-sm underline" href={withNext("/sign-in", next)}>
            Already have an account? Sign in
          </Link>
        </form>
      </CardContent>
    </Card>
  );
}

export function ForgotPasswordForm() {
  const [state, action] = useActionState(requestPasswordReset, initialFormState);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Reset your password</CardTitle>
        <CardDescription>We will email you a link to choose a new password.</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={action} className="flex flex-col gap-4">
          <FormMessage state={state} />
          <div className="grid gap-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" autoComplete="email" required />
          </div>
          <SubmitButton pendingText="Sending...">Send reset link</SubmitButton>
          <Link className="inline-flex min-h-11 items-center justify-center text-sm underline" href="/sign-in">
            Back to sign in
          </Link>
        </form>
      </CardContent>
    </Card>
  );
}

export function ResetPasswordForm() {
  const [state, action] = useActionState(updatePassword, initialFormState);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Choose a new password</CardTitle>
      </CardHeader>
      <CardContent>
        <form action={action} className="flex flex-col gap-4">
          <FormMessage state={state} />
          <div className="grid gap-2">
            <Label htmlFor="password">New password (8+ characters)</Label>
            <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="confirm">Confirm new password</Label>
            <Input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={8} required />
          </div>
          <SubmitButton pendingText="Saving...">Save password</SubmitButton>
        </form>
      </CardContent>
    </Card>
  );
}
