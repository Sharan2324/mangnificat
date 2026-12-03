import type { Metadata } from "next";
import { Bodoni_Moda, Cormorant_Garamond, Pinyon_Script } from "next/font/google";
import Script from "next/script";
import { getCurrentAuthContext } from "@/lib/auth/session";
import { AnimationPreferenceProvider } from "@/components/branding/AnimationPreferenceProvider";
import { GlassSiteNavigation } from "@/components/branding/GlassSiteNavigation";
import { SiteFooter } from "@/components/branding/SiteFooter";
import { InitialBootScreen } from "@/components/branding/InitialBootScreen";
import { SnowfallOverlay } from "@/components/branding/SnowfallOverlay";
import "./globals.css";

const bodoniModa = Bodoni_Moda({
  weight: "variable",
  style: ["normal", "italic"],
  subsets: ["latin"],
  display: "swap",
  variable: "--font-bodoni-moda",
});

const cormorantGaramond = Cormorant_Garamond({
  weight: "variable",
  style: ["normal", "italic"],
  subsets: ["latin"],
  display: "swap",
  variable: "--font-cormorant-garamond",
});

const pinyonScript = Pinyon_Script({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
  variable: "--font-pinyon-script",
});

export const metadata: Metadata = {
  title: {
    default: "Magnificat 2026",
    template: "%s | Magnificat",
  },
  description:
    "Magnificat 2026 — Letters from Christmas · Presented by Student Welfare Office and Christ Music Society, CHRIST (Deemed to be University), Delhi NCR Campus",
  icons: {
    icon: "/branding/swo-logo-tab.png",
    shortcut: "/branding/swo-logo-tab.png",
    apple: "/branding/swo-logo-tab.png",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  let authUser: { name: string; roles: string[] } | null = null;
  try {
    const auth = await getCurrentAuthContext();
    if (auth) {
      authUser = { name: auth.user.name, roles: auth.user.roles };
    }
  } catch {
    // Allow static error pages/build time rendering when DB env is absent
    authUser = null;
  }

  return (
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning className={`${bodoniModa.variable} ${cormorantGaramond.variable} ${pinyonScript.variable}`}>
      <head>
        <Script
          id="magnificate-initial-boot-state"
          strategy="beforeInteractive"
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
          <header className="text-[#FDF8EE]">
            <a href="#main-content" className="skip-link visually-hidden">
              Skip to main content
            </a>
            <GlassSiteNavigation user={authUser} />
          </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-6xl flex-1 px-4 py-4 sm:py-8"
        >
          {children}
        </main>

        <SiteFooter />
        </AnimationPreferenceProvider>
      </body>
    </html>
  );
}
