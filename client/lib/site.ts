/** The one place the site's name and words to her live. Also update <title> in index.html. */
export const SITE_NAME = "For You";
/** What the greeting calls her; a different one each time she opens the site. */
export const HER_NAMES = ["Habibti", "Ya Omri", "Ya Rouhi", "Amoora"];
/** Over the password. Anyone with the address can read it, so no names here. */
export const DOOR_LINE = "You know the password.";
export const WELCOME_LINE = "Live TV and movies, just for you.";
export const LAST_LINE = "Love you";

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

export type Sky = "night" | "sunrise" | "day" | "sunset";

const TUNIS = { latitude: 36.8, longitude: 10.2 };
/** How far the sun is above or below the horizon, in degrees, while the sky is colourful. */
const COLOURFUL = 9;

/** The sky over her right now, from where the sun is. Good to a few minutes all year. */
export function skyAt(date: Date): Sky {
  const radians = Math.PI / 180;
  const dayOfYear = (date.getTime() - Date.UTC(date.getUTCFullYear(), 0, 1)) / 86_400_000;
  const tilt = -23.44 * Math.cos((2 * Math.PI * (dayOfYear + 10)) / 365.25) * radians;
  const sunTime = (dayOfYear % 1) * 24 + TUNIS.longitude / 15;
  const fromNoon = (sunTime - 12) * 15 * radians;
  const latitude = TUNIS.latitude * radians;
  const height =
    Math.asin(
      Math.sin(latitude) * Math.sin(tilt) + Math.cos(latitude) * Math.cos(tilt) * Math.cos(fromNoon),
    ) / radians;
  if (height < -COLOURFUL) return "night";
  if (height > COLOURFUL) return "day";
  return Math.sin(fromNoon) < 0 ? "sunrise" : "sunset";
}
