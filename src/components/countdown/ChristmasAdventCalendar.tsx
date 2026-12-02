"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAnimationPreference } from "@/components/branding/AnimationPreferenceProvider";
import type { ChristmasAdventCalendarSnapshot } from "@/lib/festival/christmas-advent";
import { MAX_BROWSER_TIMEOUT_MS } from "@/lib/festival/countdown-sync";
import styles from "./ChristmasAdventCalendar.module.css";

const DOOR_OPEN_DURATION_MS = 720;

export function ChristmasAdventCalendar({
  snapshot,
  canTogglePreview = false,
  previewMode = false,
  canOpenEvents = false,
  isSignedIn = false,
}: {
  snapshot: ChristmasAdventCalendarSnapshot;
  canTogglePreview?: boolean;
  previewMode?: boolean;
  canOpenEvents?: boolean;
  isSignedIn?: boolean;
}) {
  const router = useRouter();

  useEffect(() => {
    const targetMs = snapshot.nextUnlockAtMs;
    if (targetMs === null) return;

    const clockOffsetMs = snapshot.serverNowMs - Date.now();
    let timerId: number | null = null;
    let cancelled = false;

    const scheduleNext = () => {
      if (cancelled) return;
      const remaining = targetMs - (Date.now() + clockOffsetMs);
      if (remaining <= 0) {
        router.refresh();
        return;
      }

      const waitMs = Math.min(remaining, MAX_BROWSER_TIMEOUT_MS);
      timerId = window.setTimeout(() => {
        if (cancelled) return;
        if (remaining > MAX_BROWSER_TIMEOUT_MS) {
          scheduleNext();
        } else {
          router.refresh();
        }
      }, waitMs);
    };

    scheduleNext();

    return () => {
      cancelled = true;
      if (timerId !== null) {
        window.clearTimeout(timerId);
      }
    };
  }, [router, snapshot.nextUnlockAtMs, snapshot.serverNowMs]);

  return (
    <section
      id="advent-calendar"
      className={styles.scene}
      aria-labelledby="advent-title"
    >
      <div className={styles.sceneContent}>
        <header className={styles.header}>
          {canTogglePreview && (
            <Link
              className={styles.previewToggle}
              href={previewMode ? "/" : "/?preview=1"}
            >
              {previewMode ? "Exit event preview" : "Admin: preview all events"}
            </Link>
          )}
          {previewMode && (
            <p className={styles.previewNotice} role="status">
              Admin preview is on. All nine event doors are temporarily open for testing.
            </p>
          )}
          <p className={styles.eyebrow}>Magnificat 2026</p>
          <h1 className={styles.title} id="advent-title">
            DECEMBER TO REMEMBER
          </h1>
          <p className={styles.intro}>
            A little note for every day,
            <br />
            a little magic in every memory.
          </p>
          <p className={styles.timezone}>
            Doors unlock at midnight Asia/Kolkata · Today: {snapshot.currentIstDate}
          </p>
        </header>

        <ol className={styles.grid} aria-label="Nine Christmas event doors">
          {snapshot.events.map((event) => (
            <AdventDoor
              key={event.slug}
              event={event}
              previewMode={previewMode}
              canOpenEvents={canOpenEvents}
              isSignedIn={isSignedIn}
            />
          ))}
        </ol>

        <p className={styles.footerNote}>
          Once a letter opens, it stays here for you to revisit.
        </p>
      </div>
    </section>
  );
}

function AdventDoor({
  event,
  previewMode,
  canOpenEvents,
  isSignedIn,
}: {
  event: ChristmasAdventCalendarSnapshot["events"][number];
  previewMode: boolean;
  canOpenEvents: boolean;
  isSignedIn: boolean;
}) {
  const router = useRouter();
  const { effectiveAnimationsEnabled } = useAnimationPreference();
  const [opening, setOpening] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    []
  );

  function openDoor() {
    if (opening || !event.isUnlocked || !canOpenEvents) return;

    if (!effectiveAnimationsEnabled) {
      router.push(`/events/${event.slug}${previewMode ? "?preview=1" : ""}`);
      return;
    }

    setOpening(true);
    timerRef.current = window.setTimeout(
      () => router.push(`/events/${event.slug}${previewMode ? "?preview=1" : ""}`),
      DOOR_OPEN_DURATION_MS
    );
  }

  const doorFace = (
    <span className={`${styles.doorFace} ${opening ? styles.opening : ""}`}>
      <span className={styles.doorTrim} />
      <span className={styles.doorHingeTop} />
      <span className={styles.doorHingeBottom} />
      <span className={styles.doorNumberPlate}>
        <span className={styles.doorNumber}>{event.day}</span>
      </span>
      <span className={styles.doorHandle} />
    </span>
  );

  return (
    <li className={styles.doorItem}>
      <div className={styles.doorFrame} data-locked={!event.isUnlocked || !canOpenEvents}>
        <span className={styles.warmReveal} aria-hidden="true" />
        {event.isUnlocked && canOpenEvents ? (
          <button
            type="button"
            className={styles.doorButton}
            onClick={openDoor}
            disabled={opening}
            aria-label={`Open Day ${event.day}: ${event.title ?? "event"}`}
            aria-busy={opening}
          >
            {doorFace}
          </button>
        ) : (
          <div className={styles.lockedDoor} aria-hidden="true">
            {doorFace}
          </div>
        )}
      </div>
      <h2 className={styles.eventTitle}>
        {event.isUnlocked ? (
          <>
            <span className="sr-only">Day {event.day}: </span>
            {event.title}
          </>
        ) : (
          <span className="sr-only">Day {event.day}: locked event</span>
        )}
      </h2>
      {event.isUnlocked && !canOpenEvents && !isSignedIn ? (
        <Link
          className={`${styles.unlockStatus} underline underline-offset-2 hover:text-white`}
          href={`/login?next=${encodeURIComponent(`/events/${event.slug}`)}`}
        >
          Club members only · Sign in to open
        </Link>
      ) : (
        <p className={styles.unlockStatus}>
          {event.isUnlocked
            ? canOpenEvents
              ? `Available · ${event.unlockLabel}`
              : "Club members only"
            : `Locked · Opens ${event.unlockLabel}`}
        </p>
      )}
    </li>
  );
}
