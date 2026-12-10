// =============================================================================
// westpac-vic-hpei.mjs — VICTORIA's House Price Expectations Index, read from the
// commentary of the public Westpac–Melbourne Institute Consumer Sentiment
// bulletin. Pure functions: ingest-westpac-hpei.mjs fetches the PDFs and stores.
//
// WHY THIS EXISTS (Van, 2026-12-10 — "still no way to automate this?" … "yes, build it"):
//   The bulletin has no state table, and the 2026-10-12 note said it gave only
//   Victoria's % change. Re-read 2026-12-10 over April 2025 – November 2026 (19
//   bulletins; June 2025 is not on a known path): the state sentence of its
//   price-expectations paragraph prints Victoria's LEVEL in eleven of them — on
//   its own ("Victoria (157)", "Victoria (160)") or with the month's change
//   ("Victoria (-18% to 121)", "a 5% rise to 168") — only the change in two
//   ("Victoria (-8.6%)", "Victoria (+11%)") and nothing usable in six. All nine
//   stored months it could be compared with agree: May, Aug, Oct, Dec 2025 and
//   Feb, Mar, Apr, Jun 2026 as printed, and May 2026 148 = 121 / 0.82. So this
//   reads the series the way it was being kept by hand.
//
// THE TRAP — the same bulletin prints Victoria's "Time to buy a dwelling" index
//   in the same shapes ("Victoria (101)", "its state index down 6.5% to 85"), one
//   paragraph earlier. A Victoria figure counts only when the nearest topic named
//   at or before its sentence is price expectations and not time to buy / buyer
//   sentiment. A sentence that names both decides nothing: the month stays blank.
//
// WHAT IS READ
//   level only       "Victoria (157)"
//   level + change   "Victoria (-18% to 121)" · "Victoria … a 5% rise to 168"
//   change only      "Victoria (-8.6%)" · "Victoria (+11%)"
// WHAT IS NEVER READ — a change with no sign and no direction word, a figure
//   that sits before the word Victoria, a figure shared with another state
//   ("both at 93"), two Victoria sentences that disagree. Those months stay
//   blank for a person (the Sentiment card). Nothing is interpolated.
//
// CHAINING — a printed level is the only anchor. From it a month is worked
//   forward (last month's level × this month's printed change) or back (next
//   month's level ÷ next month's printed change), at most VIC_MAX_STEPS months
//   from the anchor; the bulletin rounds, so each step can add about half a
//   point. A level already in the store never seeds a chain (the store does not
//   say whether it was printed or worked out) — it is used only to check a
//   level printed with its change: last month's value × the printed change must
//   land within VIC_TOL of the printed level. When last month's value is the
//   store's, the new month is not stored; when both were read in this run,
//   neither is. A level printed on its own has no change to check it by and
//   rests on the topic rule alone — the run's output names those months.
// =============================================================================

export const VIC_MAX_STEPS = 3;   // months a level may be worked out from a printed one
export const VIC_TOL = 2;         // index points: rounding of a whole-number level and a rounded % change

const norm = (s) => String(s).replace(/[‒–—−]/g, '-').replace(/\s+/g, ' ');   // every dash variant → hyphen (the NAB sign trap)
const HPEI = /price expectations/i;
const TTB = /time to buy a dwelling|buyer sentiment/i;   // "homebuyer sentiment" too
const VIC = /\b(?:Victoria|Vic)\b/;
const OTHER_STATE = /\b(?:New South Wales|NSW|Queensland|Qld|Western Australia|WA|South Australia|SA|Tasmania|Tas|Northern Territory|NT|ACT)\b/;
const UP = /\b(?:rise|rose|risen|gain|gained|increase|increased|lift|lifted|jump|jumped|up|surge|surged|climb|climbed|rebound|rebounded)\b/i;
const DOWN = /\b(?:fall|fell|fallen|decline|declined|drop|dropped|down|pull-?back|slump|slumped|slide|slid|slip|slipped|dip|dipped)\b/i;
const LOOK_BACK = 12;             // sentences searched for the topic a Victoria sentence belongs to

const direction = (s) => { const up = UP.test(s), down = DOWN.test(s); return up === down ? 0 : (up ? 1 : -1); };

/* which index the sentence at i is about: 'hpei' | 'ttb' | null. Its own words decide; when it
   names neither, the nearest earlier sentence that names one does (the bulletin runs the time-to-buy
   paragraph, then the price-expectations paragraph, each with its own "by state" sentence). */
function topicAt(sents, i) {
  for (let j = i; j >= 0 && j >= i - LOOK_BACK; j--) {
    const h = HPEI.test(sents[j]), t = TTB.test(sents[j]);
    if (h && t) return null;
    if (h || t) return h ? 'hpei' : 'ttb';
  }
  return null;
}

