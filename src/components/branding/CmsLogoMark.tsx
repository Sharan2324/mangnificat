"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";

export interface HeaderUserContext {
  roles: string[];
}

export function resolveSectionHomeHref(
  pathname: string | null,
  roles?: string[]
): { href: string; label: string } {
  if (pathname?.startsWith("/admin") && roles?.includes("ADMIN")) {
    return {
      href: "/admin",
      label: "Christ Music Society (CMS) — Admin Dashboard",
    };
  }
  if (
    pathname?.startsWith("/member") &&
    (roles?.includes("CLUB_MEMBER") || roles?.includes("ADMIN"))
  ) {
    return {
      href: "/member",
      label: "Christ Music Society (CMS) — Club Member Portal",
    };
  }
  return {
    href: "/",
    label: "Christ Music Society (CMS) — Magnificate Home",
  };
}

export function CmsLogoMark({
  userRoles,
}: {
  userRoles?: string[];
}) {
  const pathname = usePathname();
  const target = resolveSectionHomeHref(pathname, userRoles);

  return (
    <Link
      href={target.href}
      className="group inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-[#D6B477] bg-[#FDF8EE] px-2.5 py-1 text-[#2B151D] shadow-sm transition-colors hover:bg-[#F7ECDC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8CEA0]"
    >
      <Image
        src="/branding/cms-logo-animated.svg"
        alt={target.label}
        width={426}
        height={432}
        unoptimized
        loading="eager"
        className="h-8 w-8 shrink-0 object-contain sm:h-9 sm:w-9"
      />
      <span className="hidden pr-1 text-xs font-semibold tracking-wide text-[#54182F] sm:inline">
        CMS
      </span>
    </Link>
  );
}
