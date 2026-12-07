import { escapeHtml } from "./mail.js";

// The two public web pages Google Play asks for (served by pageRoute.js, no api-key):
// /privacy-policy (Privacy Policy + Terms of Use, English) and /delete-account (account deletion without the app,
// in en / hi / gu). society = App Settings: { name, name_gu, contact_email, phone, address, logo_url }

// The date the policy below was last changed (shown on the page)
const POLICY_UPDATED = "5 December 2026";

const pageLayout = ({ society, title, lang = "en", body }) => `<!doctype html>
<html lang="${escapeHtml(lang)}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)} - ${escapeHtml(society.name)}</title>
  <style>
    body { margin: 0; background: #FFF8EE; color: #333; font: 15px/1.6 Helvetica, Arial, sans-serif; }
    main { max-width: 760px; margin: 0 auto; padding: 24px 18px 48px; }
    header { display: flex; align-items: center; gap: 14px; padding-bottom: 14px; border-bottom: 3px solid #C9A227; }
    header img { width: 64px; height: 64px; border-radius: 50%; }
    header .name { font-size: 20px; font-weight: 700; color: #7A1020; line-height: 1.25; }
    header .gu { font-size: 16px; color: #7A1020; }
    h1 { color: #7A1020; font-size: 24px; margin: 22px 0 4px; }
    h2 { color: #7A1020; font-size: 18px; margin: 26px 0 6px; }
    .muted { color: #787878; font-size: 13px; }
    .card { background: #fff; border-radius: 12px; padding: 18px; margin-top: 16px; box-shadow: 0 1px 4px rgba(0,0,0,.08); }
    label { display: block; font-weight: 700; margin: 12px 0 4px; }
    input { width: 100%; box-sizing: border-box; padding: 11px 12px; border: 1px solid #ccc; border-radius: 8px; font-size: 15px; }
    button { margin-top: 18px; width: 100%; padding: 13px; border: 0; border-radius: 8px; background: #B3261E; color: #fff;
      font-size: 16px; font-weight: 700; cursor: pointer; }
    .msg { padding: 12px 14px; border-radius: 8px; margin-top: 16px; }
    .msg.ok { background: #E7F5EA; color: #1E6B34; }
    .msg.error { background: #FCE8E6; color: #B3261E; }
    .langs a { color: #7A1020; margin-right: 12px; }
    a { color: #7A1020; }
  </style>
</head>
<body>
  <main>
    <header>
      ${society.logo_url ? `<img src="${escapeHtml(society.logo_url)}" alt="" />` : ""}
      <div>
        ${society.name_gu ? `<div class="gu">${escapeHtml(society.name_gu)}</div>` : ""}
        <div class="name">${escapeHtml(society.name)}</div>
      </div>
    </header>
    ${body}
  </main>
</body>
</html>`;

// How to reach the society: App Settings' email and phone
const contactLine = (society) => [
  society.contact_email ? `email <a href="mailto:${escapeHtml(society.contact_email)}">${escapeHtml(society.contact_email)}</a>` : "",
  society.phone ? `call ${escapeHtml(society.phone)}` : "",
].filter(Boolean).join(" or ");