/* the figure in one sentence's Victoria clause (from the word Victoria to the next state named, or the end) */
function readClause(sentence) {
  const vic = sentence.match(VIC); if (!vic) return null;
  let clause = sentence.slice(vic.index);
  const next = clause.slice(vic[0].length).search(OTHER_STATE); if (next >= 0) clause = clause.slice(0, vic[0].length + next);
  const paired = clause.match(/([+-])?\s?(\d{1,2}(?:\.\d{1,2})?)%\s*(?:(rise|gain|increase|lift|jump|fall|decline|drop)\b)?,?\s+to\s+(?:just\s+|only\s+|around\s+|about\s+)?(\d{2,3}(?:\.\d)?)(?![\d%])/i);
  if (paired) {
    const sign = paired[1] ? (paired[1] === '-' ? -1 : 1) : (direction(paired[3] || '') || direction(clause.slice(Math.max(0, paired.index - 30), paired.index)));
    if (!sign) return null;                                    // "8% to 140" with nothing to say which way: not read
    return { level: Number(paired[4]), pct: sign * Number(paired[2]) };
  }
  const only = clause.match(/\(\s*([+-])\s?(\d{1,2}(?:\.\d{1,2})?)%\s*\)/);
  if (only) return { level: null, pct: (only[1] === '-' ? -1 : 1) * Number(only[2]) };
  const bare = clause.slice(vic[0].length).match(/^\s*\(\s*(\d{2,3}(?:\.\d)?)\s*\)/);   // the bracket straight after the word
  return bare ? { level: Number(bare[1]), pct: null } : null;
}

/** Victoria's reading in one bulletin's text → { level, pct, sentence } (level null when only the change is
    printed, pct null when only the level is), or null when the bulletin says nothing usable about Victoria's
    price expectations. */
export function readVicHpei(text) {
  const sents = norm(text).split(/(?<=[.!?])\s+(?=[A-Z"'“‘(-])/);
  let got = null;
  for (let i = 0; i < sents.length; i++) {
    if (!VIC.test(sents[i]) || topicAt(sents, i) !== 'hpei') continue;
    const r = readClause(sents[i]);
    if (!r || (r.pct != null && Math.abs(r.pct) > 60) || (r.level != null && (r.level < 50 || r.level > 250))) continue;
    if (!got) { got = { ...r, sentence: sents[i].slice(0, 300) }; continue; }
    if ((got.pct != null && r.pct != null && Math.abs(got.pct - r.pct) > 0.05) || (got.level != null && r.level != null && got.level !== r.level)) return null;   // two sentences disagree: never pick one
    got = { level: got.level ?? r.level, pct: got.pct ?? r.pct, sentence: got.sentence };
  }
  return got;
}

/** Levels for `months` (consecutive 'YYYY-MM', ascending) from each month's reading.
    readings: Map month → the readVicHpei result (absent or null = nothing read that month).
    stored:   Map month → the level already in the store, used only to check a printed level.
    → { levels: Map month → { value, steps, how: 'printed' | 'forward' | 'back', from? }, rejected: [{ month, why }] } */
export function chainVicHpei(months, readings, stored = new Map()) {
  const levels = new Map(), rejected = [];
  const reject = (month, why) => { levels.delete(month); if (!rejected.some(x => x.month === month)) rejected.push({ month, why }); };
  const pctOf = (m) => { const r = readings.get(m); return r && r.pct != null ? r.pct : null; };
  for (let i = 0; i < months.length; i++) {
    const m = months[i], r = readings.get(m);
    if (!r || r.level == null) continue;
    const before = i > 0 ? months[i - 1] : null, fromStore = before != null && stored.has(before);
    const prev = before == null ? null : (fromStore ? stored.get(before) : (readings.get(before) && readings.get(before).level));
    if (prev != null && r.pct != null && Math.abs(prev * (1 + r.pct / 100) - r.level) > VIC_TOL) {
      const why = `printed ${r.level} (${r.pct > 0 ? '+' : ''}${r.pct}%) does not follow from ${before}'s ${prev}`;
      reject(m, why);
      if (!fromStore) reject(before, `${m}: ${why}`);      // both were read in this run: no telling which is wrong
      continue;
    }
    levels.set(m, { value: r.level, steps: 0, how: 'printed' });
  }
  for (let s = 1; s <= VIC_MAX_STEPS; s++) {
    const add = [];
    for (let i = 0; i < months.length; i++) {
      const m = months[i]; if (levels.has(m) || rejected.some(x => x.month === m)) continue;
      const prev = i > 0 ? levels.get(months[i - 1]) : null, next = i < months.length - 1 ? levels.get(months[i + 1]) : null;
      const fwd = prev && prev.steps === s - 1 && pctOf(m) != null ? prev.value * (1 + pctOf(m) / 100) : null;
      const back = next && next.steps === s - 1 && pctOf(months[i + 1]) != null ? next.value / (1 + pctOf(months[i + 1]) / 100) : null;
      if (fwd != null && back != null && Math.abs(fwd - back) > VIC_TOL) { reject(m, `worked forward ${fwd.toFixed(1)} and back ${back.toFixed(1)} disagree`); continue; }
      if (fwd != null) add.push([m, { value: fwd, steps: s, how: 'forward', from: months[i - 1] }]);
      else if (back != null) add.push([m, { value: back, steps: s, how: 'back', from: months[i + 1] }]);
    }
    if (!add.length) break;
    for (const [m, v] of add) levels.set(m, v);
  }
  return { levels, rejected };
}
