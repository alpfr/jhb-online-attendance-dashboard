/* JHB attendance dashboard. Plain JavaScript, no libraries.
   Every value from the server is written with textContent, never as HTML. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const NS = 'http://www.w3.org/2000/svg';
  const COLORS = { jhb: '#257de0', charlotte: '#f47230', bible: '#b98500' };
  const PROGRAM_COLOR = '#00876a';
  const state = { cfg: null, me: null, rows: [], tab: 'services', svc: null, start: '', end: '' };

  // ---------- small helpers ----------
  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else n.setAttribute(k, v);
    }
    for (const k of kids) if (k != null) n.append(k);
    return n;
  };
  const svg = (tag, attrs = {}) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    return n;
  };
  const fmt = (n) => Math.round(n).toLocaleString('en-US');
  const D = (s) => new Date(s + 'T00:00:00Z');
  const iso = (d) => d.toISOString().slice(0, 10);
  const addDays = (s, n) => { const d = D(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
  const addMonths = (s, n) => { const d = D(s); d.setUTCMonth(d.getUTCMonth() + n); return iso(d); };
  const dayCount = (a, b) => Math.round((D(b) - D(a)) / 86400000);
  const fD = (s) => D(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const fDY = (s) => D(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  const fMonth = (ym) => D(ym + '-01').toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const weekday = (s) => D(s).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
  const pct = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1) + '%';
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const groups = (kind) => state.cfg.groups.filter((g) => g.kind === kind);
  const group = (key) => state.cfg.groups.find((g) => g.key === key);
  const chName = (c) => state.cfg.channels[c] || c;

  // ---------- data ----------
  // One row per date for a service or program: {date, total, ch: {channel: count}}
  const byDate = (key) => {
    const m = new Map();
    for (const r of state.rows) {
      if (r.group !== key) continue;
      if (!m.has(r.date)) m.set(r.date, { date: r.date, total: 0, ch: {} });
      const o = m.get(r.date);
      o.total += r.count;
      o.ch[r.channel] = (o.ch[r.channel] || 0) + r.count;
    }
    return [...m.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
  };
  const within = (rows) => rows.filter((r) => (!state.start || r.date >= state.start) && (!state.end || r.date <= state.end));
  const bounds = () => {
    const d = state.rows.filter((r) => r.kind === 'service').map((r) => r.date).sort();
    return d.length ? { min: d[0], max: d[d.length - 1] } : null;
  };
  const stats = (all) => {
    const rows = within(all);
    if (!rows.length) return null;
    const avg = mean(rows.map((r) => r.total));
    const peak = rows.reduce((a, b) => (b.total > a.total ? b : a));
    const last = rows[rows.length - 1];
    let change = null;
    const b = bounds();
    if (state.start && b) {
      const end = state.end || b.max;
      const days = dayCount(state.start, end) + 1;
      const from = addDays(state.start, -days);
      const prev = all.filter((r) => r.date >= from && r.date < state.start);
      if (prev.length) { const pa = mean(prev.map((r) => r.total)); change = ((avg - pa) / pa) * 100; }
    }
    return { rows, weeks: rows.length, from: rows[0].date, to: last.date, avg, peak, last, change };
  };

  // ---------- charts ----------
  // points: [{date, v, lines: [text]}]
  const lineChart = (box, points, { color, avg, label }) => {
    box.replaceChildren();
    if (!points.length) { box.append(el('p', { class: 'note', text: 'No counts in these dates.' })); return; }
    const W = Math.max(260, box.clientWidth || 320), H = 250, ml = 44, mr = 22, mt = 14, mb = 28;
    const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': label });
    const max = Math.max(...points.map((p) => p.v), 1);
    const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000].find((t) => max / t <= 5) || 10000;
    const top = Math.ceil(max / step) * step;
    const t0 = D(points[0].date).getTime(), t1 = D(points[points.length - 1].date).getTime();
    const x = (d) => (t1 === t0 ? (ml + W - mr) / 2 : ml + ((D(d).getTime() - t0) / (t1 - t0)) * (W - ml - mr));
    const y = (v) => H - mb - (v / top) * (H - mt - mb);
    for (let g = 0; g <= top; g += step) {
      s.append(svg('line', { x1: ml, x2: W - mr, y1: y(g), y2: y(g), stroke: '#ece8df' }));
      const t = svg('text', { x: ml - 8, y: y(g) + 4, 'text-anchor': 'end' }); t.textContent = fmt(g); s.append(t);
    }
    const every = Math.max(1, Math.ceil(points.length / Math.max(2, Math.floor((W - ml - mr) / 56))));
    const labelIdxs = [];
    points.forEach((_, i) => { if (i % every === 0) labelIdxs.push(i); });
    const lastIdx = points.length - 1;
    if (lastIdx > 0 && labelIdxs[labelIdxs.length - 1] !== lastIdx) {
      if (x(points[lastIdx].date) - x(points[labelIdxs[labelIdxs.length - 1]].date) < 42) labelIdxs.pop();
      labelIdxs.push(lastIdx);
    }
    for (const i of labelIdxs) {
      const px = x(points[i].date);
      const t = svg('text', { x: px, y: H - 8, 'text-anchor': px < ml + 18 ? 'start' : px > W - mr - 18 ? 'end' : 'middle' });
      t.textContent = fD(points[i].date); s.append(t);
    }
    if (avg != null) s.append(svg('line', { x1: ml, x2: W - mr, y1: y(avg), y2: y(avg), stroke: '#8a8f9b', 'stroke-dasharray': '4 4' }));
    s.append(svg('path', { d: points.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(p.v).toFixed(1)}`).join(''), fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    for (const p of points) s.append(svg('circle', { cx: x(p.date), cy: y(p.v), r: points.length > 30 ? 2.5 : 4, fill: color, stroke: '#fff', 'stroke-width': 1.5 }));
    const mark = svg('circle', { r: 6, fill: 'none', stroke: color, 'stroke-width': 2, visibility: 'hidden' });
    s.append(mark);
    const tip = el('div', { class: 'tip', hidden: '' });
    const show = (ev) => {
      const r = s.getBoundingClientRect();
      const mx = ((ev.clientX - r.left) / r.width) * W;
      let best = points[0];
      for (const p of points) if (Math.abs(x(p.date) - mx) < Math.abs(x(best.date) - mx)) best = p;
      mark.setAttribute('cx', x(best.date)); mark.setAttribute('cy', y(best.v)); mark.setAttribute('visibility', 'visible');
      tip.replaceChildren(el('b', { text: `${fDY(best.date)}: ${fmt(best.v)}` }), ...best.lines.map((l) => el('span', { text: l })));
      tip.hidden = false;
      const k = r.width / W, tw = tip.offsetWidth, th = tip.offsetHeight;
      tip.style.left = Math.min(Math.max(0, x(best.date) * k - tw / 2), Math.max(0, r.width - tw)) + 'px';
      tip.style.top = (y(best.v) * k - th - 12 < 0 ? y(best.v) * k + 14 : y(best.v) * k - th - 12) + 'px';
    };
    s.addEventListener('pointermove', show);
    s.addEventListener('pointerdown', show);
    s.addEventListener('pointerleave', () => { tip.hidden = true; mark.setAttribute('visibility', 'hidden'); });
    box.append(s, tip);
  };
  const spark = (box, rows, color, label) => {
    box.replaceChildren();
    if (rows.length < 2) return;
    const W = Math.max(60, box.clientWidth || 120), H = 34;
    const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': label });
    const max = Math.max(...rows.map((r) => r.total), 1);
    const t0 = D(rows[0].date).getTime(), t1 = D(rows[rows.length - 1].date).getTime();
    const x = (d) => 3 + ((D(d).getTime() - t0) / (t1 - t0 || 1)) * (W - 8);
    const y = (v) => H - 3 - (v / max) * (H - 7);
    s.append(svg('path', { d: rows.map((r, i) => `${i ? 'L' : 'M'}${x(r.date).toFixed(1)},${y(r.total).toFixed(1)}`).join(''), fill: 'none', stroke: color, 'stroke-width': 1.75, 'stroke-linejoin': 'round' }));
    const last = rows[rows.length - 1];
    s.append(svg('circle', { cx: x(last.date), cy: y(last.total), r: 3, fill: color }));
    box.append(s);
  };
  const changeNode = (change, suffix) => {
    const n = el('span', { class: 'chg' });
    if (change != null) n.append(el('span', { class: change > 0 ? 'up' : change < 0 ? 'down' : '', text: pct(change) }), ' ' + suffix);
    return n;
  };
  const tile = (label, value, note) => el('div', { class: 'card tile' }, el('div', { class: 'k', text: label }), el('span', { class: 'big', text: value }), typeof note === 'string' ? el('div', { class: 'n', text: note }) : note);
  const table = (node, head, body, hide = new Set()) => {
    const keep = head.map((_, i) => !hide.has(i));
    const row = (cells, tag) => el('tr', {}, ...cells.filter((_, i) => keep[i]).map((c) => el(tag, { text: c })));
    node.replaceChildren(el('thead', {}, row(head, 'th')), el('tbody', {}, ...body.map((r) => row(r, 'td'))));
  };

  // ---------- weekly services ----------
  const renderServices = () => {
    const b = bounds();
    const services = groups('service');
    if (!state.svc || !services.some((g) => g.key === state.svc)) state.svc = services[0].key;
    const startEl = $('#range-start'), endEl = $('#range-end');
    if (b) {
      startEl.min = endEl.min = b.min; startEl.max = endEl.max = b.max;
      if (document.activeElement !== startEl) startEl.value = state.start || b.min;
      if (document.activeElement !== endEl) endEl.value = state.end || b.max;
    }
    $$('[data-preset]').forEach((btn) => {
      const r = b ? preset(btn.dataset.preset) : null;
      const s = b && state.start > b.min ? state.start : '', e = b && state.end && state.end < b.max ? state.end : '';
      btn.classList.toggle('on', !!r && r.start === s && r.end === e);
    });

    const cards = $('#svc-cards');
    cards.replaceChildren(...services.map((g) => {
      const all = byDate(g.key), st = stats(all);
      const sp = el('span', { class: 'spark' });
      const btn = el('button', { type: 'button', class: 'svc' + (g.key === state.svc ? ' on' : ''), 'aria-pressed': g.key === state.svc ? 'true' : 'false' },
        el('b', { text: g.name }), el('small', { text: g.when || '' }),
        el('span', { class: 'big', text: st ? fmt(st.avg) : '—' }),
        changeNode(st ? st.change : null, 'on the period before'), sp);
      btn.addEventListener('click', () => { state.svc = g.key; renderServices(); });
      requestAnimationFrame(() => spark(sp, within(all), COLORS[g.key] || '#257de0', `${g.name} viewers each week in the chosen dates`));
      return btn;
    }));

    const g = group(state.svc), all = byDate(g.key), st = stats(all), color = COLORS[g.key] || '#257de0';
    renderBrief(services);
    $('#svc-chart-title').textContent = `${g.name}: viewers each week`;
    $('#svc-plat-title').textContent = `${g.name}: by channel`;
    $('#svc-month-title').textContent = `${g.name}: month by month`;
    $('#svc-weeks-title').textContent = `${g.name}: show every week, by date`;
    const lead = $('#svc-lead'), tiles = $('#svc-tiles');
    if (!st) {
      lead.textContent = `${g.name} has no count recorded in these dates. Choose a wider range or another service.`;
      tiles.replaceChildren(); $('#svc-chart').replaceChildren(); $('#svc-plat').replaceChildren(); $('#svc-months').replaceChildren(); $('#svc-weeks').replaceChildren();
      return;
    }
    lead.replaceChildren('From ', el('b', { text: fDY(st.from) }), ' to ', el('b', { text: fDY(st.to) }), ', ', el('b', { text: g.name }), ' averaged ', el('b', { text: fmt(st.avg) }), ' online viewers a week across ', el('b', { text: String(st.weeks) }), ' recorded weeks');
    if (st.change != null) lead.append(', ', el('b', { class: st.change > 0 ? 'up' : st.change < 0 ? 'down' : '', text: pct(st.change) }), ' on the same length of time before');
    lead.append('.');
    tiles.replaceChildren(
      tile('Average per week', fmt(st.avg), st.change != null ? changeNode(st.change, 'on the period before') : 'Chosen dates'),
      tile('Highest week', fmt(st.peak.total), fDY(st.peak.date)),
      tile('Latest week', fmt(st.last.total), fDY(st.last.date)),
      tile('Weeks recorded', String(st.weeks), `${fD(st.from)} to ${fD(st.to)}`));

    lineChart($('#svc-chart'), st.rows.map((r) => ({ date: r.date, v: r.total, lines: g.channels.filter((c) => r.ch[c]).map((c) => `${chName(c)} ${fmt(r.ch[c])}`) })), { color, avg: st.avg, label: `${g.name} online viewers each week from ${fDY(st.from)} to ${fDY(st.to)}` });

    const sums = {}; let total = 0;
    for (const r of st.rows) for (const [c, v] of Object.entries(r.ch)) { sums[c] = (sums[c] || 0) + v; total += v; }
    const plat = Object.entries(sums).map(([c, v]) => ({ c, per: v / st.weeks, share: total ? (v / total) * 100 : 0 })).sort((a, b2) => b2.per - a.per);
    const maxPer = Math.max(...plat.map((p) => p.per), 1);
    $('#svc-plat').replaceChildren(...plat.map((p) => {
      const bar = el('i'); bar.style.width = Math.max(1, (p.per / maxPer) * 100) + '%'; bar.style.background = color;
      return el('div', { class: 'bar' }, el('span', { text: chName(p.c) }), el('div', {}, bar), el('span', { class: 'v', text: fmt(p.per) }), el('span', { class: 's', text: Math.round(p.share) + '%' }));
    }));

    const months = new Map();
    for (const r of st.rows) { const k = r.date.slice(0, 7); if (!months.has(k)) months.set(k, []); months.get(k).push(r.total); }
    table($('#svc-months'), ['Month', 'Weeks', 'Average', 'Highest'],
      [...months].sort((a, b2) => (a[0] < b2[0] ? 1 : -1)).map(([k, v]) => [fMonth(k), String(v.length), fmt(mean(v)), fmt(Math.max(...v))]));

    const hide = new Set(g.channels.map((c, i) => (st.rows.every((r) => !r.ch[c]) ? i + 1 : -1)).filter((i) => i > 0));
    table($('#svc-weeks'), ['Date', ...g.channels.map(chName), 'Total'],
      [...st.rows].reverse().map((r) => [fDY(r.date), ...g.channels.map((c) => fmt(r.ch[c] || 0)), fmt(r.total)]), hide);
  };
  const renderBrief = (services) => {
    const box = $('#svc-brief'), list = $('#brief-bullets');
    const items = [];
    const plainLines = [];

    for (const sg of services) {
      const s = stats(byDate(sg.key));
      if (!s) {
        const msg = 'no counts recorded in the chosen dates.';
        items.push(el('li', {}, el('strong', { text: `${sg.name}: ` }), msg));
        plainLines.push(`${sg.name}: ${msg}`);
        continue;
      }
      const first = s.rows[0];
      const periodChg = s.rows.length >= 2 && first.total > 0 ? ((s.last.total - first.total) / first.total) * 100 : null;
      const chg = s.change != null ? ` (${pct(s.change)} vs prior)` : '';
      const spanChgText = periodChg != null ? ` · ${pct(periodChg)} (${fD(first.date)} → ${fD(s.last.date)})` : '';
      const detail = `averaged ${fmt(s.avg)}/wk across ${s.weeks} ${s.weeks === 1 ? 'week' : 'weeks'}${chg} · latest ${fmt(s.last.total)} (${fD(s.last.date)}) · peak ${fmt(s.peak.total)} (${fD(s.peak.date)})${spanChgText}.`;
      const li = el('li', {}, el('strong', { text: `${sg.name}: ` }), `averaged ${fmt(s.avg)}/wk across ${s.weeks} ${s.weeks === 1 ? 'week' : 'weeks'}`);
      if (s.change != null) li.append(' (', el('span', { class: s.change > 0 ? 'up' : s.change < 0 ? 'down' : '', text: pct(s.change) }), ' vs prior)');
      li.append(` · latest ${fmt(s.last.total)} (${fD(s.last.date)}) · peak ${fmt(s.peak.total)} (${fD(s.peak.date)})`);
      if (periodChg != null) li.append(' · ', el('span', { class: periodChg > 0 ? 'up' : periodChg < 0 ? 'down' : '', text: pct(periodChg) }), ` (${fD(first.date)} → ${fD(s.last.date)})`);
      li.append('.');
      items.push(li);
      plainLines.push(`${sg.name}: ${detail}`);
    }

    const progRuns = groups('program').map((pg) => ({ pg, days: byDate(pg.key) })).filter((x) => x.days.length)
      .sort((a, b) => ((a.pg.start || a.days[0].date) < (b.pg.start || b.days[0].date) ? 1 : -1));
    if (progRuns.length) {
      const { pg, days } = progRuns[0];
      const avg = mean(days.map((d) => d.total));
      const peak = days.reduce((a, b) => (b.total > a.total ? b : a));
      const last = days[days.length - 1];
      const len = pg.start && pg.end ? ` of ${dayCount(pg.start, pg.end) + 1}` : '';
      const detail = `averaging ${avg.toFixed(1)}/day across ${days.length}${len} days · latest ${fmt(last.total)} (${fD(last.date)}) · peak ${fmt(peak.total)} (${weekday(peak.date).slice(0, 3)}, ${fD(peak.date)}).`;
      items.push(el('li', { class: 'prog-item' }, el('strong', { text: `${pg.name}: ` }), detail));
      plainLines.push(`${pg.name}: ${detail}`);
    }

    if (!items.length) { box.hidden = true; return; }
    $('#brief-title').textContent = state.start || state.end ? 'Selected dates: all 3 services at a glance' : 'All 3 services at a glance';
    list.replaceChildren(...items);
    box.hidden = false;
    $('#brief-copy').onclick = async () => {
      const txt = `${$('#brief-title').textContent}\n` + plainLines.map((l) => `• ${l}`).join('\n');
      try { await navigator.clipboard.writeText(txt); } catch (e) {}
      const btn = $('#brief-copy'); btn.textContent = 'Copied';
      setTimeout(() => { btn.textContent = 'Copy summary'; }, 1500);
    };
  };

  const preset = (k) => {
    const b = bounds();
    if (!b) return null;
    if (k === 'all') return { start: '', end: '' };
    return { start: k === '4w' ? addDays(b.max, -27) : addDays(addMonths(b.max, -3), 1), end: '' };
  };

  // ---------- special programs ----------
  const renderPrograms = () => {
    const runs = groups('program').map((g) => ({ g, days: byDate(g.key) }))
      .sort((a, b) => ((a.g.start || (a.days[0] && a.days[0].date) || '9999') < (b.g.start || (b.days[0] && b.days[0].date) || '9999') ? -1 : 1));
    const list = $('#prog-list');
    list.replaceChildren();
    let prevAvg = null, prevName = null;
    const cards = [];
    for (const { g, days } of runs) {
      const card = el('div', { class: 'card prog' }, el('h3', { text: g.name }));
      const span = g.start && g.end ? `${fDY(g.start)} to ${fDY(g.end)}` : 'Dates to be confirmed';
      card.append(el('div', { class: 'dates', text: span }));
      if (!days.length) { card.append(el('p', { class: 'note', text: 'No counts recorded yet.' })); cards.push(card); continue; }
      const avg = mean(days.map((d) => d.total));
      const peak = days.reduce((a, b) => (b.total > a.total ? b : a));
      const last = days[days.length - 1];
      const length = g.start && g.end ? dayCount(g.start, g.end) + 1 : null;
      const change = prevAvg != null ? ((avg - prevAvg) / prevAvg) * 100 : null;
      card.append(el('div', { class: 'tiles' },
        tile('Average per day', avg.toFixed(1), change != null ? changeNode(change, `on ${prevName}`) : 'Per day with a count'),
        tile('Peak day', fmt(peak.total), `${weekday(peak.date)}, ${fDY(peak.date)}`),
        tile('Days reported', length ? `${days.length} of ${length}` : String(days.length), `Latest: ${fmt(last.total)} on ${fD(last.date)}`)));
      const box = el('div', { class: 'chart' });
      card.append(box);
      const wk = new Map();
      const first = g.start || days[0].date;
      for (const d of days) { const k = Math.floor(dayCount(first, d.date) / 7) + 1; if (!wk.has(k)) wk.set(k, []); wk.get(k).push(d.total); }
      const t = el('table');
      table(t, ['Week', 'Days reported', 'Average per day'], [...wk].sort((a, b) => a[0] - b[0]).map(([k, v]) => [`Week ${k}`, String(v.length), mean(v).toFixed(1)]));
      card.append(el('div', { class: 'scroll' }, t));
      cards.push(card);
      requestAnimationFrame(() => lineChart(box, days.map((d) => ({ date: d.date, v: d.total, lines: [weekday(d.date)] })), { color: PROGRAM_COLOR, avg, label: `${g.name}: attendance each day` }));
      prevAvg = avg; prevName = g.name;
    }
    list.append(...cards.reverse()); // newest program first
  };

  // ---------- entry (admins) ----------
  const entryRows = () => byDate($('#entry-group').value);
  const syncEntry = (pickDate) => {
    const g = group($('#entry-group').value), rows = entryRows(), dateEl = $('#entry-date');
    if (pickDate || !dateEl.value) {
      const last = rows.length ? rows[rows.length - 1].date : null, t = today();
      let next = t;
      if (last) { const n = addDays(last, g.kind === 'program' ? 1 : 7); next = n <= t ? n : last; }
      dateEl.value = next;
    }
    const date = dateEl.value, on = rows.find((r) => r.date === date);
    $('#entry-rows').replaceChildren(...g.channels.map((c) => {
      const prev = [...rows].reverse().find((r) => r.date < date && r.ch[c] != null);
      const input = el('input', { type: 'number', min: '0', step: '1', inputmode: 'numeric', 'data-ch': c, 'aria-label': chName(c) });
      if (on && on.ch[c] != null) input.value = String(on.ch[c]);
      input.addEventListener('input', entryTotal);
      return el('label', { class: 'erow' }, el('span', { text: chName(c) }), input, el('span', { class: 'hint', text: prev ? `Last: ${fmt(prev.ch[c])} on ${fD(prev.date)}` : '' }));
    }));
    $('#entry-ok').hidden = true; $('#entry-bad').hidden = true;
    entryTotal();
  };
  const entryTotal = () => {
    const vals = $$('#entry-rows input').map((i) => i.value.trim()).filter((v) => v !== '');
    $('#entry-total').textContent = vals.length ? fmt(vals.reduce((a, v) => a + Number(v), 0)) : '—';
    $('#entry-ok').hidden = true;
  };
  const fail = (text) => { const n = $('#entry-bad'); n.textContent = text; n.hidden = false; $('#entry-ok').hidden = true; };
  const saveEntry = async () => {
    const date = $('#entry-date').value, values = {};
    for (const i of $$('#entry-rows input')) {
      const raw = i.value.trim();
      if (raw !== '' && !/^[0-9]+$/.test(raw)) return fail('Use whole numbers of 0 or more.');
      values[i.dataset.ch] = raw === '' ? null : Number(raw);
    }
    if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(date) || date > today()) return fail('Choose a date that is not in the future.');
    const btn = $('#entry-save');
    btn.disabled = true;
    try {
      const res = await fetch('/api/counts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ date, group: $('#entry-group').value, values }) });
      if (!res.ok) { const body = await res.json().catch(() => ({})); return fail(body.detail || 'That was not saved. Try again.'); }
      await loadCounts();
      syncEntry(false);
      $('#entry-ok').hidden = false;
    } catch (e) { fail('That was not saved. Check your connection and try again.'); } finally { btn.disabled = false; }
  };

  // ---------- page ----------
  const render = () => {
    $$('.tab').forEach((t) => t.classList.toggle('on', t.dataset.tab === state.tab));
    for (const v of ['services', 'programs', 'entry']) $('#view-' + v).hidden = v !== state.tab;
    if (state.tab === 'services') renderServices();
    if (state.tab === 'programs') renderPrograms();
  };
  const loadCounts = async () => {
    const res = await fetch('/api/counts');
    if (!res.ok) throw new Error('counts ' + res.status);
    state.rows = (await res.json()).rows;
  };
  const start = async () => {
    try {
      const [me, cfg] = await Promise.all([fetch('/api/me').then((r) => r.json()), fetch('/api/config').then((r) => r.json())]);
      state.me = me; state.cfg = cfg;
      await loadCounts();
    } catch (e) { $('#load-error').hidden = false; return; }
    $('#whoami').textContent = `Signed in as ${state.me.email}`;
    if (state.me.admin) {
      $('#tab-entry').hidden = false;
      $('#entry-group').replaceChildren(...state.cfg.groups.map((g) => el('option', { value: g.key, text: g.name })));
      $('#entry-group').addEventListener('change', () => syncEntry(true));
      $('#entry-date').addEventListener('change', () => { if ($('#entry-date').value) syncEntry(false); });
      $('#entry-save').addEventListener('click', saveEntry);
      syncEntry(true);
    }
    $$('.tab').forEach((t) => t.addEventListener('click', () => { state.tab = t.dataset.tab; render(); }));
    $$('[data-preset]').forEach((b) => b.addEventListener('click', () => { const r = preset(b.dataset.preset); if (r) { state.start = r.start; state.end = r.end; render(); } }));
    const range = (which, other) => (ev) => {
      const n = ev.target;
      if (!n.value || !n.validity.valid) return;
      state[which] = n.value;
      if (state.start && state.end && state.start > state.end) state[other] = n.value;
      render();
    };
    $('#range-start').addEventListener('change', range('start', 'end'));
    $('#range-end').addEventListener('change', range('end', 'start'));
    let timer; window.addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(render, 150); });
    render();
  };
  start();
})();
