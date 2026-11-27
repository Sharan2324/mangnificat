"use client";

import { useRef, useState } from "react";
import { useHydrated } from "@/lib/hooks/use-hydrated";
import { sanitizeInternalRedirectPath } from "@/lib/security/redirect";

interface LoginFormProps {
  nextPath?: string;
}

export function LoginForm({ nextPath }: LoginFormProps) {
  const hydrated = useHydrated();
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [emailTouchedInvalid, setEmailTouchedInvalid] = useState(false);
  const [passwordTouchedInvalid, setPasswordTouchedInvalid] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);

    const emailEl = emailRef.current;
    const passwordEl = passwordRef.current;
    const emailBad = !emailEl || !emailEl.validity.valid;
    const passwordBad = !passwordEl || !passwordEl.validity.valid;

    setEmailTouchedInvalid(emailBad);
    setPasswordTouchedInvalid(passwordBad);

    if (emailBad) {
      emailEl?.focus();
      setErrorMessage("Enter a valid email address.");
      return;
    }
    if (passwordBad) {
      passwordEl?.focus();
      setErrorMessage("Enter your password.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "fetch",
        },
        body: JSON.stringify({ email, password }),
      });

      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setErrorMessage(
          json?.error?.message ?? "Sign in failed. Check your credentials."
        );
        return;
      }

      const roles: string[] = json.data?.user?.roles ?? [];
      const safeNext = sanitizeInternalRedirectPath(nextPath);
      let destination = safeNext ?? "/account";
      if (!safeNext) {
        if (roles.includes("ADMIN")) destination = "/admin";
        else if (roles.includes("CLUB_MEMBER")) destination = "/member";
        else destination = "/";
      }

      // Full document navigation flushes Next.js Client Router Cache across auth session boundaries.
      const resolvedUrl = new URL(destination, window.location.origin);
      window.location.replace(resolvedUrl.toString());
    } catch {
      setErrorMessage("Network error while signing in. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby="login-heading"
      className="space-y-5 rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
    >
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
        <label htmlFor="login-email" className="text-sm font-medium text-slate-900">
          Email address
        </label>
        <span id="login-email-hint" className="text-xs text-slate-600">
          Use your invited college or administrator email.
        </span>
        <input
          ref={emailRef}
          id="login-email"
          name="email"
          type="email"
          autoComplete="username"
          spellCheck={false}
          enterKeyHint="next"
          required
          disabled={!hydrated || submitting}
          value={email}
          aria-invalid={emailTouchedInvalid ? "true" : "false"}
          aria-describedby={
            emailTouchedInvalid
              ? "login-email-hint login-email-error"
              : "login-email-hint"
          }
          onBlur={() => {
            if (emailRef.current) {
              setEmailTouchedInvalid(!emailRef.current.validity.valid);
            }
          }}
          onChange={(e) => {
            setEmail(e.target.value);
            if (emailTouchedInvalid && e.target.validity.valid) {
              setEmailTouchedInvalid(false);
            }
          }}
          className={`form-control w-full rounded-md border px-3 py-2 text-slate-900 ${
            emailTouchedInvalid
              ? "user-invalid-fallback border-red-700"
              : "border-slate-400"
          }`}
        />
        {emailTouchedInvalid && (
          <p id="login-email-error" className="text-xs font-medium text-red-800">
            Error: Enter a valid email address.
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="login-password"
            className="text-sm font-medium text-slate-900"
          >
            Password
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
        <input
          ref={passwordRef}
          id="login-password"
          name="password"
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          enterKeyHint="done"
          required
          disabled={!hydrated || submitting}
          value={password}
          aria-invalid={passwordTouchedInvalid ? "true" : "false"}
          aria-describedby={
            passwordTouchedInvalid ? "login-password-error" : undefined
          }
          onBlur={() => {
            if (passwordRef.current) {
              setPasswordTouchedInvalid(!passwordRef.current.validity.valid);
            }
          }}
          onChange={(e) => {
            setPassword(e.target.value);
            if (passwordTouchedInvalid && e.target.validity.valid) {
              setPasswordTouchedInvalid(false);
            }
          }}
          className={`form-control w-full rounded-md border px-3 py-2 text-slate-900 ${
            passwordTouchedInvalid
              ? "user-invalid-fallback border-red-700"
              : "border-slate-400"
          }`}
        />
        {passwordTouchedInvalid && (
          <p id="login-password-error" className="text-xs font-medium text-red-800">
            Error: Password is required.
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={!hydrated || submitting}
        className="min-h-12 w-full rounded-md bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? "Signing in..." : "Sign in"}
      </button>
    </form>
  );
}
