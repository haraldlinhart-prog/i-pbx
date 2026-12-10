import { NextRequest, NextResponse } from 'next/server'
import { Resend } from 'resend'

const resend = new Resend(process.env.RESEND_API_KEY!)

// Catches bot-generated random tokens that are short enough to slide past a simple
// length check but look nothing like a real word: very few vowels AND unnaturally
// frequent upper/lowercase switching. Both conditions required together to avoid
// flagging real oddly-cased words (e.g. "McDonald").
// E-Mail-Blockliste — normalisiert Gmail-Punkte/Plus-Tags, damit Bots sie nicht
// durch e.dip.a.ju.l.o.d.ev.8.5@gmail.com vs. ed.ip.ajulo.de.v85@gmail.com umgehen.
const BLOCKED_EMAILS = new Set([
  'zazacukeq266@gmail.com',
  'ugibanicepi459@gmail.com',
  'edipajulodev85@gmail.com',
]);
function normalizeEmail(email: string): string {
  const e = (email || '').trim().toLowerCase();
  const at = e.indexOf('@');
  if (at === -1) return e;
  let local = e.slice(0, at);
  const domain = e.slice(at + 1);
  local = local.split('+')[0];
  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    local = local.replace(/\./g, '');
  }
  return local + '@' + (domain === 'googlemail.com' ? 'gmail.com' : domain);
}

function isGibberish(str: string) {
  const trimmed = (str || '').trim();

  // Eine komplette Nachricht, die aus einem einzigen zusammenhängenden Token
  // mit gemischter Groß-/Kleinschreibung besteht (keine Leerzeichen, keine
  // Satzzeichen), ist praktisch nie eine echte menschliche Nachricht — auch
  // wenn der Vokalanteil zufällig hoch genug ist, um die Ratio-Prüfung unten
  // zu unterlaufen (z.B. durch zufällig viele "y"s).
  if (/^[a-zA-ZäöüÄÖÜß]{10,40}$/.test(trimmed) && /[a-zäöüß]/.test(trimmed) && /[A-ZÄÖÜ]/.test(trimmed)) {
    return true;
  }

  const words = (str || '').split(/\s+/).filter(w => w.length >= 6);
  const vowelChars = 'aeiouyAEIOUYäöüÄÖÜàáâãåèéêëìíîïòóôõùúûýÀÁÂÃÅÈÉÊËÌÍÎÏÒÓÔÕÙÚÛÝ';
  for (const word of words) {
    const letters = word.replace(/[^a-zA-ZäöüÄÖÜßàáâãåèéêëìíîïòóôõùúûýÀÁÂÃÅÈÉÊËÌÍÎÏÒÓÔÕÙÚÛÝ]/g, '');
    if (letters.length < 6) continue;
    let vowels = 0;
    for (const ch of letters) if (vowelChars.includes(ch)) vowels++;
    const vowelRatio = vowels / letters.length;
    let transitions = 0;
    for (let i = 1; i < letters.length; i++) {
      const prevUpper = letters[i - 1] === letters[i - 1].toUpperCase() && letters[i - 1] !== letters[i - 1].toLowerCase();
      const curUpper = letters[i] === letters[i].toUpperCase() && letters[i] !== letters[i].toLowerCase();
      if (prevUpper !== curUpper) transitions++;
    }
    const transitionRatio = transitions / (letters.length - 1);
    const vowelThreshold = letters.length >= 14 ? 0.28 : (letters.length >= 11 ? 0.22 : 0.16);
    if (vowelRatio < vowelThreshold && transitionRatio > 0.3) return true;
  }
  if (/\S{61,}/.test(str || '')) return true;
  return false;
}

export async function POST(req: NextRequest) {
  const { name, email, thema, nachricht, elapsed, website } = await req.json()

  // Gibberish-Bot-Erkennung (kurze Zufallsstrings) — silent success wie Honeypot
  if (isGibberish(nachricht) || isGibberish(name) || BLOCKED_EMAILS.has(normalizeEmail(email)) || isAdSpam(name, [nachricht, name, email].join(' '))) { return NextResponse.json({ ok: true }); }

  if (website) return NextResponse.json({ ok: true })
  if (!elapsed || elapsed < 3) return NextResponse.json({ error: 'Too fast' }, { status: 400 })
  if (!name || !email || !nachricht) return NextResponse.json({ error: 'Missing fields' }, { status: 400 })
  if (nachricht.split(' ').some((w: string) => w.length > 60)) return NextResponse.json({ error: 'Spam' }, { status: 400 })
  if (name.length > 80) return NextResponse.json({ error: 'Spam' }, { status: 400 })
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: 'Invalid email' }, { status: 400 })

  try {
    await resend.emails.send({
      from: process.env.CONTACT_FROM || 'noreply@pan21.com',
      to: 'info@i-pbx.eu',
      replyTo: email,
      subject: 'Kontaktanfrage i-PBX.eu – ' + (thema || 'Allgemein') + ' von ' + name,
      html: `
        <h2>Neue Kontaktanfrage – i-PBX.eu</h2>
        <table style="border-collapse:collapse;width:100%">
          <tr><td style="padding:8px;font-weight:bold;width:120px">Name:</td><td style="padding:8px">${name}</td></tr>
          <tr><td style="padding:8px;font-weight:bold">E-Mail:</td><td style="padding:8px"><a href="mailto:${email}">${email}</a></td></tr>
          <tr><td style="padding:8px;font-weight:bold">Thema:</td><td style="padding:8px">${thema || '–'}</td></tr>
          <tr><td style="padding:8px;font-weight:bold;vertical-align:top">Nachricht:</td><td style="padding:8px">${nachricht.replace(/\n/g, '<br>')}</td></tr>
        </table>
        <p style="color:#999;font-size:12px;margin-top:24px">Gesendet über i-pbx.eu | Verweildauer: ${elapsed}s</p>
      `,
    })
    return NextResponse.json({ ok: true })
  } catch (err: any) {
    console.error('Contact error:', err)
    return NextResponse.json({ error: 'Mail failed' }, { status: 500 })
  }
}

// Werbe-Spam über Kontaktformulare (z. B. "Tan-Through-Bikinis", Dez. 2026):
// Name ohne einen einzigen Buchstaben (z. B. "999999999") oder ein Link im Text.
// Funktionsdeklaration am Dateiende ist gehoistet und überall nutzbar.
function isAdSpam(name: any, text: any): boolean {
  const n = String(name || '').trim();
  if (n && !/\p{L}/u.test(n)) return true;
  const t = String(text || '').toLowerCase();
  if (/https?:\/\/|www\.|\b[a-z0-9-]+\.(store|shop|online|site|xyz|top|click|link)\b/.test(t)) return true;
  return ['tanthroughswim.store', 'keemail.me'].some(d => t.includes(d));
}
