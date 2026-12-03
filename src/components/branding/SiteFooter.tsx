"use client";

import { usePathname } from "next/navigation";
import Image from "next/image";

export function SiteFooter() {
  const pathname = usePathname();
  if (pathname === "/login") return null;

  return (
    <footer className="site-footer">
      <div className="site-footer__inner">
        <div className="site-footer__brand">
          <div className="site-footer__brand-logo">
            <Image
              src="/branding/swo-logo.png"
              alt="Student Welfare Office, Delhi NCR Campus"
              width={96}
              height={96}
              className="h-full w-full rounded-full object-contain p-1"
            />
          </div>
          <p className="site-footer__office-name">Student Welfare Office</p>
          <p className="site-footer__eyebrow">Christ Music Society · CMS</p>
          <h2>Magnificat</h2>
          <p>Letters from Christmas</p>
        </div>
        <div className="site-footer__details">
          <div>
            <h3>Event</h3>
            <p>December 12, 2026</p>
            <p>11:00 AM ONWARDS</p>
          </div>
          <div>
            <h3>Venue</h3>
            <p>Main Auditorium</p>
            <p>A Block</p>
          </div>
          <div>
            <h3>Follow CMS</h3>
            <p className="site-footer__socials" aria-label="Christ Music Society social media">
              <a href="https://ncr.christuniversity.in/" target="_blank" rel="noopener noreferrer" aria-label="CHRIST Delhi NCR website" title="Website"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18" /></svg></a>
              <a href="https://www.youtube.com/@christuniversitydelhincr" target="_blank" rel="noopener noreferrer" aria-label="Christ University Delhi NCR on YouTube" title="YouTube"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21.2 7.1a2.7 2.7 0 0 0-1.9-1.9C17.6 4.7 12 4.7 12 4.7s-5.6 0-7.3.5a2.7 2.7 0 0 0-1.9 1.9A28 28 0 0 0 2.3 12a28 28 0 0 0 .5 4.9 2.7 2.7 0 0 0 1.9 1.9c1.7.5 7.3.5 7.3.5s5.6 0 7.3-.5a2.7 2.7 0 0 0 1.9-1.9 28 28 0 0 0 .5-4.9 28 28 0 0 0-.5-4.9Z" /><path d="m10 15.3 5.2-3.3L10 8.7v6.6Z" fill="currentColor" stroke="none" /></svg></a>
              <a href="https://www.instagram.com/cu.cms.dnc/" target="_blank" rel="noopener noreferrer" aria-label="Christ Music Society on Instagram" title="Instagram"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.2" y="3.2" width="17.6" height="17.6" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.7" cy="6.5" r="1" fill="currentColor" stroke="none" /></svg></a>
            </p>
          </div>
        </div>
        <p className="site-footer__copyright">© All Rights Reserved — Christ Music Society</p>
      </div>
    </footer>
  );
}
