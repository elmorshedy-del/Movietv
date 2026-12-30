/** The one place the site's name and words to her live. Also update <title> in index.html. */
export const SITE_NAME = "For You";
/** What the greeting calls her; a different one each time she opens the site. */
export const HER_NAMES = ["Habibti", "Ya Omri", "Ya Rouhi", "Amoora"];
/** Over the password. Anyone with the address can read it, so no names here. */
export const DOOR_LINE = "I made this just for you.";
export const WELCOME_LINE = "I put everything you like to watch in one place.";

const HER_TIME_ZONE = "Africa/Tunis";

/** Greets her by the clock where she lives, whatever the device is set to. */
export function greetingAt(date: Date): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: HER_TIME_ZONE }).format(date),
  );
  if (hour >= 5 && hour < 12) return "Good morning,";
  if (hour >= 12 && hour < 18) return "Good afternoon,";
  return "Good evening,";
}
