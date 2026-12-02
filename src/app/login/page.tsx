import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/LoginForm";
import { getCurrentAuthContext } from "@/lib/auth/session";
import { sanitizeInternalRedirectPath } from "@/lib/security/redirect";

export const metadata: Metadata = {
  title: "Sign in",
};

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const nextPath = sanitizeInternalRedirectPath(params.next);

  const auth = await getCurrentAuthContext().catch(() => null);
  if (auth) {
    const destination =
      nextPath ??
      (auth.user.roles.includes("ADMIN")
        ? "/admin"
        : auth.user.roles.includes("CLUB_MEMBER")
          ? "/"
          : "/account");
    redirect(destination);
  }

  return (
    <section className="login-page" aria-labelledby="login-heading">
      <div className="login-page__topline">
        <Link href="/" className="login-back-link">
          <span aria-hidden="true">←</span> Back to home
        </Link>
        <p>MAGNIFICAT · LETTERS FROM CHRISTMAS</p>
      </div>
      <div className="login-card">
        <div className="login-card__story">
          <span className="login-card__star" aria-hidden="true">✦</span>
          <p className="login-card__eyebrow">Christ Music Society</p>
          <h1 id="login-heading">Welcome home, CMS family.</h1>
          <p className="login-card__message">
            Sign in to continue your Christmas story, share a memory, and take
            part in this year&apos;s celebration.
          </p>
          <p className="login-card__note">
            Portal access is for approved Club Members and Administrators.
          </p>
          <p className="mt-4 text-sm text-[#f4e5c5]">Need a club account? <Link className="font-semibold underline" href="/signup">Apply to join</Link></p>
        </div>
        <div className="login-card__form">
          <h2 id="login-form-heading">Sign in to Magnificat</h2>
          <p>Use your approved club member or administrator account.</p>
          <LoginForm nextPath={nextPath} />
        </div>
      </div>
    </section>
  );
}
