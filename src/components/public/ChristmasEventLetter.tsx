import Link from "next/link";
import type { ChristmasAdventEvent } from "@/lib/festival/christmas-advent";
import { App as OrnateVintageLetterTransition } from "./OrnateVintageLetterTransition";
import styles from "./ChristmasEventLetter.module.css";

export function ChristmasEventLetter({
  event,
  displayName,
  previewMode = false,
}: {
  event: ChristmasAdventEvent;
  displayName: string | null;
  previewMode?: boolean;
}) {
  const greeting = displayName?.trim() ? `Dear ${displayName.trim()},` : "Dear friend,";

  return (
    <div className={styles.page}>
      <Link
        href={previewMode ? "/?preview=1#advent-calendar" : "/#advent-calendar"}
        className={styles.closeLink}
        aria-label="Close this letter and return to the event calendar"
      >
        <span aria-hidden="true">×</span>
        <span>Close</span>
      </Link>

      <article className={styles.letter} aria-labelledby="event-letter-title">
        <p className={styles.letterNumber}>
          Letter {String(event.day).padStart(2, "0")} · {event.unlockLabel}
        </p>
        <h1 className={styles.title} id="event-letter-title">
          {event.letterHeading}
        </h1>
        <p className={styles.tagline}>{event.tagline}</p>

        <OrnateVintageLetterTransition
          day={event.day}
          heading={event.letterHeading}
          greeting={greeting}
          paragraphs={event.paragraphs}
          closing={event.signoff}
          signature="Team Magnificat 2026"
        />

        <p className={styles.greeting}>{greeting}</p>
        <div className={styles.copy}>
          {event.paragraphs.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>
        <p className={styles.signoff}>
          {event.signoff}
          <br />
          <strong>Team Magnificat 2026</strong>
        </p>
        <p className={styles.eventDate}>Event {event.day}: {event.title}</p>
      </article>
    </div>
  );
}
