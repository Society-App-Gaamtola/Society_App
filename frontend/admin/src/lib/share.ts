/**
 * "Share on WhatsApp" for events and notices (the same text as the app's services/share.ts): WhatsApp Web / the
 * WhatsApp app opens with the message ready, and the admin picks the chat or group
 */

const MAX_TEXT = 400;
const clip = (text: string) => (text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT).trim()}…` : text);

/** App Settings' society details used in the text (latitude / longitude: the society's pin) */
export type ShareSociety = { name?: string | null; mapLink?: string | null; address?: string | null; latitude?: number | null; longitude?: number | null };

export type ShareEvent = {
  title: string;
  dates: string;
  times?: string;
  venue: string;
  address?: string | null;
  mapLink?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  contact?: string | null;
  description?: string | null;
};

/**
 * Where the event is: its own map link, else its pin, else the society's location (App Settings → Society Map Link,
 * with the society address), else a Google Maps search for the venue
 */
export function eventLocation(e: ShareEvent, society: ShareSociety) {
  if (e.mapLink) return { link: e.mapLink, venue: [e.venue, e.address].filter(Boolean).join(', ') };
  if (e.latitude != null && e.longitude != null) {
    return { link: `https://www.google.com/maps?q=${e.latitude},${e.longitude}`, venue: [e.venue, e.address].filter(Boolean).join(', ') };
  }
  if (society.mapLink) return { link: society.mapLink, venue: [e.venue, e.address || society.address].filter(Boolean).join(', ') };
  const search = [e.venue, e.address].filter(Boolean).join(', ');
  return { link: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(search)}`, venue: search };
}

export function eventShareText(e: ShareEvent, society: ShareSociety) {
  const { link, venue } = eventLocation(e, society);
  return [
    `*${e.title}*`,
    '',
    `📅 Date: ${e.dates}`,
    e.times ? `⏰ Time: ${e.times}` : null,
    venue ? `📍 Venue: ${venue}` : null,
    `🗺️ Location: ${link}`,
    e.contact ? `📞 Contact: ${e.contact}` : null,
    e.description ? `\n${clip(e.description)}` : null,
    '',
    society.name ? `— ${society.name}` : null,
  ]
    .filter((line) => line !== null)
    .join('\n');
}

/** Where a notice is, for its text: null (no location), or its address and Google Maps link */
export type SharePlace = { address?: string | null; link: string } | null;

export const noticeShareText = (n: { title: string; date: string; body: string; place?: SharePlace }, society: ShareSociety) =>
  [
    `📢 *${n.title}*`,
    n.date,
    '',
    clip(n.body),
    ...(n.place ? ['', n.place.address ? `📍 Venue: ${n.place.address}` : null, `🗺️ Location: ${n.place.link}`] : []),
    '',
    society.name ? `— ${society.name}` : null,
  ]
    .filter((line) => line !== null)
    .join('\n');

/** Opens WhatsApp (web or app) in a new tab with the message */
export const openWhatsApp = (text: string) => window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
