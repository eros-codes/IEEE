/**
 * The circuit board of the home page hero (from the design), as SVG markup with its OLED screens filled from real
 * data: the next event, the member count and the branch's founding year. Every inserted value is XML-escaped.
 */
import type { EventCard } from '@/lib/content-types';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export interface BoardData {
  /** screen 1 */
  s1Label: string;
  s1Value: string;
  s1Foot: string;
  /** screen 2: the next event */
  nextLabel: string;
  nextTitle: string;
  nextWhere: string;
  nextIn: string;
  nextSeats: string;
  /** screen 3, left out (two screens take turns) while «تعداد اعضا» in the settings is empty */
  members: string;
  milestone: string;
  /** 0–10 filled boxes */
  filled: number;
  rev: string;
}

export function boardMarkup(d: BoardData): string {
  const v = Object.fromEntries(Object.entries(d).map(([k, x]) => [k, typeof x === 'string' ? esc(x) : x])) as Record<keyof BoardData, string>;
  const { s1Label, s1Value, s1Foot, nextLabel, nextTitle, nextWhere, nextIn, nextSeats, members, milestone, rev } = v;
  const boxes = Array.from(
    { length: 10 },
    (_, i) => `<rect x="${6 + i * 10}" y="58" width="7" height="8" rx="1" fill="${i < d.filled ? 'var(--oled)' : 'none'}" stroke="var(--oled)" stroke-width=".8"/>`,
  ).join('');
  const screen3 = members
    ? `<g class="scr s3"><text x="4" y="13" style="font-family:'IBM Plex Mono',monospace;font-size:8px;fill:var(--oled-dim)">MEMBERS</text><text x="4" y="44" style="font-family:'IBM Plex Mono',monospace;font-size:24px;font-weight:600;fill:var(--oled)">${members}</text>${boxes}<text x="108" y="76" text-anchor="end" style="font-family:'IBM Plex Mono',monospace;font-size:8px;fill:var(--oled-dim)">${milestone}</text></g>`
    : '';
  return `<rect class="board" x="20" y="20" width="520" height="440" rx="16" stroke-width="1.2"/><circle cx="52" cy="52" r="9" fill="var(--paper)" stroke="var(--line2)"/><circle cx="508" cy="52" r="9" fill="var(--paper)" stroke="var(--line2)"/><circle cx="52" cy="428" r="9" fill="var(--paper)" stroke="var(--line2)"/><circle cx="508" cy="428" r="9" fill="var(--paper)" stroke="var(--line2)"/><path class="tr draw" d="M70 196 H128 L150 196 H204" style="--l:140;--d:0.1s"/><path class="tr draw" d="M70 214 H128 L150 214 H204" style="--l:140;--d:0.15000000000000002s"/><path class="tr draw" d="M70 232 H128 L150 232 H204" style="--l:140;--d:0.2s"/><path class="tr draw" d="M70 250 H128 L150 250 H204" style="--l:140;--d:0.25s"/><path class="tr draw" d="M70 268 H128 L150 268 H204" style="--l:140;--d:0.30000000000000004s"/><path class="tr draw" d="M70 286 H128 L150 286 H204" style="--l:140;--d:0.35s"/><path class="tr draw" d="M232 170 V120 L218 96 V70" style="--l:140;--d:0.35s"/><path class="tr draw" d="M256 170 V140 L249 116 V70" style="--l:140;--d:0.39999999999999997s"/><path class="tr draw" d="M280 170 V120 L280 96 V70" style="--l:140;--d:0.44999999999999996s"/><path class="tr draw" d="M304 170 V140 L311 116 V70" style="--l:140;--d:0.5s"/><path class="tr draw" d="M328 170 V120 L342 96 V70" style="--l:140;--d:0.55s"/><path class="tr draw" d="M356 192 H404 L424 172 H500" style="--l:160;--d:0.5s"/><path class="tr draw" d="M356 214 H404 L432 194 H500" style="--l:160;--d:0.55s"/><path class="tr draw" d="M356 236 H404 L440 216 H500" style="--l:160;--d:0.6s"/><path class="tr draw" d="M356 258 H404 L448 238 H500" style="--l:160;--d:0.65s"/><path class="tr draw" d="M356 280 H404 L456 260 H500" style="--l:160;--d:0.7s"/><path class="tr draw hi" d="M244 314 V350 L270 376 H392 L420 404" style="--l:220;--d:0.7s"/><path class="tr draw" d="M268 314 V340 L290 362 H330" style="--l:90;--d:0.75s"/><path class="tr draw" d="M316 314 V384 L296 404 H160 L136 428" style="--l:260;--d:0.8s"/><path class="tr draw" d="M340 314 V330 L372 362 H470" style="--l:160;--d:0.85s"/><path class="pulse hi" d="M244 314 V350 L270 376 H392 L420 404" pathLength="100" style="--pd:1.8s;--pt:7.0s"/><path class="pulse" d="M70 232 H128 L150 232 H204" pathLength="100" style="--pd:3.2s;--pt:8.5s"/><path class="pulse" d="M356 214 H404 L432 194 H500" pathLength="100" style="--pd:4.6s;--pt:9.0s"/><path class="pulse" d="M280 170 V140 L294 116 V70" pathLength="100" style="--pd:6.0s;--pt:7.8s"/><path class="pulse" d="M316 314 V384 L296 404 H160 L136 428" pathLength="100" style="--pd:2.6s;--pt:10.0s"/><circle class="via" cx="150" cy="196" r="5"/><circle class="via" cx="150" cy="286" r="5"/><circle class="via" cx="404" cy="192" r="5"/><circle class="via" cx="404" cy="280" r="5"/><circle class="via" cx="330" cy="362" r="5"/><circle class="via" cx="470" cy="362" r="5"/><circle class="via" cx="160" cy="404" r="5"/><circle class="via" cx="500" cy="172" r="5"/><circle class="via" cx="500" cy="194" r="5"/><circle class="via" cx="500" cy="216" r="5"/><circle class="via" cx="500" cy="238" r="5"/><circle class="via" cx="500" cy="260" r="5"/><circle class="via" cx="136" cy="428" r="5"/><rect class="pad" x="52" y="190" width="22" height="12" rx="2"/><rect class="pad" x="52" y="208" width="22" height="12" rx="2"/><rect class="pad" x="52" y="226" width="22" height="12" rx="2"/><rect class="pad" x="52" y="244" width="22" height="12" rx="2"/><rect class="pad" x="52" y="262" width="22" height="12" rx="2"/><rect class="pad" x="52" y="280" width="22" height="12" rx="2"/><rect class="pad" x="223" y="58" width="18" height="10" rx="2"/><rect class="pad" x="223" y="80" width="18" height="10" rx="2"/><rect class="pad" x="271" y="58" width="18" height="10" rx="2"/><rect class="pad" x="271" y="80" width="18" height="10" rx="2"/><rect class="pad" x="319" y="58" width="18" height="10" rx="2"/><rect class="pad" x="319" y="80" width="18" height="10" rx="2"/><rect class="pad" x="494" y="160" width="14" height="22" rx="2"/><rect class="pad" x="494" y="248" width="14" height="22" rx="2"/><circle class="via" cx="232" cy="170" r="4"/><circle class="via" cx="256" cy="170" r="4"/><circle class="via" cx="280" cy="170" r="4"/><circle class="via" cx="304" cy="170" r="4"/><circle class="via" cx="328" cy="170" r="4"/><circle class="via" cx="232" cy="314" r="4"/><circle class="via" cx="256" cy="314" r="4"/><circle class="via" cx="280" cy="314" r="4"/><circle class="via" cx="304" cy="314" r="4"/><circle class="via" cx="328" cy="314" r="4"/><circle class="via" cx="204" cy="196" r="4"/><circle class="via" cx="204" cy="218" r="4"/><circle class="via" cx="204" cy="240" r="4"/><circle class="via" cx="204" cy="262" r="4"/><circle class="via" cx="204" cy="284" r="4"/><circle class="via" cx="352" cy="196" r="4"/><circle class="via" cx="352" cy="218" r="4"/><circle class="via" cx="352" cy="240" r="4"/><circle class="via" cx="352" cy="262" r="4"/><circle class="via" cx="352" cy="284" r="4"/><g aria-hidden="true"><rect class="chip" x="206" y="172" width="144" height="140" rx="6"/><circle cx="254" cy="184" r="3.2" fill="none" stroke="var(--copper)" stroke-width="1.4"/><circle cx="270" cy="184" r="3.2" fill="none" stroke="var(--copper)" stroke-width="1.4"/><circle cx="286" cy="184" r="3.2" fill="none" stroke="var(--copper)" stroke-width="1.4"/><circle cx="302" cy="184" r="3.2" fill="none" stroke="var(--copper)" stroke-width="1.4"/><text x="278" y="304" text-anchor="middle" style="font-family:'IBM Plex Mono',monospace;font-size:8px;letter-spacing:.14em;fill:#6E747C">GND VCC SCL SDA</text><rect x="216" y="194" width="124" height="96" rx="3" fill="#050607"/><svg x="222" y="200" width="112" height="80" viewBox="0 0 112 80" overflow="hidden"><g class="scr s1"><text x="4" y="11" style="font-family:'IBM Plex Mono',monospace;font-size:8px;fill:var(--oled-dim)">${s1Label}</text><text x="108" y="11" text-anchor="end" style="font-family:'IBM Plex Mono',monospace;font-size:8px;fill:var(--oled-dim)">${s1Value}</text><path d="M4 62 H108" stroke="var(--oled-dim)" stroke-width=".6" stroke-dasharray="2 3" fill="none"/><path class="spark" d="M4.0 54.1 L12.0 48.9 L20.0 56.8 L28.0 41.0 L36.0 46.2 L44.0 51.5 L52.0 38.4 L60.0 30.5 L68.0 43.6 L76.0 48.9 L84.0 33.1 L92.0 25.2 L100.0 38.4 L108.0 20.0" pathLength="100" fill="none" stroke="var(--oled)" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"/><text x="4" y="76" style="font-family:'IBM Plex Mono',monospace;font-size:8px;fill:var(--oled-dim)">${s1Foot}</text></g><g class="scr s2"><text x="4" y="13" style="font-family:'IBM Plex Mono',monospace;font-size:8px;fill:var(--oled-dim)">${nextLabel}</text><text x="4" y="36" style="font-family:'IBM Plex Mono',monospace;font-size:12px;font-weight:600;fill:var(--oled)">${nextTitle}</text><text x="4" y="51" style="font-family:'IBM Plex Mono',monospace;font-size:8px;fill:var(--oled)">${nextWhere}</text><text x="4" y="72" style="font-family:'IBM Plex Mono',monospace;font-size:10px;fill:var(--oled)">${nextIn}<tspan class="blink">_</tspan></text><text x="108" y="72" text-anchor="end" style="font-family:'IBM Plex Mono',monospace;font-size:8px;fill:var(--oled-dim)">${nextSeats}</text></g>${screen3}</svg><rect x="216" y="194" width="124" height="96" rx="3" fill="none" stroke="#2A2E35"/></g><circle class="led" cx="428" cy="410" r="12" style="fill:var(--copper-soft);stroke:var(--copper);stroke-width:1.6"/><text class="silk" x="42" y="180">J1</text><text class="silk" x="206" y="160">DISP1 · OLED 128×64</text><text class="silk" x="220" y="48">R1  R2  R3</text><text class="silk" x="478" y="150">C4</text><text class="silk" x="446" y="436">D1</text><text class="silk" x="40" y="462">IEEE SB · UNIV. OF TABRIZ · REV ${rev}</text><text class="silk" x="430" y="462">MADE IN TABRIZ</text>`;
}

