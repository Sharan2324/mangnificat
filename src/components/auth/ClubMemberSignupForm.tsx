"use client";

import { useState } from "react";

export function ClubMemberSignupForm() {
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setMessage(null);
    setError(null);
    setSubmitting(true);
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/auth/club-member-applications", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Requested-With": "fetch" },
        body: JSON.stringify({
          name: form.get("name"),
          email: form.get("email"),
          password: form.get("password"),
        }),
      });
      const json = await response.json().catch(() => null);
      if (!response.ok || !json?.ok) {
        setError(json?.error?.message ?? "Could not submit your application. Please try again.");
        return;
      }
      setMessage("Your application was submitted. An administrator will review your club membership before your account is activated.");
      formElement.reset();
    } catch {
      setError("Network error while submitting your application. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} aria-labelledby="signup-form-heading" className="login-form space-y-5">
      <div role="alert" aria-live="polite" className={error ? "rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900" : "visually-hidden"}>{error ?? ""}</div>
      <div role="status" aria-live="polite" className={message ? "rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900" : "visually-hidden"}>{message ?? ""}</div>
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-[#4b2330]">
        Full name
        <input name="name" type="text" autoComplete="name" minLength={2} maxLength={120} required className="form-control w-full rounded-md border border-[#d5bd91] px-3 py-2 text-slate-900" />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-[#4b2330]">
        Email address
        <input name="email" type="email" autoComplete="email" maxLength={254} required className="form-control w-full rounded-md border border-[#d5bd91] px-3 py-2 text-slate-900" />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-[#4b2330]">
        Create password
        <span className="text-xs font-normal text-[#765a5e]">At least 10 characters with uppercase, lowercase, and a number.</span>
        <input name="password" type="password" autoComplete="new-password" minLength={10} maxLength={128} required className="form-control w-full rounded-md border border-[#d5bd91] px-3 py-2 text-slate-900" />
      </label>
      <button type="submit" disabled={submitting} className="login-form__submit min-h-12 w-full rounded-md px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60">
        {submitting ? "Submitting..." : "Submit for approval"}
      </button>
    </form>
  );
}
