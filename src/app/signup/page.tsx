import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ClubMemberSignupForm } from "@/components/auth/ClubMemberSignupForm";
import { getCurrentAuthContext } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Club Member Application" };
export const dynamic = "force-dynamic";

export default async function ClubMemberSignupPage() {
  const auth = await getCurrentAuthContext().catch(() => null);
  if (auth) redirect("/");

  return (
    <section className="login-page" aria-labelledby="signup-heading">
      <div className="login-page__topline">
        <Link href="/" className="login-back-link"><span aria-hidden="true">←</span> Back to home</Link>
        <p>MAGNIFICAT · LETTERS FROM CHRISTMAS</p>
      </div>
      <div className="login-card">
        <div className="login-card__story">
          <span className="login-card__star" aria-hidden="true">✦</span>
          <p className="login-card__eyebrow">Christ Music Society</p>
          <h1 id="signup-heading">Join the CMS family.</h1>
          <p className="login-card__message">Create your account application. An administrator will review your club membership before access is activated.</p>
          <p className="login-card__note">You can sign in after your application is approved.</p>
        </div>
        <div className="login-card__form">
          <h2 id="signup-form-heading">Club member sign up</h2>
          <p>Use the email address you want associated with your member account.</p>
          <ClubMemberSignupForm />
          <p className="mt-5 text-sm text-[#765a5e]">Already have an account? <Link className="font-semibold text-[#76263f] underline" href="/login">Sign in</Link></p>
        </div>
      </div>
    </section>
  );
}
