#!/usr/bin/env node
/* Market Cycles, Regional growth, the Map design: where each region sits, and the outline of the states.

   Writes assets/geo/au-regions.json:
     { source, built, states: <GeoJSON FeatureCollection, one feature per state, properties.name = 'NSW' …>,
       points: { '<region id>': [lng, lat] } }
   A region id is the chart's own (forge_cotality cl_region_history): 'sua' + the ABS Significant Urban Area code
   (2021), or 'lga' + the ABS Local Government Area code (2025). A point is the centre of the area's largest part, from
   the ABS's generalised boundary; a capital sits at its city centre (a Greater Capital City area's centroid can fall in
   bush). Public ABS data (ASGS Edition 3, CC BY 4.0), fetched from the ABS map service -- no Cotality figure is read
   or written, and nothing goes to the database.

   node scripts/build-region-map.mjs            every SUA and every LGA (so a new list needs no rebuild)
   node scripts/build-region-map.mjs --check    report only, write nothing */
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), OUT = join(ROOT, 'assets', 'geo', 'au-regions.json');
const CHECK = process.argv.includes('--check');
const ABS = 'https://geo.abs.gov.au/arcgis/rest/services/';
const STATES = { 1: 'NSW', 2: 'VIC', 3: 'QLD', 4: 'SA', 5: 'WA', 6: 'TAS', 7: 'NT', 8: 'ACT' };
/* a capital at its city centre, not at the centroid of its urban area (Sydney's falls well west of the harbour);
   matched on the ABS's own name for the urban area, so no code is assumed */
const CAPITALS = { Sydney: [151.21, -33.87], Melbourne: [144.96, -37.81], Brisbane: [153.03, -27.47], Adelaide: [138.60, -34.93],
  Perth: [115.86, -31.95], Hobart: [147.33, -42.88], Darwin: [130.84, -12.46], 'Canberra - Queanbeyan': [149.13, -35.28] };

async function layer(service, fields, offset, layerId = 0) {
  const where = '1=1';
  const feats = [];
  for (let from = 0; ; from += 500) {
    const q = new URLSearchParams({ where, outFields: fields, returnGeometry: 'true', outSR: '4326', maxAllowableOffset: String(offset),
      geometryPrecision: '3', orderByFields: fields.split(',')[0], resultOffset: String(from), resultRecordCount: '500', f: 'geojson' });
    let j = null;
    for (let attempt = 1; attempt <= 4 && !j; attempt++) {
      try { const r = await fetch(ABS + service + '/MapServer/' + layerId + '/query', { method: 'POST', body: q, signal: AbortSignal.timeout(120000) });
        if (!r.ok) throw new Error('HTTP ' + r.status); j = await r.json(); if (j.error) throw new Error(JSON.stringify(j.error).slice(0, 200)); }
      catch (e) { j = null; if (attempt === 4) throw new Error(service + ': ' + e.message); await new Promise(res => setTimeout(res, 3000 * attempt)); }
    }
    feats.push(...(j.features || []));
    if (!(j.features || []).length || !(j.exceededTransferLimit || (j.properties && j.properties.exceededTransferLimit))) break;
  }
  return feats;
}
/* planar area and centroid of one ring (lng, lat) */
function ringCentre(ring) {
  let a = 0, x = 0, y = 0;
  for (let i = 0, n = ring.length - 1; i < n; i++) { const [x0, y0] = ring[i], [x1, y1] = ring[i + 1], k = x0 * y1 - x1 * y0; a += k; x += (x0 + x1) * k; y += (y0 + y1) * k; }
  a /= 2; return a ? { area: Math.abs(a), c: [x / (6 * a), y / (6 * a)] } : { area: 0, c: ring[0] };
}
const polys = g => !g ? [] : g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
/* the centre of the largest part: an urban area with an island, or a council with an exclave, sits on its main body */
function centre(g) { let best = null; for (const p of polys(g)) { const r = ringCentre(p[0]); if (!best || r.area > best.area) best = r; } return best && best.area ? best.c.map(v => +v.toFixed(3)) : null; }

console.log('ABS map service: state outlines, urban areas (2021), councils (2025)…');
const [ste, sua, lga] = await Promise.all([
  layer('ASGS2021/STE', 'state_code_2021,state_name_2021', 0.04),
  layer('ASGS2021/SUA', 'sua_code_2021,sua_name_2021', 0.01),
  layer('ASGS2025/LGA', 'LGA_CODE_2025,LGA_NAME_2025', 0.01, 1),   /* layer 1 is the ABS's own generalised councils; its fields are upper case */
]);

/* states: the eight, without the specks (an island under ~120 km² at this scale only adds bytes) */
const states = { type: 'FeatureCollection', features: [] };
for (const f of ste) {
  const name = STATES[+f.properties.state_code_2021]; if (!name) continue;
  const keep = polys(f.geometry).filter(p => ringCentre(p[0]).area >= 0.012).map(p => [p[0].map(([x, y]) => [+x.toFixed(2), +y.toFixed(2)])]);
  states.features.push({ type: 'Feature', properties: { name }, geometry: { type: 'MultiPolygon', coordinates: keep } });
}
const points = {};
let missed = 0;
let capitals = 0;
for (const f of sua) {
  const code = f.properties.sua_code_2021, name = String(f.properties.sua_name_2021 || '');
  if (!/^\d{4}$/.test(code) || /Not in any/i.test(name)) continue;
  const c = CAPITALS[name] || centre(f.geometry); if (CAPITALS[name]) capitals++;
  if (c) points['sua' + code] = c; else missed++;
}
for (const f of lga) { const code = f.properties.LGA_CODE_2025, c = centre(f.geometry); if (!/^\d{5}$/.test(code)) continue; if (c) points['lga' + code] = c; else missed++; }
/* the map draws the eight states: an island territory's council (Norfolk, Christmas, Cocos) has no place on it */
const onMap = ([x, y]) => x > 112 && x < 154.5 && y > -44.5 && y < -9;
let offMap = 0; for (const k of Object.keys(points)) if (!onMap(points[k])) { delete points[k]; offMap++; }

const out = { source: 'ABS, Australian Statistical Geography Standard Edition 3: states and Significant Urban Areas 2021, Local Government Areas 2025 (CC BY 4.0). Generalised.',
  built: new Date().toISOString().slice(0, 10), states, points };
const text = JSON.stringify(out);

console.log('states ' + states.features.length + ' (' + states.features.map(f => f.properties.name + ':' + f.geometry.coordinates.length).join(' ') + ')');
console.log('points ' + Object.keys(points).length + ' (urban areas ' + Object.keys(points).filter(k => k.startsWith('sua')).length + ', councils ' + Object.keys(points).filter(k => k.startsWith('lga')).length + '), capitals placed ' + capitals + ', no boundary for ' + missed + ' (the no-address and offshore codes), off the map ' + offMap);
console.log('size ' + (text.length / 1024).toFixed(1) + ' KB');
if (states.features.length !== 8 || capitals !== 8 || Object.keys(points).length < 600) { console.error('refusing to write: the states or the points look wrong'); process.exit(1); }
if (CHECK) console.log('--check: nothing written');
else { mkdirSync(dirname(OUT), { recursive: true }); writeFileSync(OUT, text); console.log('wrote ' + OUT); }
