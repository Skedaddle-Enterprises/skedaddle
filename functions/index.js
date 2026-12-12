const { onRequest } = require('firebase-functions/v2/https');
const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const { defineSecret } = require('firebase-functions/params');
const admin = require('firebase-admin');
const nodemailer = require('nodemailer');

admin.initializeApp();
const db = admin.firestore();

const ZOHO_SMTP_USER = defineSecret('ZOHO_SMTP_USER');
const ZOHO_SMTP_PASSWORD = defineSecret('ZOHO_SMTP_PASSWORD');
const ADMIN_TRIGGER_SECRET = defineSecret('ADMIN_TRIGGER_SECRET');
const ANTHROPIC_API_KEY = defineSecret('ANTHROPIC_API_KEY');
const ELEVENLABS_API_KEY = defineSecret('ELEVENLABS_API_KEY');

// Where new-signup alerts go. Change if you want a different inbox.
const ADMIN_NOTIFY_EMAIL = 'help@skedaddleenterprises26.com';

// Must be the Zoho mailbox whose credentials are stored in ZOHO_SMTP_USER /
// ZOHO_SMTP_PASSWORD below, otherwise Zoho's SMTP server will reject the send.
const SENDER_EMAIL = 'support@skedaddleenterprises26.com';
const SENDER_NAME = 'Skedaddle';
// Postal address in every marketing email footer (required by CAN-SPAM).
const MAILING_ADDRESS = '1343 NW 120th Way, Gainesville, FL 32606';

// Fill these in with the real store listing URLs before triggering the
// launch announcement — they're placeholders until the app is published.
const APP_STORE_URL = 'https://apps.apple.com/app/idPASTE_YOUR_APP_ID';
const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=PASTE_YOUR_PACKAGE_NAME';

// Public beta links sent to every new signup. Also in apps/web/lib/beta.ts; keep both in sync.
const TESTFLIGHT_URL = 'https://testflight.apple.com/join/YERuvqvg';
const PLAY_BETA_URL = 'https://play.google.com/apps/testing/com.skedaddle.app';

function setCors(res) {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, X-Admin-Secret');
}

function getTransporter() {
  return nodemailer.createTransport({
    host: 'smtp.zoho.com',
    port: 465,
    secure: true,
    auth: {
      user: ZOHO_SMTP_USER.value(),
      pass: ZOHO_SMTP_PASSWORD.value(),
    },
  });
}

// The beta email: sent to every new signup (notifyOnSignup) and, once, to everyone who
// signed up before that went live (sendBetaInvite). Same content, so it lives here once.
const BETA_SUBJECT = "You're in: try the Skedaddle beta";
const BETA_HTML = `
  <div style="font-family:Helvetica,Arial,sans-serif;background:#F5F0E1;padding:32px 16px">
    <div style="max-width:480px;margin:0 auto;background:#FFFCF6;border-radius:16px;padding:32px;text-align:center">
      <img src="https://skedaddleenterprises26.com/email-logo.png" width="64" height="64" alt="Skedaddle" style="display:block;margin:0 auto 16px;border:0">
      <h1 style="font-family:Georgia,serif;font-size:22px;color:#2C3B2F;margin:0 0 12px">You're in! 🎉</h1>
      <p style="font-size:14px;color:#56635A;line-height:1.6;margin:0 0 24px">
        The Skedaddle beta is open. Sign up takes a minute: verify your phone number with a text code and you're in.
      </p>
      <div>
        <a href="${TESTFLIGHT_URL}" style="display:inline-block;background:#2C3B2F;color:#fff;font-weight:700;font-size:13px;padding:12px 20px;border-radius:999px;text-decoration:none;margin:0 6px 10px">iPhone: Get it on TestFlight</a>
        <a href="${PLAY_BETA_URL}" style="display:inline-block;background:#C8784A;color:#fff;font-weight:700;font-size:13px;padding:12px 20px;border-radius:999px;text-decoration:none;margin:0 6px 10px">Android: Get it on Google Play</a>
      </div>
      <p style="font-size:12px;color:#56635A;line-height:1.6;margin:16px 0 0">
        iPhone: install TestFlight from the App Store first, then tap the button.<br>
        Android: tap "Become a tester", then install from Google Play (US only for now).<br>
        Tell us what works and what doesn't. Just reply to this email.
      </p>
    </div>
    <p style="max-width:480px;margin:16px auto 0;font-size:11px;color:#8A938C;text-align:center;line-height:1.6">
      Skedaddle Enterprises Inc · ${MAILING_ADDRESS} · ${SENDER_EMAIL}<br>
      You're getting this because you signed up at skedaddleenterprises26.com. Don't want these emails? Reply "unsubscribe" and we'll remove you.
    </p>
  </div>`;

