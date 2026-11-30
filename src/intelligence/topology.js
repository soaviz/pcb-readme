// Component-net topology as a bipartite graph. An edge means "this footprint has at least one pad whose net
// token names this net". It does not claim that copper has been routed between any two parts.
// Components that share a net are never joined to each other directly, so a large net does not become a clique.
export function buildTopology(model) {
  const nodes = [], edges = [];
  for (const c of model.components) {
    nodes.push({ id: c.id, kind: 'component', label: c.ref || `#${c.index}`, value: c.value || '', pads: c.pads, degree: c.nets.length });
  }
  const pairs = new Map();
  for (const n of model.nets) {
    nodes.push({ id: n.id, kind: 'net', label: n.name, value: '', pads: n.pads.length, degree: n.components.size });
    for (const p of n.pads) {
      const key = p.component + '\u0000' + n.id;
      let e = pairs.get(key);
      if (!e) { e = { source: p.component, target: n.id, pads: [] }; pairs.set(key, e); edges.push(e); }
      e.pads.push({ padIndex: p.padIndex, number: p.number });
    }
  }
  const index = new Map(nodes.map((n, i) => [n.id, i]));
  const adj = nodes.map(() => []);
  edges.forEach((e, k) => { const a = index.get(e.source), b = index.get(e.target); adj[a].push({ node: b, edge: k }); adj[b].push({ node: a, edge: k }); });
  return {
    nodes, edges, index, adj,
    counts: { components: model.components.length, nets: model.nets.length, edges: edges.length, padMemberships: edges.reduce((n, e) => n + e.pads.length, 0) },
  };
}

// Ids within `hops` membership steps of `id` (1 = direct neighbours).
export function neighbourhood(topology, id, hops = 1) {
  const start = topology.index.get(id);
  const seen = new Set();
  if (start === undefined) return seen;
  let frontier = [start];
  seen.add(start);
  for (let h = 0; h < hops; h++) {
    const next = [];
    for (const i of frontier) for (const l of topology.adj[i]) if (!seen.has(l.node)) { seen.add(l.node); next.push(l.node); }
    frontier = next;
  }
  return new Set([...seen].map((i) => topology.nodes[i].id));
}

/* Deterministic force layout. The positions are an abstract arrangement and say nothing about where a part
   sits on the board. Same graph in, same coordinates out: the starting points come from a seeded generator. */
export function seededRandom(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 4294967296);
}
export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function forceLayout(nodes, edges, { iterations = 260, seed = 1 } = {}) {
  const n = nodes.length;
  const x = new Float32Array(n), y = new Float32Array(n);
  if (!n) return { x, y };
  const rnd = seededRandom(seed);
  const R = Math.sqrt(n) * 14;
  for (let i = 0; i < n; i++) { const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * R; x[i] = Math.cos(a) * r; y[i] = Math.sin(a) * r; }
  const index = new Map(nodes.map((nd, i) => [nd.id, i]));
  const es = edges.map((e) => [index.get(e.source), index.get(e.target)]).filter((e) => e[0] !== undefined && e[1] !== undefined);
  const deg = new Float32Array(n);
  for (const [a, b] of es) { deg[a]++; deg[b]++; }
  const dx = new Float32Array(n), dy = new Float32Array(n);
  const k = 26;
  for (let it = 0; it < iterations; it++) {
    const temp = R * 0.12 * (1 - it / iterations) + 0.4;
    dx.fill(0); dy.fill(0);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        let ex = x[i] - x[j], ey = y[i] - y[j];
        let d2 = ex * ex + ey * ey;
        if (d2 < 0.01) { ex = 0.1 * ((i % 3) - 1) + 0.05; ey = 0.1 * ((j % 3) - 1) + 0.05; d2 = ex * ex + ey * ey; }
        if (d2 > 90000) continue;
        const f = (k * k) / d2;
        dx[i] += ex * f; dy[i] += ey * f; dx[j] -= ex * f; dy[j] -= ey * f;
      }
    }
    for (const [a, b] of es) {
      const ex = x[a] - x[b], ey = y[a] - y[b];
      const d = Math.sqrt(ex * ex + ey * ey) || 0.01;
      const f = (d / k) / Math.sqrt(Math.max(deg[a], deg[b]));   // hubs pull each member less, so they do not collapse the graph
      dx[a] -= (ex / d) * d * f * 0.5; dy[a] -= (ey / d) * d * f * 0.5; dx[b] += (ex / d) * d * f * 0.5; dy[b] += (ey / d) * d * f * 0.5;
    }
    for (let i = 0; i < n; i++) {
      dx[i] -= x[i] * 0.012; dy[i] -= y[i] * 0.012;                // weak pull to the centre keeps islands in view
      const d = Math.sqrt(dx[i] * dx[i] + dy[i] * dy[i]) || 0.01;
      const s = Math.min(d, temp) / d;
      x[i] += dx[i] * s; y[i] += dy[i] * s;
    }
  }
  return { x, y };
}
