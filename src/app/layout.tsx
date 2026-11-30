import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentAuthContext } from "@/lib/auth/session";
import { canAccessClubCommunityAndGallery } from "@/lib/permissions/policy";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { AnimationPreferenceProvider } from "@/components/branding/AnimationPreferenceProvider";
import { CmsLogoMark } from "@/components/branding/CmsLogoMark";
import { InitialBootScreen } from "@/components/branding/InitialBootScreen";
import { SnowfallOverlay } from "@/components/branding/SnowfallOverlay";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Magnificat 2026",
    template: "%s | Magnificat",
  },
  description:
    "Magnificat 2026 — Letters from Christmas · Presented by Student Welfare Office and Christ Music Society, CHRIST (Deemed to be University), Delhi NCR Campus",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  let authUser: { name: string; roles: string[] } | null = null;
  let canAccessClubSpaces = false;
  try {
    const auth = await getCurrentAuthContext();
    if (auth) {
      authUser = { name: auth.user.name, roles: auth.user.roles };
      canAccessClubSpaces = canAccessClubCommunityAndGallery(auth.user);
    }
  } catch {
    // Allow static error pages/build time rendering when DB env is absent
    authUser = null;
    canAccessClubSpaces = false;
  }

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var d=document.documentElement;var markLoaded=function(){d.dataset.bootLoaded='1';};if(document.readyState==='complete'){markLoaded();}else{window.addEventListener('load',markLoaded,{once:true});}document.addEventListener('error',function(e){var t=e.target;if(t&&t.tagName==='IMG'&&t.dataset&&t.dataset.cmsBootLogo==='true'&&t.parentElement){t.parentElement.dataset.logoFailed='true';}},true);if(sessionStorage.getItem('magnificate:boot-seen')==='1'){d.dataset.bootSeen='1';var strip=function(){var n=document.querySelector('[data-initial-boot-screen=\"true\"]');if(!n)return false;n.style.display='none';n.setAttribute('data-boot-phase','dismissed');n.removeAttribute('role');n.removeAttribute('aria-busy');n.setAttribute('aria-hidden','true');return true;};if(!strip()&&typeof MutationObserver==='function'){var ob=new MutationObserver(function(){if(strip()){ob.disconnect();}});ob.observe(d,{childList:true,subtree:true});document.addEventListener('DOMContentLoaded',function(){ob.disconnect();},{once:true});}}}catch(e){}",
          }}
        />
      </head>
      <body className="flex min-h-screen flex-col bg-[#FDF8EE] text-[#2B151D] antialiased">
        <AnimationPreferenceProvider>
          <InitialBootScreen />
          <SnowfallOverlay />
          <header className="border-b-2 border-[#D6B477] bg-[#54182F] text-[#FDF8EE]">
            <a href="#main-content" className="skip-link visually-hidden">
              Skip to main content
            </a>
            <div className="relative z-30 mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3">
            <div className="flex flex-wrap items-center gap-3">
              <CmsLogoMark userRoles={authUser?.roles} />
              <div className="flex flex-wrap items-center gap-2.5">
                <Link
                  href="/"
                  className="storybook-heading text-xl font-bold tracking-tight text-[#E8CEA0] hover:text-[#FDF8EE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8CEA0]"
                >
                  Magnificat 2026
                </Link>
                <span className="rounded-full border border-[#D6B477]/80 bg-[#3B0F20] px-2.5 py-0.5 text-xs font-semibold text-[#E8CEA0]">
                  Letters from Christmas · Christmas Festival
                </span>
              </div>
            </div>

            <nav aria-label="Primary">
              <ul className="flex flex-wrap items-center gap-1.5 text-sm font-medium sm:gap-2">
                <li>
                  <Link
                    href="/"
                    className="inline-flex min-h-11 items-center rounded px-2.5 text-[#FDF8EE] hover:bg-[#6E223F] hover:text-[#E8CEA0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8CEA0]"
                  >
                    Overview
                  </Link>
                </li>
                <li>
                  <Link
                    href="/countdown"
                    className="inline-flex min-h-11 items-center rounded px-2.5 text-[#FDF8EE] hover:bg-[#6E223F] hover:text-[#E8CEA0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8CEA0]"
                  >
                    Countdown
                  </Link>
                </li>
                <li>
                  <Link
                    href="/christmas-tree"
                    prefetch={false}
                    className="inline-flex min-h-11 items-center rounded px-2.5 text-[#FDF8EE] hover:bg-[#6E223F] hover:text-[#E8CEA0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8CEA0]"
                  >
                    Christmas Tree
                  </Link>
                </li>
                <li>
                  <Link
                    href="/events"
                    className="inline-flex min-h-11 items-center rounded px-2.5 text-[#FDF8EE] hover:bg-[#6E223F] hover:text-[#E8CEA0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8CEA0]"
                  >
                    Events
                  </Link>
                </li>
                {canAccessClubSpaces && (
                  <>
                    <li>
                      <Link
                        href="/community"
                        className="inline-flex min-h-11 items-center rounded px-2.5 text-[#FDF8EE] hover:bg-[#6E223F] hover:text-[#E8CEA0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8CEA0]"
                      >
                        Community
                      </Link>
                    </li>
                    <li>
                      <Link
                        href="/gallery"
                        className="inline-flex min-h-11 items-center rounded px-2.5 text-[#FDF8EE] hover:bg-[#6E223F] hover:text-[#E8CEA0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8CEA0]"
                      >
                        Gallery
                      </Link>
                    </li>
                  </>
                )}
                <li>
                  <Link
                    href="/schedule"
                    className="inline-flex min-h-11 items-center rounded px-2.5 text-[#FDF8EE] hover:bg-[#6E223F] hover:text-[#E8CEA0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8CEA0]"
                  >
                    Schedule
                  </Link>
                </li>
                <li>
                  <Link
                    href="/announcements"
                    className="inline-flex min-h-11 items-center rounded px-2.5 text-[#FDF8EE] hover:bg-[#6E223F] hover:text-[#E8CEA0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8CEA0]"
                  >
                    Announcements
                  </Link>
                </li>
                {authUser ? (
                  <>
                    <li>
                      <Link
                        href="/account"
                        className="inline-flex min-h-11 items-center rounded px-2.5 text-[#FDF8EE] hover:bg-[#6E223F] hover:text-[#E8CEA0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8CEA0]"
                      >
                        Account ({authUser.name})
                      </Link>
                    </li>
                    {authUser.roles.includes("ADMIN") && (
                      <li>
                        <Link
                          href="/admin"
                          className="inline-flex min-h-11 items-center rounded px-2.5 text-[#E8CEA0] hover:bg-[#6E223F] hover:text-[#FDF8EE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8CEA0]"
                        >
                          Admin
                        </Link>
                      </li>
                    )}
                    {authUser.roles.includes("CLUB_MEMBER") && (
                      <li>
                        <Link
                          href="/member"
                          className="inline-flex min-h-11 items-center rounded px-2.5 text-[#E8CEA0] hover:bg-[#6E223F] hover:text-[#FDF8EE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8CEA0]"
                        >
                          Member
                        </Link>
                      </li>
                    )}
                    <li>
                      <LogoutButton />
                    </li>
                  </>
                ) : (
                  <li>
                    <Link
                      href="/login"
                      className="inline-flex min-h-11 items-center rounded-md border border-[#E8CEA0] bg-[#D6B477] px-4 font-semibold text-[#340B1A] hover:bg-[#E8CEA0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FDF8EE]"
                    >
                      Sign in
                    </Link>
                  </li>
                )}
              </ul>
            </nav>
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-6xl flex-1 px-4 py-4 sm:py-8"
        >
          {children}
        </main>

        <footer className="border-t-2 border-[#D6B477] bg-[#54182F] text-[#E8CEA0]">
          <div className="relative z-30 mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs">
            <span>
              Magnificat 2026 — Letters from Christmas · Student Welfare Office &amp; Christ Music Society
            </span>
            <span className="text-[#FDF8EE]/90">
              CHRIST (Deemed to be University), Delhi NCR Campus · Invite-only portal access
            </span>
          </div>
        </footer>
        </AnimationPreferenceProvider>
      </body>
    </html>
  );
}