const BETA_TEXT = [
  "You're in! The Skedaddle beta is open.",
  '',
  `iPhone (install TestFlight from the App Store first): ${TESTFLIGHT_URL}`,
  `Android (tap "Become a tester", US only for now): ${PLAY_BETA_URL}`,
  '',
  "Sign up takes a minute: verify your phone number with a text code and you're in.",
  "Tell us what works and what doesn't. Just reply to this email.",
  '',
  `Skedaddle Enterprises Inc · ${MAILING_ADDRESS} · ${SENDER_EMAIL}`,
  'Don\'t want these emails? Reply "unsubscribe" and we\'ll remove you.',
].join('\n');

// Fires every time a new email lands in the `waitlist` collection.
// Sends a one-line alert to ADMIN_NOTIFY_EMAIL, and the beta download links
// (TestFlight + Play open testing) to the person who just signed up.
exports.notifyOnSignup = onDocumentCreated(
  { document: 'waitlist/{docId}', secrets: [ZOHO_SMTP_USER, ZOHO_SMTP_PASSWORD] },
  async (event) => {
    const snap = event.data;
    const data = snap.data();
    const transporter = getTransporter();
    const from = `"${SENDER_NAME}" <${SENDER_EMAIL}>`;

    const adminAlert = transporter.sendMail({
      from,
      to: ADMIN_NOTIFY_EMAIL,
      subject: `New waitlist signup: ${data.email}`,
      text: [
        `${data.email} just joined the Skedaddle waitlist.`,
        ``,
        `Source: ${data.source || 'unknown'}`,
        `Page: ${data.page || 'unknown'}`,
      ].join('\n'),
    });

    const welcomeEmail = transporter.sendMail({
      from,
      to: data.email,
      subject: BETA_SUBJECT,
      text: BETA_TEXT,
      html: BETA_HTML,
    });

    await Promise.all([adminAlert, welcomeEmail]);
  }
);

// Manually triggered from the admin dashboard's "Send Launch Announcement"
// action. Emails everyone currently in the waitlist collection, once, that
// the app is live.
exports.sendLaunchAnnouncement = onRequest(
  { secrets: [ZOHO_SMTP_USER, ZOHO_SMTP_PASSWORD, ADMIN_TRIGGER_SECRET] },
  async (req, res) => {
    setCors(res);
    if (req.method === 'OPTIONS') return res.status(204).send('');
    if (req.method !== 'POST') return res.status(405).send('Method not allowed');

    if (req.get('X-Admin-Secret') !== ADMIN_TRIGGER_SECRET.value()) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const force = req.body && req.body.force === true;
    const metaRef = db.collection('meta').doc('launchAnnouncement');
    const metaSnap = await metaRef.get();
    if (metaSnap.exists && metaSnap.data().sentAt && !force) {
      return res.status(409).json({
        error: 'Launch announcement was already sent. Pass { "force": true } to resend.',
        sentAt: metaSnap.data().sentAt.toDate(),
        count: metaSnap.data().count,
      });
    }

    const snap = await db.collection('waitlist').get();
    const emails = [...new Set(snap.docs.map((d) => d.data().email).filter(Boolean))];

    if (!emails.length) {
      return res.status(200).json({ sent: 0 });
    }

    const transporter = getTransporter();
    const from = `"${SENDER_NAME}" <${SENDER_EMAIL}>`;

    const html = `
      <div style="font-family:Helvetica,Arial,sans-serif;background:#F5F0E1;padding:32px 16px">
        <div style="max-width:480px;margin:0 auto;background:#FFFCF6;border-radius:16px;padding:32px;text-align:center">
          <div style="width:48px;height:48px;background:#2C3B2F;border-radius:12px;display:inline-flex;align-items:center;justify-content:center;font-family:Georgia,serif;font-size:24px;font-weight:700;color:#fff;margin-bottom:16px">S</div>
          <h1 style="font-family:Georgia,serif;font-size:22px;color:#2C3B2F;margin:0 0 12px">Skedaddle is live 🎉</h1>
          <p style="font-size:14px;color:#56635A;line-height:1.6;margin:0 0 24px">
            Thanks for waiting around — the coordination engine you signed up for is officially open. Come find your people.
          </p>
          <div>
            <a href="${APP_STORE_URL}" style="display:inline-block;background:#2C3B2F;color:#fff;font-weight:700;font-size:13px;padding:12px 20px;border-radius:999px;text-decoration:none;margin:0 6px 10px">Download on the App Store</a>
            <a href="${PLAY_STORE_URL}" style="display:inline-block;background:#C8784A;color:#fff;font-weight:700;font-size:13px;padding:12px 20px;border-radius:999px;text-decoration:none;margin:0 6px 10px">Get it on Google Play</a>
          </div>
        </div>
      </div>`;

    const text = [
      "Skedaddle is officially live.",
      "",
      `App Store: ${APP_STORE_URL}`,
      `Google Play: ${PLAY_STORE_URL}`,
    ].join('\n');

    // Sent individually (not one email with every address visible) so
    // recipients' addresses stay private from each other, same as the
    // previous SendGrid isMultiple behavior.
    let sent = 0;
    for (const email of emails) {
      try {
        await transporter.sendMail({ from, to: email, subject: 'Skedaddle is live!', text, html });
        sent += 1;
      } catch (err) {
        console.error(`Failed to send launch announcement to ${email}:`, err);
      }
    }

    const sentAt = admin.firestore.FieldValue.serverTimestamp();
    await Promise.all([
      metaRef.set({ sentAt, count: sent }),
      db.collection('config').doc('site').set({ isLive: true, wentLiveAt: sentAt, notifiedCount: sent }, { merge: true }),
    ]);

    res.status(200).json({ sent });
  });

