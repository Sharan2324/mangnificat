"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { CmsLogoMark } from "@/components/branding/CmsLogoMark";
import styles from "./GlassSiteNavigation.module.css";

type NavigationUser = { name: string; roles: string[] } | null;

const NAV_SECTIONS = ["home", "about"] as const;

export function GlassSiteNavigation({ user }: { user: NavigationUser }) {
  const pathname = usePathname();
  const [observedSection, setObservedSection] = useState("home");
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const isAuthenticated = Boolean(user);
  const activeSection = pathname === "/" ? observedSection : "";

  useEffect(() => {
    if (pathname !== "/") {
      return;
    }

    const sectionIds = isAuthenticated ? ["home"] : NAV_SECTIONS;
    const sections = sectionIds.map((id) => document.getElementById(id)).filter(
      (section): section is HTMLElement => section !== null
    );
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visible?.target.id) setObservedSection(visible.target.id);
      },
      { rootMargin: "-34% 0px -56% 0px", threshold: 0 }
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [pathname, isAuthenticated]);

  useEffect(() => {
    if (!profileOpen) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!profileRef.current?.contains(event.target as Node)) setProfileOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setProfileOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [profileOpen]);

  const homeHref = pathname === "/" ? "#home" : "/#home";
  const aboutHref = pathname === "/" ? "#about" : "/#about";

  return (
    <div className={styles.bar}>
      <div className={styles.inner}>
        <div className={styles.brand}>
          <CmsLogoMark userRoles={user?.roles} />
          <span className={styles.brandDivider} aria-hidden="true" />
        </div>

        <nav className={styles.nav} aria-label="Primary">
          <Link
            href={homeHref}
            aria-current={activeSection === "home" ? "location" : undefined}
            className={`${styles.navLink} ${activeSection === "home" ? styles.active : ""}`}
          >
            Home
          </Link>
          {!user && (
            <Link
              href={aboutHref}
              aria-current={activeSection === "about" ? "location" : undefined}
              className={`${styles.navLink} ${activeSection === "about" ? styles.active : ""}`}
            >
              About
            </Link>
          )}
          <Link
            href="/gallery"
            aria-current={pathname.startsWith("/gallery") ? "page" : undefined}
            className={`${styles.navLink} ${pathname.startsWith("/gallery") ? styles.active : ""}`}
          >
            Gallery
          </Link>
          {user ? (
            <div className={styles.profile} ref={profileRef}>
              <button
                type="button"
                className={styles.profileButton}
                aria-label={`Open profile menu for ${user.name}`}
                aria-haspopup="true"
                aria-expanded={profileOpen}
                aria-controls="site-profile-menu"
                onClick={() => setProfileOpen((open) => !open)}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true" className={styles.profileIcon}>
                  <path d="M12 12a4.1 4.1 0 1 0 0-8.2 4.1 4.1 0 0 0 0 8.2Zm0 2.1c-4.05 0-7.3 2.06-7.3 4.6v1.4h14.6v-1.4c0-2.54-3.25-4.6-7.3-4.6Z" />
                </svg>
              </button>
              {profileOpen && (
                <div className={styles.menu} id="site-profile-menu">
                  <p className={styles.menuName}>{user.name}</p>
                  <Link href="/account" onClick={() => setProfileOpen(false)}>
                    Account
                  </Link>
                  {user.roles.includes("CLUB_MEMBER") && (
                    <Link href="/member" onClick={() => setProfileOpen(false)}>
                      Member portal
                    </Link>
                  )}
                  {user.roles.includes("ADMIN") && (
                    <Link href="/admin" onClick={() => setProfileOpen(false)}>
                      Admin portal
                    </Link>
                  )}
                  <div className={styles.menuLogout}>
                    <LogoutButton />
                  </div>
                </div>
              )}
            </div>
          ) : (
            <Link href="/login" className={styles.loginLink}>
              Login
            </Link>
          )}
        </nav>
      </div>
    </div>
  );
}
