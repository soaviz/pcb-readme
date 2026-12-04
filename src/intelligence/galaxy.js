// Hardware Galaxy: how several boards relate, from what their files share. Pure functions over board models.
// A relation here is a shared text: the same value in the same package, the same footprint name, the same
// net name. It is a starting point for a person, not a statement that two designs are related.

const pkgOf = (name) => (name.includes(':') ? name.split(':').slice(1).join(':') : name);
// Net names that tools generate carry no meaning across boards.
const autoNet = (n) => /^(Net-\(|N\$\d+$|unconnected-|\d+$)/.test(n) || n === '';

export function boardSignature(board, id) {
  const parts = new Map(), footprints = new Set(), nets = new Set();
  for (const r of board.bom) if (r.value) parts.set(`${r.value}\u0000${r.package || ''}`, { value: r.value, package: r.package || '', qty: r.qty });
  for (const fp of board.footprints) if (fp.pads.length && fp.name) footprints.add(pkgOf(fp.name));
  for (const n of board.nets) { const name = String(n).replace(/^\//, ''); if (!autoNet(name)) nets.add(name); }
  return { id: id || board.title, title: board.title, format: board.format || 'kicad', components: board.stats.components, layers: board.stats.layers, parts, footprints, nets };
}

const jaccard = (a, b, shared) => { const union = a + b - shared; return union ? shared / union : 0; };

export function relate(a, b) {
  const sharedParts = [];
  for (const [k, p] of a.parts) if (b.parts.has(k)) sharedParts.push({ value: p.value, package: p.package, qty_a: p.qty, qty_b: b.parts.get(k).qty });
  sharedParts.sort((x, y) => (y.qty_a + y.qty_b) - (x.qty_a + x.qty_b) || x.value.localeCompare(y.value));
  const sharedFootprints = [...a.footprints].filter((f) => b.footprints.has(f)).sort();
  const sharedNets = [...a.nets].filter((n) => b.nets.has(n)).sort();
  return {
    a: a.id, b: b.id, sharedParts, sharedFootprints, sharedNets,
    partSimilarity: jaccard(a.parts.size, b.parts.size, sharedParts.length),
    footprintSimilarity: jaccard(a.footprints.size, b.footprints.size, sharedFootprints.length),
  };
}

// Every pair. An edge is drawn when two boards share at least one part line (same value and package).
export function buildGalaxy(signatures) {
  const ids = new Set();
  for (const s of signatures) { if (ids.has(s.id)) throw new Error(`Two boards share the id "${s.id}"`); ids.add(s.id); }
  const pairs = [];
  for (let i = 0; i < signatures.length; i++) for (let j = i + 1; j < signatures.length; j++) pairs.push(relate(signatures[i], signatures[j]));
  const edges = pairs.filter((p) => p.sharedParts.length > 0).map((p) => ({ a: p.a, b: p.b, weight: p.sharedParts.length }));
  const nodes = signatures.map((s) => ({ id: s.id, title: s.title, components: s.components, layers: s.layers, format: s.format, partLines: s.parts.size }));
  return { nodes, edges, pairs, basis: 'An edge joins two boards that share at least one bill-of-materials line: the same value text in the same package. Shared text is not proof of a shared design.' };
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// A drawing of the galaxy: boards on a circle, related boards next to each other, relations as chords.
// The order is computed, not random: the same boards give the same picture.
export function galaxyOrder(g) {
  const w = new Map();
  const key = (a, b) => (a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`);
  for (const e of g.edges) w.set(key(e.a, e.b), e.weight);
  const total = (id) => g.edges.reduce((n, e) => n + (e.a === id || e.b === id ? e.weight : 0), 0);
  const left = g.nodes.map((n) => n.id).sort((x, y) => total(y) - total(x) || x.localeCompare(y));
  const order = [left.shift()];
  while (left.length) {
    const last = order[order.length - 1];
    left.sort((x, y) => (w.get(key(last, y)) || 0) - (w.get(key(last, x)) || 0) || total(y) - total(x) || x.localeCompare(y));
    order.push(left.shift());
  }
  return order.filter((id) => id !== undefined);
}

export function galaxySvg(g, { width = 1000, height = 700 } = {}) {
  const order = galaxyOrder(g), n = order.length;
  const cx = width / 2, cy = height / 2 - 10, R = Math.min(width, height) * 0.3;
  const at = new Map(order.map((id, i) => { const a = -Math.PI / 2 + (i / Math.max(1, n)) * Math.PI * 2; return [id, { x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R, a }]; }));
  const maxW = Math.max(1, ...g.edges.map((e) => e.weight));
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" font-family="system-ui, sans-serif">`, `<rect width="${width}" height="${height}" fill="#050a08"/>`];
  const rank = new Map(order.map((id, i) => [id, i]));
  const ends = (e) => (rank.get(e.a) < rank.get(e.b) ? [e.a, e.b] : [e.b, e.a]);
  for (const e of [...g.edges].sort((x, y) => rank.get(ends(x)[0]) - rank.get(ends(y)[0]) || rank.get(ends(x)[1]) - rank.get(ends(y)[1]))) {
    const p = at.get(ends(e)[0]), q = at.get(ends(e)[1]), mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
    // chords bend towards the centre so that neighbours do not hide them
    const bx = mx + (cx - mx) * 0.35, by = my + (cy - my) * 0.35;
    out.push(`<path d="M${p.x.toFixed(1)} ${p.y.toFixed(1)}Q${bx.toFixed(1)} ${by.toFixed(1)} ${q.x.toFixed(1)} ${q.y.toFixed(1)}" fill="none" stroke="#23936a" stroke-opacity="${(0.4 + 0.6 * e.weight / maxW).toFixed(2)}" stroke-width="${(1.2 + 5 * e.weight / maxW).toFixed(1)}"/>`);
    out.push(`<text x="${((mx + bx) / 2).toFixed(1)}" y="${((my + by) / 2).toFixed(1)}" fill="#e2bd62" font-size="13" font-weight="600" text-anchor="middle" paint-order="stroke" stroke="#050a08" stroke-width="4">${e.weight} shared</text>`);
  }
  for (const node of order.map((id) => g.nodes.find((x) => x.id === id))) {
    const p = at.get(node.id), r = 9 + Math.sqrt(node.components) * 1.1;
    const out2 = { x: p.x + Math.cos(p.a) * (r + 14), y: p.y + Math.sin(p.a) * (r + 14) };
    const anchor = Math.abs(Math.cos(p.a)) < 0.3 ? 'middle' : Math.cos(p.a) > 0 ? 'start' : 'end';
    const dy = Math.sin(p.a) > 0.3 ? 14 : Math.sin(p.a) < -0.3 ? -20 : 0;
    out.push(`<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${r.toFixed(1)}" fill="#0e4a36" stroke="#e2bd62" stroke-width="1.5"/>`);
    out.push(`<text x="${out2.x.toFixed(1)}" y="${(out2.y + dy).toFixed(1)}" fill="#eef3ee" font-size="15" font-weight="600" text-anchor="${anchor}">${esc(node.title)}</text>`);
    out.push(`<text x="${out2.x.toFixed(1)}" y="${(out2.y + dy + 17).toFixed(1)}" fill="#93a59b" font-size="12" text-anchor="${anchor}">${node.components} parts, ${node.layers} layers${node.format === 'eagle' ? ', Eagle' : ''}</text>`);
  }
  out.push(`<text x="20" y="${height - 16}" fill="#93a59b" font-size="12">${esc(g.basis)}</text>`, '</svg>');
  return out.join('\n');
}

export function galaxyMarkdown(g) {
  const L = ['# Hardware galaxy', '', g.basis, '', '| Board | Parts | Layers | BOM lines |', '| --- | ---: | ---: | ---: |'];
  for (const n of g.nodes) L.push(`| ${n.title} | ${n.components} | ${n.layers} | ${n.partLines} |`);
  L.push('', '## Pairs', '', '| Boards | Shared BOM lines | Shared footprints | Shared net names | Most used shared parts |', '| --- | ---: | ---: | ---: | --- |');
  const title = new Map(g.nodes.map((n) => [n.id, n.title]));
  for (const p of [...g.pairs].sort((x, y) => y.sharedParts.length - x.sharedParts.length)) {
    L.push(`| ${title.get(p.a)} and ${title.get(p.b)} | ${p.sharedParts.length} | ${p.sharedFootprints.length} | ${p.sharedNets.length} | ${p.sharedParts.slice(0, 4).map((s) => `${s.value} (${s.package})`).join(', ') || 'none'} |`);
  }
  L.push('', 'Net names that tools generate, such as `Net-(...)` and `N$1`, are left out. A shared name such as `GND` says little by itself.', '');
  return L.join('\n');
}