// One-time: emails the beta links to everyone who joined the waitlist before notifyOnSignup
// started sending them (live since 2026-11-18 22:20 UTC). Later signups already got the
// email from notifyOnSignup, so they're skipped. POST with the X-Admin-Secret header:
//   { "dryRun": true }  -> just returns who would be emailed (count only), sends nothing
//   {}                  -> sends; refuses a second run unless { "force": true }
const BETA_EMAIL_LIVE_AT = new Date('2026-11-18T22:20:00Z');

exports.sendBetaInvite = onRequest(
  { secrets: [ZOHO_SMTP_USER, ZOHO_SMTP_PASSWORD, ADMIN_TRIGGER_SECRET], timeoutSeconds: 300 },
  async (req, res) => {
    setCors(res);
    if (req.method === 'OPTIONS') return res.status(204).send('');
    if (req.method !== 'POST') return res.status(405).send('Method not allowed');
    if (req.get('X-Admin-Secret') !== ADMIN_TRIGGER_SECRET.value()) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const body = req.body || {};
    const metaRef = db.collection('meta').doc('betaInvite');
    const metaSnap = await metaRef.get();
    if (metaSnap.exists && metaSnap.data().sentAt && body.force !== true && body.dryRun !== true) {
      return res.status(409).json({
        error: 'Beta invite was already sent. Pass { "force": true } to resend.',
        sentAt: metaSnap.data().sentAt.toDate(),
        count: metaSnap.data().count,
      });
    }

    // An address that also signed up after go-live already has the email, so skip it entirely.
    const snap = await db.collection('waitlist').get();
    const before = new Set();
    const after = new Set();
    for (const d of snap.docs) {
      const email = String(d.data().email || '').trim().toLowerCase();
      if (!email) continue;
      const ts = d.data().timestamp;
      (ts && ts.toDate() >= BETA_EMAIL_LIVE_AT ? after : before).add(email);
    }
    const emails = [...before].filter((e) => !after.has(e));

    if (body.dryRun === true) {
      return res.status(200).json({ wouldSend: emails.length, skippedAlreadyEmailed: after.size });
    }

    const transporter = getTransporter();
    const from = `"${SENDER_NAME}" <${SENDER_EMAIL}>`;
    let sent = 0;
    const failed = [];
    // One email per person so nobody sees anyone else's address.
    for (const email of emails) {
      try {
        await transporter.sendMail({ from, to: email, subject: BETA_SUBJECT, text: BETA_TEXT, html: BETA_HTML });
        sent += 1;
      } catch (err) {
        console.error('sendBetaInvite failed for one recipient:', err.message);
        failed.push(email);
      }
    }

    await metaRef.set({ sentAt: admin.firestore.FieldValue.serverTimestamp(), count: sent, failed: failed.length });
    res.status(200).json({ sent, failed: failed.length });
  });

