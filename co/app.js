(function () {
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let report = [], running = false;
function cell(r) {
  if (r.status === 'none') return '<td>no match<br><small>' + esc(r.host) + '</small></td>';
  if (r.status === 'failed') return '<td class="failed">did not answer<br><small>' + esc(r.note) + '</small></td>';
  if (r.status === 'skipped') return '<td class="skipped">' + esc(r.note) + '</td>';
  const list = r.hits.slice(0, 3).map(h => esc(h.name) + '<br><small>' + esc(h.info) + '; ' + h.sep.toFixed(1) + '″' + (h.co ? '; ' + esc(h.co) : '') + '</small>').join('<br>');
  if (/^saved copy/.test(r.host)) return '<td class="match">' + list + '<br><small><b>' + esc(r.host) + '</b></small></td>';
  return '<td class="match">' + list + (r.hits.length > 3 ? '<br><small>+' + (r.hits.length - 3) + ' more</small>' : '') + '</td>';
}
async function one(line, rad, tr) {
  const rec = { input: line, radius_arcsec: rad, checked_utc: new Date().toISOString() };
  const fail = (text, cls) => { rec.verdict = text; tr.innerHTML = '<td>' + esc(line) + '</td><td class="' + cls + '" colspan="5">' + esc(text) + '</td>'; report.push(rec); };
  let pos = CO.parsePosition(line), label = '', also = '';
  if (/^coU/i.test(line) && !pos) return fail('Provisional coU name not understood', 'failed');
  if (!pos && /^[+-]?\d+([.:]\d+)?[ ,;:h]+[+-]?\d/.test(line)) return fail('Looks like a position but the format was not understood', 'failed');
  if (!pos) {
    let r;
    try { r = await CO.resolve(line); } catch (e) { return fail('Lookup failed: ' + e.message, 'failed'); }
    if (!r) return fail('Not found in SIMBAD, SsODNet or VSX by this name (TNS not checked)', 'skipped');
    const names = [...new Set(r.names || [])];
    if (names.length) { also = '<details><summary>' + names.length + ' other names</summary><small>' + names.map(esc).join('<br>') + '</small></details>'; rec.names = names.join('; '); }
    if (r.co) rec.co_id = r.co;
    if (r.asteroid) {
      const o = r.asteroid;
      fail('Solar System object: ' + r.label + (r.co ? ' — ' + r.co : '') + (o.type ? ' — ' + o.type : ''), 'match');
      tr.lastElementChild.insertAdjacentHTML('beforeend', also);
      return;
    }
    pos = r.pos; label = r.label + (r.co ? ' — ' + r.co : '');
  }
  pos.site = $('site').value.trim() || '500';
  const res = CO.SOURCES.map(() => null);
  // only when every check answered, asteroids included
  const prov = () => res.every(Boolean) && CO.verdict(res, rad) === 'No match' ? CO.coU(pos.ra, pos.dec) : '';
  const draw = () => {
    tr.innerHTML = '<td>' + esc(line) + (label ? '<br><small>' + esc(label) + '</small>' : '') + also + '</td><td><b>' + (res.every(Boolean) ? esc(CO.verdict(res, rad)) : 'checking…') + '</b>' + (prov() ? '<br><small>provisional: ' + esc(prov()) + '</small>' : '') + '</td>' +
      res.map(r => r ? cell(r) : '<td>…</td>').join('');
  };
  draw();
  await Promise.all(CO.SOURCES.map(async ([, fn], i) => { res[i] = await CO.checkSource(fn, pos, rad); draw(); }));
  rec.ra_deg = pos.ra; rec.dec_deg = pos.dec; rec.jd = pos.jd; rec.observatory = pos.site; rec.verdict = CO.verdict(res, rad);
  if (prov()) rec.co_id = prov();
  CO.SOURCES.forEach(([name], i) => {
    const r = res[i];
    rec[name] = r.status === 'match' ? r.hits.map(h => h.name + ' (' + h.sep.toFixed(1) + '")').join('; ') + ' [' + r.host + ']' : r.status === 'none' ? 'no match [' + r.host + ']' : r.status + ': ' + r.note;
  });
  report.push(rec);
}
async function run() {
  if (running) return;
  await ready;
  const lines = $('in').value.split('\n').map(s => s.trim()).filter(Boolean);
  if (!lines.length) return;
  if (lines.length > CO.MAXROWS) { $('msg').textContent = 'Limit is ' + CO.MAXROWS + ' lines; you have ' + lines.length + '.'; return; }
  running = true; $('go').disabled = true; $('csv').hidden = true; report = [];
  const rad = Number($('rad').value);
  $('out').hidden = false;
  $('out').tHead.innerHTML = '<tr><th>Input</th><th>Verdict</th>' + CO.SOURCES.map(s => '<th>' + esc(s[0]) + '</th>').join('') + '</tr>';
  const body = $('out').tBodies[0]; body.innerHTML = '';
  const rows = lines.map(l => { const tr = body.insertRow(); tr.innerHTML = '<td>' + esc(l) + '</td><td colspan="5">waiting</td>'; return tr; });
  let next = 0, done = 0;
  await Promise.all([0, 1].map(async () => {
    while (next < lines.length) {
      const i = next++;
      await one(lines[i], rad, rows[i]);
      $('msg').textContent = ++done + ' of ' + lines.length + ' done';
    }
  }));
  running = false; $('go').disabled = false; $('csv').hidden = false;
}
function download() {
  const keys = [...new Set(report.flatMap(Object.keys))];
  // prefix cells that a spreadsheet would read as a formula
  const q = v => { let s = String(v == null ? '' : v); if (/^[=+@\t\r]/.test(s) || /^-(?![\d.])/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const csv = [keys.map(q).join(','), ...report.map(r => keys.map(k => q(r[k])).join(','))].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = 'co-report.csv'; a.click();
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
const ready = fetch('registry.json').then(r => r.json()).then(CO.setRegistry).catch(() => { $('msg').textContent = 'The co list could not be loaded.'; });
$('go').onclick = run; $('csv').onclick = download;
const q = new URLSearchParams(location.search).get('q');
if (q) { $('in').value = q; if (q.trim().split('\n').length === 1) run(); }
})();
