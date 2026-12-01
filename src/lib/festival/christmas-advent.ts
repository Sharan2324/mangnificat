import { formatIstDate, istDateStartUtc } from "@/lib/format/date";

export const CHRISTMAS_ADVENT_TIMEZONE = "Asia/Kolkata" as const;

export interface ChristmasAdventEvent {
  day: number;
  slug: string;
  unlockDateIst: string;
  unlockLabel: string;
  title: string;
  letterHeading: string;
  tagline: string;
  paragraphs: readonly string[];
  signoff: string;
}

export const CHRISTMAS_ADVENT_EVENTS: readonly ChristmasAdventEvent[] = [
  {
    day: 1,
    slug: "day-1",
    unlockDateIst: "2026-12-02",
    unlockLabel: "December 2, 2026",
    title: "Hang Your Star",
    letterHeading: "Hang Your Star",
    tagline: "Every star has a story",
    paragraphs: [
      "The Magnificat season has begun! Collect your star from the Organising Team and write the first word or phrase that comes to mind when you think of your CMS journey. It could be a person, a memory, a performance or simply a feeling.",
      "Hang your star on our Christmas board and add your little story to our shared sky. Every star shines differently, but together we make the brightest sky.",
    ],
    signoff: "With Christmas cheer,",
  },
  {
    day: 2,
    slug: "day-2",
    unlockDateIst: "2026-12-03",
    unlockLabel: "December 3, 2026",
    title: "You Met Me at a ___ Time of the Year",
    letterHeading: "You Met Me at a ___ Time of the Year",
    tagline: "Some people become our favourite chapters.",
    paragraphs: [
      "Think of the CMS person who made your journey extra special - a friend, rehearsal partner, supporter or favourite memory-maker. Find a photograph of the two of you and complete this line:",
      "You met me at a __________ time of the year.",
      "Share your picture on the website and caption on your social media with #DecemberToRemember and let the world know about a friendship worth celebrating!",
    ],
    signoff: "With love and nostalgia,",
  },
  {
    day: 3,
    slug: "day-3",
    unlockDateIst: "2026-12-05",
    unlockLabel: "December 5, 2026",
    title: "Christmas Campus Bingo",
    letterHeading: "Christmas Campus Bingo",
    tagline: "Teams. One festive face-off.",
    paragraphs: [
      "Ready for a little Christmas chaos? Teams will take on a series of fun challenges through numbered chits. Pick a chit, complete the task and earn points for your section.",
      "Bring your teamwork, quick thinking and loudest cheers. The points will be counted and the winning section announced - so play fair and give it your best!",
      "May the best section win!",
    ],
    signoff: "With festive excitement,",
  },
  {
    day: 4,
    slug: "day-4",
    unlockDateIst: "2026-12-07",
    unlockLabel: "December 7, 2026",
    title: "Capture a Moment While Practising Your Favourite Piece",
    letterHeading: "A Moment Behind the Music",
    tagline: "The magic happens before the applause.",
    paragraphs: [
      "Capture the little moments that make rehearsals unforgettable! Ask a section leader or teammate to take a candid photo or a short 15-30 second video while you practise your favourite piece.",
      "It could be a beautiful harmony, a funny expression, a missed note or the whole section in its element. Keep it natural - no poses, just real CMS moments!",
      "Every great performance has a story behind it. Post your little moment on social media with #DecemberToRemember.",
    ],
    signoff: "With musical wishes,",
  },
  {
    day: 5,
    slug: "day-5",
    unlockDateIst: "2026-12-08",
    unlockLabel: "December 8, 2026",
    title: "Then vs Now",
    letterHeading: "Then vs Now",
    tagline: "Look how far the music has brought us!",
    paragraphs: [
      "Take a trip down memory lane! Find an old photograph from your first Magnificat or CMS days and pair it with a recent picture of yourself or the same group.",
      "Create a simple side-by-side collage with the caption 'Then vs Now.' Share a tiny note about what has changed - and what has stayed the same. Please get consent before sharing anyone's photograph.",
      "Different chapters, the same love for music. Post your memories with #DecemberToRemember.",
    ],
    signoff: "With nostalgia,",
  },
  {
    day: 6,
    slug: "day-6",
    unlockDateIst: "2026-12-09",
    unlockLabel: "December 9, 2026",
    title: "Only a [Section] Would Know",
    letterHeading: "Only a [Section] Would Know",
    tagline: "The inside jokes. The section lore.",
    paragraphs: [
      "Every section has its own language - and its own legendary inside jokes! Think of funny rehearsal habits, familiar conductor expressions or phrases your section leader says on repeat.",
      "Turn your best ideas into a meme or a short reel. Keep it friendly, general and fun; no one should be singled out without their okay. Let every section show off its personality!",
      "Some jokes are best understood by the people who sing together. Share your creation on social media with #DecemberToRemember.",
    ],
    signoff: "With laughter,",
  },
  {
    day: 7,
    slug: "day-7",
    unlockDateIst: "2026-12-10",
    unlockLabel: "December 10, 2026",
    title: "Secret Santa",
    letterHeading: "Secret Santa",
    tagline: "A little mystery, wrapped with love.",
    paragraphs: [
      "The names have been drawn, the secrets are safe, and now it's time for the magic to unfold! It's finally Secret Santa day! Come together with your fellow CMS members for a little celebration filled with thoughtful gifts, fun activities, laughter and heartwarming surprises.",
      "Find your Secret Child, exchange your gifts, enjoy the festivities and make memories that will last long after Christmas.",
      "Here's to the joy of giving, the warmth of friendship and the happiness of being together!",
      "Keep the secret. Spread the magic.",
    ],
    signoff: "With Christmas love,",
  },
  {
    day: 8,
    slug: "day-8",
    unlockDateIst: "2026-12-11",
    unlockLabel: "December 11, 2026",
    title: "Letter to a Song",
    letterHeading: "Letter to a Song",
    tagline: "If music could hear you, what would you say?",
    paragraphs: [
      "Choose a song or Magnificat piece that holds a special place in your heart - or one you have practised so many times that you have a few words for it! Write a tiny two-line letter beginning:",
      "Dear [Song Name],",
      "Thank it, confess your love, share a memory or cheekily complain. We'll bring the letters together in a story or carousel. Let your words find their melody!",
      "Every song carries a story. Post your favourite piece with #DecemberToRemember.",
    ],
    signoff: "Until the next note,",
  },
  {
    day: 9,
    slug: "day-9",
    unlockDateIst: "2026-12-12",
    unlockLabel: "December 12, 2026",
    title: "THE DAY",
    letterHeading: "The Day",
    tagline: "One last letter. A lifetime of memories.",
    paragraphs: [
      "The day we've been waiting for is here! As Magnificat unfolds, capture your favourite moments - backstage laughter, stage magic, section selfies, little surprises and everything in between.",
      "Share your best photos and short videos with the team. We'll bring them together for a special memory collection and surprise reveal. Don't just capture the show; capture how it felt to be part of it!",
      "Post your favourite memory of the day with #DecemberToRemember.",
    ],
    signoff: "With all our love,",
  },
];

