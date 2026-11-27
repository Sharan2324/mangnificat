"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useHydrated } from "@/lib/hooks/use-hydrated";

interface InviteAcceptFormProps {
  token: string;
  email: string;
  roleKey: string;
  initialName?: string | null;
  initialStudentId?: string | null;
  initialDepartment?: string | null;
}

export function InviteAcceptForm({
  token,
  email,
  roleKey,
  initialName,
  initialStudentId,
  initialDepartment,
}: InviteAcceptFormProps) {
  const hydrated = useHydrated();
  const nameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(initialName ?? "");
  const [studentIdentifier, setStudentIdentifier] = useState(
    initialStudentId ?? ""
  );
  const [department, setDepartment] = useState(initialDepartment ?? "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);

    if (!nameRef.current?.validity.valid) {
      nameRef.current?.focus();
      setErrorMessage("Enter your full name (at least 2 characters).");
      return;
    }
    if (!passwordRef.current?.validity.valid) {
      passwordRef.current?.focus();
      setErrorMessage("Password does not meet all security requirements.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/invitations/accept", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "fetch",
        },
        body: JSON.stringify({
          token,
          name,
          password,
          ...(studentIdentifier.trim()
            ? { studentIdentifier: studentIdentifier.trim() }
            : {}),
          ...(department.trim() ? { department: department.trim() } : {}),
        }),
      });

      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setErrorMessage(
          json?.error?.message ?? "Could not complete account setup."
        );
        return;
      }

      setCompleted(true);
    } catch {
      setErrorMessage("Network error while activating account.");
    } finally {
      setSubmitting(false);
    }
  }

  if (completed) {
    return (
      <div
        role="status"
        className="space-y-4 rounded-lg border border-emerald-300 bg-emerald-50 p-6 text-emerald-950"
      >
        <h2 className="text-lg font-semibold">Account activated</h2>
        <p className="text-sm">
          Your account for <strong>{email}</strong> ({roleKey}) is now active.
          Sign in to continue.
        </p>
        <Link
          href="/login"
          className="inline-flex min-h-11 items-center rounded-md bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800"
        >
          Go to Sign in
        </Link>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby="invite-heading"
      className="space-y-5 rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
    >
      <div className="rounded-md bg-slate-100 p-3 text-sm text-slate-800">
        <p>
          <strong>Invited email:</strong> {email}
        </p>
        <p>
          <strong>Assigned role:</strong> {roleKey}
        </p>
      </div>

      <div
        role="alert"
        aria-live="assertive"
        className={
          errorMessage
            ? "rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900"
            : "visually-hidden"
        }
      >
        {errorMessage ?? ""}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="invite-name" className="text-sm font-medium text-slate-900">
          Full name
        </label>
        <input
          ref={nameRef}
          id="invite-name"
          name="name"
          type="text"
          autoComplete="name"
          required
          minLength={2}
          maxLength={120}
          disabled={!hydrated || submitting}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="form-control w-full rounded-md border border-slate-400 px-3 py-2 text-slate-900"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="invite-student-id"
          className="text-sm font-medium text-slate-900"
        >
          Student ID (optional)
        </label>
        <input
          id="invite-student-id"
          name="studentIdentifier"
          type="text"
          maxLength={64}
          disabled={!hydrated || submitting}
          value={studentIdentifier}
          onChange={(e) => setStudentIdentifier(e.target.value)}
          className="form-control w-full rounded-md border border-slate-400 px-3 py-2 text-slate-900"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="invite-department"
          className="text-sm font-medium text-slate-900"
        >
          Department (optional)
        </label>
        <input
          id="invite-department"
          name="department"
          type="text"
          maxLength={120}
          disabled={!hydrated || submitting}
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
          className="form-control w-full rounded-md border border-slate-400 px-3 py-2 text-slate-900"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="invite-password"
            className="text-sm font-medium text-slate-900"
          >
            Create password
          </label>
          <button
            type="button"
            aria-pressed={showPassword}
            aria-label={showPassword ? "Hide password" : "Show password"}
            onClick={() => setShowPassword((prev) => !prev)}
            className="min-h-11 rounded px-2 text-xs font-medium text-blue-800 hover:bg-blue-50"
          >
            {showPassword ? "Hide password" : "Show password"}
          </button>
        </div>
        <ul id="invite-password-rules" className="list-disc pl-5 text-xs text-slate-600">
          <li>At least 10 characters</li>
          <li>At least one uppercase letter, one lowercase letter, and one number</li>
        </ul>
        <input
          ref={passwordRef}
          id="invite-password"
          name="password"
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          required
          minLength={10}
          pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).{10,}"
          aria-describedby="invite-password-rules"
          disabled={!hydrated || submitting}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="form-control w-full rounded-md border border-slate-400 px-3 py-2 text-slate-900"
        />
      </div>

      <button
        type="submit"
        disabled={!hydrated || submitting}
        className="min-h-12 w-full rounded-md bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
      >
        {submitting ? "Activating account..." : "Activate account"}
      </button>
    </form>
  );
}
