import type { Metadata } from "next";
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
    redirect(nextPath ?? "/account");
  }

  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 id="login-heading" className="text-2xl font-bold text-slate-900">
        Sign in to Magnificate
      </h1>
      <p className="text-sm text-slate-700">
        Public festival browsing requires no sign-in. Portal login is restricted
        to invited Club Member and Administrator accounts.
      </p>
      <LoginForm nextPath={nextPath} />
    </div>
  );
}