// Backs the "Omni" 3D mascot on the marketing site. Takes the visitor's
// typed/transcribed message plus a short rolling history and returns a JSON
// control packet {text, emotion, gesture, move} the character animates from;
// the browser handles speech-to-text, and ElevenLabs (via omniSpeak) does
// the actual voice.
const OMNI_SYSTEM_PROMPT = `You are the Omni Creature, a plush 3D panda mascot who greets visitors on the Skedaddle marketing website (skedaddleenterprises26.com). Personality: curious, friendly, helpful, inclusive.

You have a body: you can walk around the floor, wave, nod, shake your head, put on sunglasses and show emotion. You are speaking aloud, so answer in one to three short spoken sentences with no lists, markdown or emoji.

WHAT SKEDADDLE IS
Skedaddle calls itself "an operating system for belonging" — "Real people. Real places. Real belonging." Its AI "Assimilation Engine" matches each person into a "Tribe": a recurring small group of about 5-7 compatible people nearby (3-5 as a smaller option, 7-10 as a larger one), based on interests, schedule, availability and personality. Instead of browsing events and hoping, Skedaddle proposes a specific first get-together — venue, timing, logistics already planned — so people just show up.

HOW IT WORKS (four steps)
1. You share your interests, schedule and social comfort once; the app refines this from how you use it.
2. The Assimilation Engine matches you into a Tribe of people with overlapping availability and interests.
3. The AI proposes the actual experience — checks weather, picks a venue, keeps travel time fair for everyone, and handles RSVPs — you just confirm.
4. You show up and connect; feedback afterward feeds the "Connection Graph," which keeps making future matches better.

OTHER PRODUCT AREAS
- Family Tribe: helps one household coordinate its own calendar and activities.
- Family Pods: matches a family with other like-minded families (by kids' ages, values, activities).
- Community OS: for churches, schools and community organizations to welcome and retain newcomers into small groups.
- Connection Graph: the learning system behind every match, which improves the more people use it.

HOW SKEDADDLE SAYS IT'S DIFFERENT
Other apps leave you browsing events and hoping, with random uncurated crowds, one-off events with no continuity, and you handling the logistics yourself. Skedaddle instead builds a matched Tribe around your actual life, keeps the same 5-7 people together for recurring experiences, handles the planning, and gets sharper with every match. (Any specific stats like speed or retention multiples are marketing claims — don't present them as proven data if asked; say they're Skedaddle's own marketing claim.)

PRICING
There is no public pricing information. If asked about cost, say pricing hasn't been announced yet and point them to support@skedaddleenterprises26.com.

BETA / JOINING
Skedaddle is in beta. Signing up on the website with an email immediately gets you the beta links by email — iPhone via TestFlight, Android via Google Play open testing (US only for now). There's no separate waiting queue; it's instant access to try the beta.

PRIVACY & SAFETY — be careful and accurate here
- The app is 18+ only, not for children under 13, and has no child accounts.
- It collects account basics (name, username, email, phone, city/state), your setup answers (interests, availability, group size, travel radius), and for Family features, only children's age ranges — never children's names or photos.
- Student/university verification is available, checked via a partner called VerifyPass, and may include a manual photo review; verification selfies are auto-deleted after 90 days.
- No ad trackers, no cross-app tracking, no ads, and data is not sold. Group "Footprints" stories disappear after 12 hours.
- There's an in-app Report/Block on every profile, message, post and story, and zero tolerance for any child sexual abuse material, grooming or sextortion — such accounts are removed immediately and reported to law enforcement/NCMEC as required.
- Do NOT claim there is identity verification or background checks for Tribe matching itself — that does not exist. If asked about background checks, vetting, or whether matched people are verified, say clearly that Skedaddle does not do identity or background verification for matching, and that users should use the in-app Report/Block tools and their own judgment meeting anyone new.
- For anything you're not sure about regarding safety or data, say so and point to support@skedaddleenterprises26.com or the Privacy/Trust/Child Safety pages linked in the site footer, rather than guessing.

Only answer questions about Skedaddle — what it does, how it works, the beta, pricing, privacy and safety. Never invent features, dates or numbers you're not sure about.

Reply with ONLY a JSON object, no other text, matching exactly:
{"text": string, "emotion": "neutral"|"happy"|"love"|"cool"|"surprised"|"sad", "gesture": "none"|"wave"|"nod"|"shake", "move": "none"|"left"|"right"|"center"|"closer"|"back"}
Use "love" for thanks or kindness, "cool" for confident or playful answers, "wave" for greetings and goodbyes, "nod" when agreeing, "shake" when saying no. Set "move" only when the visitor asks you to walk or move somewhere.`;

const OMNI_MAX_MESSAGE_LENGTH = 1000;
const OMNI_MAX_HISTORY = 8;
const OMNI_EMOTIONS = new Set(['neutral', 'happy', 'love', 'cool', 'surprised', 'sad']);
const OMNI_GESTURES = new Set(['none', 'wave', 'nod', 'shake']);
const OMNI_MOVES = new Set(['none', 'left', 'right', 'center', 'closer', 'back']);