export interface ChristmasAdventCalendarSnapshot {
  currentIstDate: string;
  serverNowMs: number;
  nextUnlockAtMs: number | null;
  events: Array<{
    day: number;
    slug: string;
    unlockDateIst: string;
    unlockLabel: string;
    title: string | null;
    isUnlocked: boolean;
  }>;
}

export function getChristmasAdventEventBySlug(
  slug: string
): ChristmasAdventEvent | undefined {
  return CHRISTMAS_ADVENT_EVENTS.find((event) => event.slug === slug);
}

export function isChristmasAdventDaySlug(slug: string): boolean {
  return /^day-\d+$/.test(slug);
}

export function isChristmasAdventEventUnlocked(
  event: ChristmasAdventEvent,
  now: Date = new Date()
): boolean {
  const currentIstDate = formatIstDate(now);
  return currentIstDate !== "" && currentIstDate >= event.unlockDateIst;
}

export function resolveChristmasAdventEventAccess(
  slug: string,
  now: Date = new Date()
): { event: ChristmasAdventEvent; isUnlocked: boolean } | null {
  const event = getChristmasAdventEventBySlug(slug);
  return event
    ? { event, isUnlocked: isChristmasAdventEventUnlocked(event, now) }
    : null;
}

export function getChristmasAdventCalendarSnapshot(
  now: Date = new Date(),
  previewAllEvents = false
): ChristmasAdventCalendarSnapshot {
  const currentIstDate = formatIstDate(now);
  const events = CHRISTMAS_ADVENT_EVENTS.map((event) => {
    const isUnlocked =
      previewAllEvents ||
      (currentIstDate !== "" && currentIstDate >= event.unlockDateIst);

    return {
      day: event.day,
      slug: event.slug,
      unlockDateIst: event.unlockDateIst,
      unlockLabel: event.unlockLabel,
      title: isUnlocked ? event.title : null,
      isUnlocked,
    };
  });
  const nextEvent = events.find((event) => !event.isUnlocked);

  return {
    currentIstDate,
    serverNowMs: now.getTime(),
    nextUnlockAtMs: nextEvent
      ? istDateStartUtc(nextEvent.unlockDateIst).getTime()
      : null,
    events,
  };
}
