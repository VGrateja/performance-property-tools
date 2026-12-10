/* =============================================================================
 * scripts/westpac-vic-hpei.test.mjs — tests for scripts/westpac-vic-hpei.mjs
 *
 *   node --test scripts/westpac-vic-hpei.test.mjs
 *
 * The sentences are written for the test in the shapes the bulletin uses (the
 * bulletin's own text is not copied here). The expected chain values are hand
 * arithmetic: 113 / 0.976 = 115.78, / 1.11 = 104.31, / 0.914 = 114.12.
 * ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readVicHpei, chainVicHpei, VIC_MAX_STEPS } from './westpac-vic-hpei.mjs';

// one bulletin: the time-to-buy paragraph, then the price-expectations paragraph, as the bulletin orders them
const bulletin = (ttbState, hpeiState) =>
  'The time to buy a dwelling index rose 1.3% to 89.6 in the month. ' + ttbState + ' ' +
  'Consumers are less positive about the outlook for prices. The Index of House Price Expectations fell 9.0% to 104.5 in the month. ' +
  'Just over a third expect prices to decline over the next year. ' + hpeiState + ' The Reserve Bank next meets in a month.';
const TTB = 'By state, buyer sentiment is highest in Victoria (101) and lower in Queensland (93).';
const close = (a, b, msg) => assert.ok(Math.abs(a - b) <= 0.05, `${msg}: got ${a}, expected ${b}`);

test('reads a level printed with its change in brackets', () => {
  const r = readVicHpei(bulletin(TTB, 'New South Wales fell with the nation (-13% to 103) while the fall in Victoria was smaller (-2.4% to 113).'));
  assert.equal(r.level, 113); assert.equal(r.pct, -2.4);
});

test('reads a level printed in words, taking the sign from the direction word', () => {
  const r = readVicHpei(bulletin(TTB, 'Victoria went the other way, with a 5% rise to 168.'));
  assert.equal(r.level, 168); assert.equal(r.pct, 5);
  const d = readVicHpei(bulletin(TTB, 'The state breakdown showed the index for Victoria down 6.5% to 140.'));
  assert.equal(d.level, 140); assert.equal(d.pct, -6.5);
});

test('reads the first of two states in one sentence without taking the other state’s figure', () => {
  const r = readVicHpei(bulletin(TTB, 'Price expectations fell in Victoria (-18% to 121) and New South Wales (-19% to 125).'));
  assert.equal(r.level, 121); assert.equal(r.pct, -18);
  const s = readVicHpei(bulletin(TTB, 'Price expectations fell in New South Wales (-19% to 125) and Victoria (-18% to 121), where prices are correcting.'));
  assert.equal(s.level, 121); assert.equal(s.pct, -18);
});

test('reads a change printed without a level', () => {
  const r = readVicHpei(bulletin(TTB, 'By state, expectations eased in Victoria (-8.6%) and firmed in NSW (+3.9%).'));
  assert.equal(r.level, null); assert.equal(r.pct, -8.6);
  assert.equal(readVicHpei(bulletin(TTB, 'By state, most of the rise came from Victoria (+11%), with Queensland up a little (+4.3%).')).pct, 11);
});

test('reads a level printed on its own in the price-expectations paragraph', () => {
  const own = readVicHpei(bulletin(TTB, 'Price expectations are stronger in Queensland (169) and softer in Victoria (157).'));
  assert.equal(own.level, 157); assert.equal(own.pct, null);
  // the sentence names no topic itself: the paragraph it sits in does
  assert.equal(readVicHpei(bulletin(TTB, 'Consumers remain less upbeat in Victoria (160).')).level, 160);
  // Victoria first, then another state: the other state's number is not taken
  assert.equal(readVicHpei(bulletin(TTB, 'Expectations are lagging a little in Victoria (165) and Western Australia (166).')).level, 165);
  assert.equal(readVicHpei(bulletin(TTB, 'Queensland (181) strengthened while New South Wales (172) and Victoria (159) weakened.')).level, 159);
});

test('joins a level and a change printed in two sentences', () => {
  const r = readVicHpei(bulletin(TTB, 'By state, expectations eased in Victoria (-8.6%). That leaves Victoria (104) the weakest of the major states.'));
  assert.equal(r.level, 104); assert.equal(r.pct, -8.6);
});

test('reads en-dash and minus-sign negatives as negatives', () => {
  assert.equal(readVicHpei(bulletin(TTB, 'The state breakdown showed a fall in Victoria (–8.6%).')).pct, -8.6);
  assert.equal(readVicHpei(bulletin(TTB, 'The state breakdown showed a fall in Victoria (−2.4% to 113).')).level, 113);
});

test('never reads Victoria’s time-to-buy figure, in either of its shapes', () => {
  // the paired shape, in the time-to-buy paragraph, with nothing about Victoria in the price paragraph
  const paired = bulletin('Most states improved, but not Victoria, where the state index was down 6.5% to 85.', 'The state breakdown showed little change across the major states.');
  assert.equal(readVicHpei(paired), null);
  // both paragraphs carry a Victoria figure: only the price-expectations one is taken
  const both = bulletin('Most states improved, but not Victoria, where the state index was down 6.5% to 85.', 'The falls were largest in New South Wales (-13% to 151) and Victoria (-14.5% to 144).');
  assert.equal(readVicHpei(both).level, 144);
  assert.equal(readVicHpei(bulletin(TTB, 'The state breakdown showed little change across the major states.')), null);
  // a level on its own, in a time-to-buy sentence that names no topic itself (it follows the time-to-buy lead)
  assert.equal(readVicHpei(bulletin('By state, the reading is highest in Victoria (101).', 'The state breakdown showed little change across the major states.')), null);
  // and with a level on its own in BOTH paragraphs, the price-expectations one is taken
  assert.equal(readVicHpei(bulletin(TTB, 'Expectations are lagging a little in Victoria (165).')).level, 165);
});

test('leaves a month blank rather than guess', () => {
  const none = (hpei) => assert.equal(readVicHpei(bulletin(TTB, hpei)), null, hpei);
  none('The state breakdown showed both Queensland and Victoria (both state indexes at 113) easing.');       // a figure shared with another state
  none('The state breakdown showed a move of 8% to 140 in Victoria.');                                       // the figure sits before the word
  none('The state breakdown showed Victoria at 8% to 140 on the month.');                                    // no sign, no direction word
  none('Consumer dwelling price expectations pulled back in every state.');                                  // Victoria not named
  assert.equal(readVicHpei('The state breakdown showed a fall in Victoria (-8.6%).'), null);                 // no topic named at all
  // the nearest sentence naming a topic names both: it decides nothing
  assert.equal(readVicHpei('Price expectations fell while the time to buy a dwelling index rose. The biggest move was in Victoria (95).'), null);
  // two price-expectations sentences that disagree
  none('Price expectations fell in Victoria (-18% to 121). The state breakdown showed Victoria (-12% to 130) leading the falls.');
});

test('works a level back from a printed one through the printed changes', () => {
  const months = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11'];
  const readings = new Map([['2026-07', null], ['2026-08', null], ['2026-09', { level: null, pct: -8.6 }], ['2026-10', { level: null, pct: 11 }], ['2026-11', { level: 113, pct: -2.4 }]]);
  const { levels, rejected } = chainVicHpei(months, readings);
  assert.deepEqual(rejected, []);
  assert.deepEqual([levels.get('2026-11').how, levels.get('2026-11').steps], ['printed', 0]);
  close(levels.get('2026-10').value, 115.78, 'October'); assert.equal(levels.get('2026-10').steps, 1);
  close(levels.get('2026-09').value, 104.31, 'September'); assert.equal(levels.get('2026-09').steps, 2);
  close(levels.get('2026-08').value, 114.12, 'August'); assert.equal(levels.get('2026-08').steps, 3);
  assert.equal(levels.has('2026-07'), false, 'July: August’s bulletin printed no change, so there is no way back to it');
});

test('works a level forward from a printed one, and stops at a month with no reading', () => {
  const months = ['2026-01', '2026-02', '2026-03', '2026-04'];
  const readings = new Map([['2026-01', { level: 150, pct: 2 }], ['2026-02', { level: null, pct: 4 }], ['2026-03', null], ['2026-04', { level: null, pct: -5 }]]);
  const { levels } = chainVicHpei(months, readings);
  close(levels.get('2026-02').value, 156, 'February = 150 × 1.04');
  assert.deepEqual([levels.get('2026-02').how, levels.get('2026-02').from], ['forward', '2026-01']);
  assert.equal(levels.has('2026-03'), false);
  assert.equal(levels.has('2026-04'), false, 'April’s change needs March’s level, which nobody printed');
});

test('never works a level out more than VIC_MAX_STEPS months from a printed one', () => {
  const months = ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06'];
  const readings = new Map(months.map((m, i) => [m, i === 0 ? { level: 100, pct: 1 } : { level: null, pct: 1 }]));
  const { levels } = chainVicHpei(months, readings);
  assert.equal(VIC_MAX_STEPS, 3);
  assert.deepEqual(months.filter(m => levels.has(m)), ['2026-01', '2026-02', '2026-03', '2026-04']);
});

test('does not store a printed level that does not follow from last month’s stored value', () => {
  const months = ['2026-05', '2026-06'];
  const june = new Map([['2026-06', { level: 121, pct: -18 }]]);
  // 148 × 0.82 = 121.4: follows
  assert.equal(chainVicHpei(months, june, new Map([['2026-05', 148]])).levels.get('2026-06').value, 121);
  // 101 × 0.82 = 82.8: the printed 121 would be a different index
  const bad = chainVicHpei(months, june, new Map([['2026-05', 101]]));
  assert.equal(bad.levels.has('2026-06'), false);
  assert.equal(bad.rejected.length, 1); assert.equal(bad.rejected[0].month, '2026-06');
  // and a rejected month is not then worked out from its neighbours
  const three = chainVicHpei(['2026-05', '2026-06', '2026-07'], new Map([['2026-06', { level: 121, pct: -18 }], ['2026-07', { level: 110, pct: -9 }]]), new Map([['2026-05', 101]]));
  assert.equal(three.levels.has('2026-06'), false);
});

test('a stored level checks a printed one but never seeds a chain', () => {
  const { levels } = chainVicHpei(['2026-05', '2026-06'], new Map([['2026-06', { level: null, pct: -18 }]]), new Map([['2026-05', 148]]));
  assert.equal(levels.size, 0);
});

test('rejects a month whose forward and backward values disagree', () => {
  const months = ['2026-01', '2026-02', '2026-03'];
  // forward: 100 × 1.10 = 110; back: 150 / 1.02 = 147.1
  const readings = new Map([['2026-01', { level: 100, pct: 0 }], ['2026-02', { level: null, pct: 10 }], ['2026-03', { level: 150, pct: 2 }]]);
  const { levels, rejected } = chainVicHpei(months, readings);
  assert.equal(levels.has('2026-02'), false);
  assert.ok(rejected.some(r => r.month === '2026-02'));
});

test('a level printed on its own anchors the chain', () => {
  // February printed 160 on its own; March printed "+5% to 168": 160 × 1.05 = 168
  const { levels, rejected } = chainVicHpei(['2026-01', '2026-02', '2026-03'], new Map([['2026-02', { level: 160, pct: null }], ['2026-03', { level: 168, pct: 5 }]]));
  assert.deepEqual(rejected, []);
  assert.equal(levels.get('2026-02').value, 160); assert.equal(levels.get('2026-03').value, 168);
  assert.equal(levels.has('2026-01'), false, 'February printed no change, so there is no way back to January');
  // and it is not checked against a change it does not have: 148 in the store, 121 printed alone
  assert.equal(chainVicHpei(['2026-05', '2026-06'], new Map([['2026-06', { level: 121, pct: null }]]), new Map([['2026-05', 148]])).levels.get('2026-06').value, 121);
});

test('drops both months when two levels read in the same run do not follow from one another', () => {
  // 101 would be a time-to-buy figure read by mistake: 101 × 1.05 = 106, not 168. Nothing says which is wrong.
  const { levels, rejected } = chainVicHpei(['2026-02', '2026-03', '2026-04'], new Map([['2026-02', { level: 101, pct: null }], ['2026-03', { level: 168, pct: 5 }], ['2026-04', { level: null, pct: -14.5 }]]));
  assert.equal(levels.size, 0, 'and April is not worked forward from a dropped March');
  assert.deepEqual(rejected.map(r => r.month).sort(), ['2026-02', '2026-03']);
});