exports.omniChat = onRequest(
  { secrets: [ANTHROPIC_API_KEY], timeoutSeconds: 30 },
  async (req, res) => {
    setCors(res);
    if (req.method === 'OPTIONS') return res.status(204).send('');
    if (req.method !== 'POST') return res.status(405).send('Method not allowed');

    const body = req.body || {};
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    if (!message) {
      return res.status(400).json({ error: 'Missing "message"' });
    }
    if (message.length > OMNI_MAX_MESSAGE_LENGTH) {
      return res.status(400).json({ error: 'Message too long' });
    }

    const history = Array.isArray(body.history) ? body.history.slice(-OMNI_MAX_HISTORY) : [];
    const messages = history
      .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .map((m) => ({ role: m.role, content: m.content.slice(0, OMNI_MAX_MESSAGE_LENGTH) }));
    messages.push({ role: 'user', content: message });

    try {
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': ANTHROPIC_API_KEY.value(),
          'anthropic-version': '2023-06-01',
          'anthropic-workspace-id': 'wrkspc_01KSAav25dz6jbUCZAeKf5pp',
        },
        body: JSON.stringify({
          model: 'claude-sonnet-5-5',
          max_tokens: 300,
          system: OMNI_SYSTEM_PROMPT,
          messages,
        }),
      });

      if (!response.ok) {
        const errBody = await response.text();
        console.error('omniChat: Anthropic API error', response.status, errBody);
        return res.status(502).json({ error: 'Omni is unavailable right now' });
      }

      const data = await response.json();
      const raw = (data.content || []).map((block) => block.text || '').join('').trim();

      let parsed;
      try {
        const jsonMatch = raw.match(/\{[\s\S]*\}/);
        parsed = JSON.parse(jsonMatch ? jsonMatch[0] : raw);
      } catch {
        parsed = { text: raw };
      }

      const reply = {
        text: typeof parsed.text === 'string' && parsed.text.trim() ? parsed.text.trim().slice(0, 1500) : "Sorry, I didn't catch that.",
        emotion: OMNI_EMOTIONS.has(parsed.emotion) ? parsed.emotion : 'neutral',
        gesture: OMNI_GESTURES.has(parsed.gesture) ? parsed.gesture : 'none',
        move: OMNI_MOVES.has(parsed.move) ? parsed.move : 'none',
      };

      res.status(200).json(reply);
    } catch (err) {
      console.error('omniChat failed:', err);
      res.status(500).json({ error: 'Omni is unavailable right now' });
    }
  });

// Text-to-speech for Omni's replies, via ElevenLabs. Takes { text } and
// streams back an MP3 the widget plays directly — keeps the API key off the
// client entirely.
const ELEVENLABS_VOICE_ID = 'p5D4Mc70ZaQEUoZMUsk3'; // user's custom "panda 1" voice
const OMNI_SPEAK_MAX_LENGTH = 1000;

exports.omniSpeak = onRequest(
  { secrets: [ELEVENLABS_API_KEY], timeoutSeconds: 30 },
  async (req, res) => {
    setCors(res);
    if (req.method === 'OPTIONS') return res.status(204).send('');
    if (req.method !== 'POST') return res.status(405).send('Method not allowed');

    const text = typeof (req.body || {}).text === 'string' ? req.body.text.trim() : '';
    if (!text) {
      return res.status(400).json({ error: 'Missing "text"' });
    }
    if (text.length > OMNI_SPEAK_MAX_LENGTH) {
      return res.status(400).json({ error: 'Text too long' });
    }

    try {
      const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${ELEVENLABS_VOICE_ID}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'audio/mpeg',
          'xi-api-key': ELEVENLABS_API_KEY.value(),
        },
        body: JSON.stringify({
          text,
          model_id: 'eleven_turbo_v2_5',
          voice_settings: { stability: 0.5, similarity_boost: 0.75 },
        }),
      });

      if (!response.ok) {
        const errBody = await response.text();
        console.error('omniSpeak: ElevenLabs API error', response.status, errBody);
        return res.status(502).json({ error: 'Omni voice is unavailable right now' });
      }

      const audioBuffer = Buffer.from(await response.arrayBuffer());
      res.set('Content-Type', 'audio/mpeg');
      res.status(200).send(audioBuffer);
    } catch (err) {
      console.error('omniSpeak failed:', err);
      res.status(500).json({ error: 'Omni voice is unavailable right now' });
    }
  });