const privacyPolicyPage = (society) => {
  const name = escapeHtml(society.name);
  const contact = contactLine(society) || "contact the society office";
  const body = `
    <h1>Privacy Policy</h1>
    <p class="muted">Last updated: ${POLICY_UPDATED}</p>
    <p>This policy explains what the ${name} app ("the app") collects, why, who can see it and how to delete it.
      The app is run by ${name}${society.address ? `, ${escapeHtml(society.address)}` : ""} for its members.</p>

    <h2>What we collect</h2>
    <ul>
      <li><b>Account:</b> your name, email, mobile number and password (stored only as a secure hash). Your email is
        checked with a one-time code.</li>
      <li><b>Profile:</b> your address and, if you add one, a profile photo. A member code (e.g. GM0001) is given to you.</li>
      <li><b>Family members</b> (optional): the name, relation, date of birth and mobile number of family members you add.
        Please add someone only with their permission.</li>
      <li><b>What you post:</b> photos and videos you upload to the gallery with their captions; executives also post
        events and notices.</li>
      <li><b>Donations:</b> amount, purpose, payment method, the UPI transaction number (UTR) and, if you add one, a
        payment screenshot. You pay in your own UPI app: we never see your bank account, card or UPI PIN.</li>
      <li><b>Location</b> (optional, executives only): when you tap "Use my current location" while creating an event,
        your phone's location is saved as that event's map pin. The app never reads your location in the background.</li>
      <li><b>Device:</b> phone model, Android / iOS version, IP address and a notification token, to keep you logged in
        and to send notifications.</li>
    </ul>

    <h2>How we use it</h2>
    <p>Only to run the app: your account and login, the event calendar, notice board, gallery and member directory,
      donation receipts and the society's accounts, and notifications and emails about new events and notices.
      We do not sell your data, and the app has no advertising or tracking SDKs. Sponsor banners on the home screen
      are shown by the society itself; tapping one opens the sponsor's link.</p>

    <h2>Who can see it</h2>
    <ul>
      <li>Other members see your name, photo and member code in the member directory. Your mobile number and email are
        hidden unless you choose to show them.</li>
      <li>Gallery photos and videos are shown to members after the admin approves them.</li>
      <li>The society's Super Admin and executives see what they need for their work (members, donations, approvals).</li>
    </ul>

    <h2>Service providers</h2>
    <p>Your data is stored and processed for us by: Render (app server) and Neon (database), in Singapore;
      Cloudinary (photos, videos and documents); Expo and Google Firebase Cloud Messaging (push notifications);
      and Brevo / Gmail (emails). They use it only to provide their service to us.</p>

    <h2>Security</h2>
    <p>Everything the app sends travels over HTTPS (encrypted). Passwords are stored as one-way hashes.</p>

    <h2>Deleting your account</h2>
    <p>You can delete your account at any time in the app (<b>Settings → Delete Account</b>) or on the web at
      <a href="/delete-account">Delete your account</a>. Deleting removes at once your name, email, mobile number,
      address, profile photo, family members, gallery uploads, notifications and logged-in devices. Donation and
      executive request records are kept for the society's accounts, without your name or contact details.
      To have your uploaded files erased from our storage provider as well, ${contact}.</p>

    <h2>Children</h2>
    <p>The app is meant for adult members of the society. Details of children are added only by a parent, as family
      members.</p>

    <h2 id="terms">Terms of Use</h2>
    <ul>
      <li>Use your real name and details. Keep your password to yourself.</li>
      <li>Do not post anything abusive, hateful, sexual, violent, illegal or that you have no right to share, and do not
        post other people's private details.</li>
      <li>Members can report a photo or video with <b>Report</b> in the gallery. A reported item is hidden until the
        admin reviews it. The admin may remove content and suspend accounts that break these rules.</li>
      <li>Donations go to the society. A donation counts after the society's treasurer confirms it.</li>
    </ul>

    <h2>Changes and contact</h2>
    <p>If this policy changes, the new version is posted here with a new date. Questions: ${contact}.</p>`;
  return pageLayout({ society, title: "Privacy Policy", body });
};

// t(key) = the text in the page's language. message = the result of a submit: { text, ok }
const deleteAccountPage = ({ society, lang, t, message = null }) => {
  const intro = escapeHtml(t("page_delete_intro").replace("{society}", society.name));
  const body = `
    <p class="langs"><a href="?lang=en">English</a><a href="?lang=hi">हिन्दी</a><a href="?lang=gu">ગુજરાતી</a></p>
    <h1>${escapeHtml(t("page_delete_title"))}</h1>
    <p>${intro}</p>
    <p>${escapeHtml(t("page_delete_removed"))}</p>
    <p>${escapeHtml(t("page_delete_kept"))}</p>
    <p class="muted">${escapeHtml(t("page_delete_app_hint"))}</p>
    ${message ? `<div class="msg ${message.ok ? "ok" : "error"}">${escapeHtml(message.text)}</div>` : ""}
    ${message?.ok ? "" : `
    <form class="card" method="post" action="/delete-account?lang=${escapeHtml(lang)}"
      onsubmit="return confirm(${escapeHtml(JSON.stringify(t("page_delete_confirm")))});">
      <label for="email">${escapeHtml(t("page_email"))}</label>
      <input id="email" name="email" type="email" autocomplete="email" required />
      <label for="password">${escapeHtml(t("page_password"))}</label>
      <input id="password" name="password" type="password" autocomplete="current-password" required />
      <button type="submit">${escapeHtml(t("page_delete_button"))}</button>
    </form>`}
    <p class="muted"><a href="/privacy-policy">Privacy Policy</a></p>`;
  return pageLayout({ society, title: t("page_delete_title"), lang, body });
};

export { privacyPolicyPage, deleteAccountPage };
