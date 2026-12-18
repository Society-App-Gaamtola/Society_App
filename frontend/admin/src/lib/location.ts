/** A place on the map: an event's / notice's pin, or the society's (App Settings) */
export type Coords = { latitude: number; longitude: number };

/** "lat, long" coordinates, typed or pasted where a Google Maps link is asked for */
const COORDS = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/;

const inRange = (latitude: number, longitude: number): Coords | null =>
  Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : null;

/**
 * The place's coordinates inside a full Google Maps link (…/place/…/@22.30,73.18,17z, …?q=22.30,73.18,
 * …!3d22.30!4d73.18), so it gets a pin on the app's map too. Short links (maps.app.goo.gl, g.co) hide them: null
 */
export const linkCoords = (link: string): Coords | null => {
  if (!/google\.[a-z.]+\/maps|maps\.google\./i.test(link)) return null;
  const match =
    link.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) ?? // the place itself
    link.match(/[?&](?:q|query|ll|destination)=(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/i) ??
    link.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/); // the map's centre
  return match ? inRange(Number(match[1]), Number(match[2])) : null;
};

/** Coordinates typed as "22.3072, 73.1812", or null */
export const typedCoords = (text: string): Coords | null => {
  const match = text.match(COORDS);
  return match ? inRange(Number(match[1]), Number(match[2])) : null;
};

/** Google Maps at a pin */
export const pinLink = ({ latitude, longitude }: Coords) => `https://www.google.com/maps?q=${latitude},${longitude}`;

export const isLink = (text: string) => /^https?:\/\/\S+\.\S+/.test(text.trim());

/** The browser's current position (the admin at the venue), rounded to 6 decimals like the app */
export const currentPosition = () =>
  new Promise<Coords>((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('This browser cannot share its location.'));
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ latitude: Number(coords.latitude.toFixed(6)), longitude: Number(coords.longitude.toFixed(6)) }),
      (error) =>
        reject(new Error(error.code === error.PERMISSION_DENIED ? 'Allow location access in the browser, or paste a Google Maps link.' : 'Could not get your location. Try again, or paste a Google Maps link.')),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  });
