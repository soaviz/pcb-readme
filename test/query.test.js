import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { loadBoard, makePassport, createQuery, QUERY_TOOLS } from '../src/index.js';
import { handleMcp, MCP_VERSIONS } from '../src/mcp.js';

const file = new URL('../examples/pico-ice/pico-ice.kicad_pcb', import.meta.url);
const board = loadBoard(readFileSync(file, 'utf8'), { filename: 'pico-ice.kicad_pcb' });
const passport = makePassport(board, { source: { kind: 'bundled', file: 'pico-ice.kicad_pcb' }, now: '2026-12-01T00:00:00.000Z' });
const q = createQuery(passport);

test('query: a component answer agrees with the board model', () => {
  const r = q.call('get_component', { ref: 'U6' });
  const fp = board.footprints.find((f) => f.ref === 'U6');
  assert.equal(r.found, true);
  assert.equal(r.components[0].value, fp.val);
  // every pad with a net is accounted for, on the net the board file names
  const padsWithNet = fp.pads.filter((p) => p.net && p.net !== '0');
  assert.equal(r.nets.reduce((n, x) => n + x.pads.length, 0), padsWithNet.length);
  for (const n of r.nets) for (const num of n.pads) assert.ok(padsWithNet.some((p) => String(p.num) === num && p.net === n.net), `${num} on ${n.net}`);
  assert.match(r.limits[0], /not in a board file/);
});

test('query: a net answer lists exactly the pads the passport holds', () => {
  const net = passport.nets.items.find((n) => n.pad_count >= 3 && n.pad_count <= 8);
  const r = q.call('get_net', { name: net.name });
  assert.equal(r.pad_count, net.pad_count);
  assert.equal(r.components.reduce((n, c) => n + c.pads.length, 0), net.pad_count);
  assert.deepEqual(q.call('get_net', { name: 'gnd' }), { found: false, name: 'gnd', hint: 'No net has exactly this name. Names containing it: GND' });
});

test('query: connected components come from shared nets, and large nets are named but not expanded', () => {
  const r = q.call('connected_components', { ref: 'U6', max_net_pads: 8 });
  assert.ok(r.shared_nets.length > 5);
  for (const s of r.shared_nets) {
    const net = passport.nets.items.find((n) => n.name === s.net);
    assert.ok(net.pad_count <= 8);
    assert.ok(!s.components.includes('U6'));
    for (const ref of s.components) assert.ok(net.pads.some((p) => p.startsWith(ref + '.')));
  }
  assert.ok(r.nets_not_expanded.some((n) => n.net === 'GND'));
  assert.ok(r.nets_not_expanded.every((n) => n.pad_count > 8));
  assert.match(r.limits[0], /says nothing about signal direction/);
});

test('query: filters, bill of materials, limits and errors', () => {
  const caps = q.call('find_components', { ref_prefix: 'C', side: 'front' });
  assert.equal(caps.count, board.footprints.filter((f) => f.pads.length && (f.ref || '').startsWith('C') && f.side !== 'B').length);
  assert.equal(q.call('bom').lines, passport.bom.length);
  assert.equal(q.call('list_nets', { min_pads: 10 }).nets.every((n) => n.pad_count >= 10), true);
  assert.deepEqual(q.call('limits').agent_rules, passport.agent_rules);
  assert.equal(q.call('get_component', { ref: 'u6' }).found, false);
  assert.match(q.call('get_component', { ref: 'u6' }).hint, /Did you mean U6/);
  assert.throws(() => q.call('get_component', {}), /"ref" is required/);
  assert.throws(() => q.call('find_components', {}), /at least one/);
  assert.throws(() => q.call('constructor'), /Unknown question/);
  assert.throws(() => createQuery({}), /not a hardware passport/);
  // duplicate references are reported, not silently merged
  const dup = createQuery(makePassport(loadBoard(readFileSync(new URL('./fixtures/named-nets.kicad_pcb', import.meta.url), 'utf8'), { filename: 'n.kicad_pcb' }), {}));
  assert.match(dup.call('get_component', { ref: 'C1' }).warning, /2 components share the reference C1/);
});

test('mcp: handshake, tool list, tool call and errors', () => {
  const init = handleMcp({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '0' } } }, q, { title: 'pico-ice' });
  assert.equal(init.result.protocolVersion, '2025-06-18');
  assert.deepEqual(init.result.capabilities, { tools: {} });
  assert.equal(init.result.serverInfo.name, 'pcb-readme');
  assert.equal(handleMcp({ jsonrpc: '2.0', id: 2, method: 'initialize', params: { protocolVersion: '1999-01-01' } }, q).result.protocolVersion, MCP_VERSIONS[0]);
  assert.equal(handleMcp({ jsonrpc: '2.0', method: 'notifications/initialized' }, q), null);
  assert.deepEqual(handleMcp({ jsonrpc: '2.0', id: 3, method: 'ping' }, q).result, {});
  const list = handleMcp({ jsonrpc: '2.0', id: 4, method: 'tools/list' }, q).result.tools;
  assert.deepEqual(list.map((t) => t.name), QUERY_TOOLS.map((t) => t.name));
  for (const t of list) assert.equal(t.inputSchema.type, 'object');
  const call = handleMcp({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'get_component', arguments: { ref: 'U6' } } }, q).result;
  assert.equal(call.isError, false);
  assert.equal(JSON.parse(call.content[0].text).components[0].ref, 'U6');
  const bad = handleMcp({ jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'get_component', arguments: {} } }, q).result;
  assert.equal(bad.isError, true);
  assert.equal(handleMcp({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'nope' } }, q).error.code, -32602);
  assert.equal(handleMcp({ jsonrpc: '2.0', id: 8, method: 'server/discover' }, q).error.code, -32601);
  assert.equal(handleMcp({ nonsense: true }, q).error.code, -32600);
});

test('mcp: the command line server answers over stdin and stdout, one JSON message per line', async () => {
  const child = spawn(process.execPath, [new URL('../bin/pcb-readme.js', import.meta.url).pathname, 'mcp', file.pathname], { stdio: ['pipe', 'pipe', 'pipe'] });
  let out = '', err = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { err += d; });
  const send = (o) => child.stdin.write(JSON.stringify(o) + '\n');
  send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '0' } } });
  send({ jsonrpc: '2.0', method: 'notifications/initialized' });
  send({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  child.stdin.write('this is not json\n');
  send({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'board_summary', arguments: {} } });
  child.stdin.end();
  const code = await new Promise((done) => child.on('close', done));
  assert.equal(code, 0, err);
  assert.equal(err, '');
  const lines = out.trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(lines.map((l) => l.id), [1, 2, null, 3]);
  assert.equal(lines[0].result.protocolVersion, '2024-11-05');
  assert.equal(lines[1].result.tools.length, QUERY_TOOLS.length);
  assert.equal(lines[2].error.code, -32700);
  assert.equal(JSON.parse(lines[3].result.content[0].text).components, 97);
});