/** What the board's little screens show. The text is English capitals (the OLED font), so it stays short. */
export function boardScreens(next: EventCard | undefined, now: number, founded: string, members: number) {
  const up = (t: string, n: number) => {
    const s = t.toUpperCase().replace(/\s+/g, ' ').trim();
    return s.length > n ? `${s.slice(0, n - 1)}…` : s;
  };
  const kinds: Record<string, string> = {
    workshop: 'WORKSHOP',
    class: 'CLASS',
    conference: 'CONFERENCE',
    competition: 'CONTEST',
    webinar: 'WEBINAR',
    visit: 'VISIT',
    other: 'EVENT',
  };
  let nextIn = 'SEE /EVENTS';
  if (next) {
    const ms = new Date(next.startsAt).getTime() - now;
    if (ms <= 0) nextIn = 'LIVE NOW';
    else {
      const h = Math.floor(ms / 3_600_000);
      nextIn = `T-${String(Math.floor(h / 24)).padStart(2, '0')}d ${String(h % 24).padStart(2, '0')}h`;
    }
  }
  const year = Number(founded);
  const gYear = year > 1300 && year < 1500 ? String(year + 621) : '';
  const step = members >= 1000 ? 500 : 100;
  const goal = members ? (Math.floor(members / step) + 1) * step : 0;
  const en = (iso: string) => new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', timeZone: 'Asia/Tehran' }).format(new Date(iso)).toUpperCase();
  return {
    s1Label: 'IEEE SB',
    s1Value: gYear ? `EST ${gYear}` : '',
    s1Foot: 'LEARN · BUILD · COMPETE',
    nextLabel: next ? `NEXT ${kinds[next.eventType] ?? 'EVENT'}` : 'NEXT EVENT',
    nextTitle: next ? up(next.titleEn || next.slug.replace(/-/g, ' '), 16) : 'COMING SOON',
    nextWhere: next ? (next.isOnline ? `ONLINE · ${en(next.startsAt)}` : en(next.startsAt)) : '',
    nextIn,
    nextSeats: next?.registration.seatsLeft != null ? `${next.registration.seatsLeft} LEFT` : '',
    members: members ? String(members) : '',
    milestone: goal ? `NEXT ${goal}` : '',
    filled: goal ? Math.round(((members - (goal - step)) / step) * 10) : 0,
    rev: new Intl.DateTimeFormat('en-u-ca-persian', { year: 'numeric', timeZone: 'Asia/Tehran' }).format(new Date(now)).replace(/\D/g, ''),
  };
}
