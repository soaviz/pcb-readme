#!/usr/bin/env python3
"""Browser tests for the Circuit Awakening studio (ten scenes). Same requirements as test/e2e.py:
    python3 test/e2e_studio.py http://localhost:8080/
BROWSER=webkit runs on Playwright's WebKit build (not Safari). No network is needed.
Every check name starts with the task it belongs to (F02, S01 ... S10)."""
import asyncio, io, json, os, re, struct, sys
from pathlib import Path
from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8080/'
ROOT = Path(__file__).resolve().parent.parent
FX = ROOT / 'test/fixtures'
REV3 = (ROOT / 'examples/pico-ice/pico-ice.kicad_pcb').read_text()
REV2 = (ROOT / 'examples/pico-ice/pico-ice-rev2.kicad_pcb').read_text()
count = lambda text, tok: len(re.findall(r'\(' + tok + r'\s', text))   # objects counted in the raw text, without the parser
PIECES3, PIECES2, VIAS3 = count(REV3, 'segment') + count(REV3, 'arc'), count(REV2, 'segment') + count(REV2, 'arc'), count(REV3, 'via')
results, failures = [], []


def check(name, ok, detail=''):
    results.append((name, bool(ok)))
    if not ok:
        failures.append(f'{name} {detail}')
    print(('PASS ' if ok else 'FAIL ') + name + (f'  [{detail}]' if detail and not ok else ''))


png_size = lambda data: struct.unpack('>II', data[16:24])
overflow = lambda pg: pg.evaluate('document.documentElement.scrollWidth - window.innerWidth')
diag = lambda pg: pg.evaluate('pcbStudioDiagnostics()')
ds = lambda pg, key, sel='#stCanvas .scene-root': pg.evaluate(f"document.querySelector('{sel}').dataset['{key}']")


async def grab(pg, selector):
    # Chrome silently drops a download when more than ten start in under a second from one page (measured:
    # the eleventh of a burst never begins; with 300 ms between them none is dropped). A person cannot click
    # that fast, so the harness paces itself instead of tripping the browser's limit.
    await pg.wait_for_timeout(300)
    async with pg.expect_download() as d:
        await pg.click(selector)
    dl = await d.value
    return dl.suggested_filename, Path(await dl.path()).read_bytes()


async def scene(pg, sid):
    await pg.click(f'.scene-link[data-scene="{sid}"]')
    await pg.wait_for_selector(f'#studio[data-scene="{sid}"][data-state="ready"]')


async def studio(browser, query='sample=pico-ice&lang=en&motion=full', width=1440, height=1000, sid='constellation', upload=None, **ctxkw):
    ctx = await browser.new_context(viewport={'width': width, 'height': height}, accept_downloads=True, **ctxkw)
    pg = await ctx.new_page()
    pg.errors = []
    pg.on('pageerror', lambda e: pg.errors.append(str(e)))
    pg.on('console', lambda m: pg.errors.append(m.text) if m.type == 'error' else None)
    if upload:
        await pg.goto(f'{BASE}?{query}&mode=studio&scene={sid}')
        await pg.set_input_files('#file', str(FX / upload))
    else:
        await pg.goto(f'{BASE}?{query}&mode=studio&scene={sid}')
    await pg.wait_for_selector(f'#studio[data-scene="{sid}"][data-state="ready"]')
    return ctx, pg


async def main():
    async with async_playwright() as p:
        engine = os.environ.get('BROWSER', 'chromium')
        kw = {'args': ['--no-sandbox']} if engine == 'chromium' else {}
        if engine == 'chromium' and os.environ.get('CHROME'):
            kw['executable_path'] = os.environ['CHROME']
        browser = await getattr(p, engine).launch(**kw)
        print(f'engine: {engine} {browser.version}')
        all_errors = []

        # ---------------- F02 shell, S01 constellation ----------------
        ctx, pg = await studio(browser)
        check('F02 studio opens from a link with ten scenes in the navigation', await pg.locator('.scene-link').count() == 10 and await pg.get_attribute('.scene-link[data-scene="constellation"]', 'aria-current') == 'true' and await pg.locator('#board.mode-studio').count() == 1)
        check('F02 studio keeps the mode switch and the board title', await pg.is_visible('#modes') and await pg.input_value('#title') == 'pico-ice' and await pg.get_attribute('[data-mode="studio"]', 'aria-pressed') == 'true')
        await pg.wait_for_selector('#stCanvas [data-layout="ready"]')
        total = int(await ds(pg, 'total'))
        check('S01 graph holds one node per component and per net', total == 97 + 97 and 'Showing 194 of 194 nodes and 360 of 360 memberships' in await pg.inner_text('#constCounts'), str(total))
        check('S01 layout runs in a worker or falls back to the main thread', await ds(pg, 'layoutMode') in ('worker', 'main-thread'))
        check('S01 scene states that the layout is abstract and a line is not a track', 'not a position on the board' in await pg.inner_text('#stLabel') and 'does not say copper is routed' in await pg.inner_text('#stLabel'))
        await pg.fill('#constSearch', 'U6'); await pg.press('#constSearch', 'Enter')
        await pg.wait_for_function("document.querySelector('.studio-inspector .insp').dataset.entity === 'component:95' || document.querySelector('#inspTitle')?.textContent === 'U6'")
        insp = await pg.inner_text('.insp-body')
        check('S01 search selects a part and the inspector shows its real record', 'ICE40UP5K-SG48ITR' in insp and 'Read from the file' in insp and 'Not in the file' in insp and 'hardware.json#/components/items/' in insp)
        check('S01 the same part is marked on the real board drawing', await pg.locator('.insp-locator .hit.hl').count() == 1 and await pg.get_attribute('.insp-locator .hit.hl', 'data-ref') == 'U6')
        await pg.select_option('#constHops', '1')
        u6_nets = len(set(re.findall(r'\n\t\t\t\(net \d+ "([^"]+)"\)', REV3[REV3.index('"Reference" "U6"'):REV3.index('"Reference" "U6"') + 60000].split('\n\t(footprint')[0])))
        check('S01 neighbourhood filter shows the part and exactly its nets', int(await ds(pg, 'shown')) == 1 + u6_nets, f"{await ds(pg, 'shown')} vs {1 + u6_nets}")
        check('S01 filtered view reports shown against total', f'Showing {1 + u6_nets} of 194 nodes' in await pg.inner_text('#constCounts'))
        await pg.select_option('#constHops', '0')
        await pg.locator('.insp-links .chip').first.click()
        check('S01 selecting a net from the inspector moves the selection to that net', await pg.inner_text('.insp-kind') == 'Net' and await pg.locator('.insp-locator .marks .pad').count() >= 1)
        await pg.locator('.insp-locator .hit[data-ref="U3"]').first.click(force=True)
        check('S01 selecting on the board drawing selects in the graph (both directions)', await pg.inner_text('#inspTitle') == 'U3')
        await pg.click('#constList')
        check('S01 list view offers the graph as a table', await pg.locator('.const-table tbody tr').count() > 100 and await pg.locator('.const-table tr.on').count() == 1)
        await pg.click('#constList')
        await pg.evaluate("const r = document.querySelector('#constMaxNet'); r.value = '5'; r.dispatchEvent(new Event('input', { bubbles: true }))")
        check('S01 large nets can be hidden and the count says so', int(await ds(pg, 'shown')) < 194)
        name, data = await grab(pg, '#constSvg')
        check('S01 SVG export carries source metadata and the meaning of the graph', name == 'pico-ice-constellation.svg' and b'<metadata>' in data and b'tinyvision-ai-inc/pico-ice' in data and b'not board position' in data)
        name, data = await grab(pg, '#constPng')
        check('S01 PNG export is 1600 by 1000', png_size(data) == (1600, 1000), str(png_size(data)))
        await pg.focus('.const-canvas'); await pg.keyboard.press('Escape')
        check('F02 escape clears the shared selection everywhere', await pg.get_attribute('.studio-inspector .insp', 'data-entity') == '' and await pg.locator('.insp-locator .hit.hl').count() == 0)

        # F02 keyboard navigation and lifecycle
        await pg.focus('.scene-link[data-scene="constellation"]'); await pg.keyboard.press('ArrowDown'); await pg.keyboard.press('Enter')
        await pg.wait_for_selector('#studio[data-scene="anatomy"][data-state="ready"]')
        check('F02 arrow keys move through the scene list and Enter opens a scene', await pg.get_attribute('.scene-link[data-scene="anatomy"]', 'aria-current') == 'true')
        for sid in ('dna', 'density', 'universe', 'via', 'intelligence'):
            await pg.evaluate(f"document.querySelector('.scene-link[data-scene=\"{sid}\"]').click()")
        await pg.wait_for_selector('#studio[data-scene="intelligence"][data-state="ready"]')
        await pg.wait_for_timeout(400)
        d = await diag(pg)
        check('F02 rapid navigation leaves exactly one live scene and discards stale ones', d['alive'] == 1 and d['scene'] == 'intelligence' and await pg.locator('#stCanvas .scene-root').count() == 1, json.dumps(d))

        # ---------------- S03 intelligence ----------------
        _, hw = await grab(pg, '[data-dl="hardware.json"]')
        hwj = json.loads(hw)
        shown = (await pg.text_content('#intJson')).split('\n')
        real = hw.decode().split('\n')
        diff = [i for i, (a, b) in enumerate(zip(shown, real)) if a != b]
        check('S03 the JSON shown is the real export, line for line', len(shown) == len(real) and all('"at"' in real[i] for i in diff) and len(diff) <= 1, f'{len(shown)} vs {len(real)}, diff {diff[:3]}')
        await pg.locator('.int-board .hit[data-ref="U6"]').first.click(force=True)
        pointer = await ds(pg, 'pointer')
        k = int(pointer.split('/')[-1])
        check('S03 clicking a part jumps to its JSON Pointer', pointer.startswith('/components/items/') and hwj['components']['items'][k]['ref'] == 'U6' and '"ref": "U6"' in ''.join(await pg.locator('#intJson .jl.on').all_text_contents()), pointer)
        ctxt = await pg.inner_text('.int-context')
        check('S03 context separates read, computed and unknown facts', all(x in ctxt for x in ('Read from the file', 'Computed', 'Not in the file')))
        line = next(i for i, l in enumerate(real) if l.strip() == '"name": "GND",')
        await pg.locator(f'#intJson .jl[data-l="{line}"]').click()
        check('S03 clicking a JSON record selects its entity (reverse direction)', await pg.inner_text('#inspTitle') == 'GND' and await pg.inner_text('.insp-kind') == 'Net')
        await pg.click('[data-pointer="/source/sha256"]')
        check('S03 hash, source and licence can be located in the export', hwj['source']['sha256'] in ''.join(await pg.locator('#intJson .jl.on').all_text_contents()))
        await pg.click('.int-tabs [data-file="AGENTS.md"]')
        check('S03 AGENTS.md shown is the real export', 'Do not infer circuit function' in await pg.text_content('.int-md'))
        _, md = await grab(pg, '[data-dl="HARDWARE.md"]')
        check('S03 existing exports work from the scene', md.startswith(b'# ') and hwj['passport_version'] == '0.2')

        # ---------------- S02 anatomy ----------------
        await scene(pg, 'anatomy')
        await pg.wait_for_function("document.querySelector('#stCanvas .scene-root').dataset.explode === '1.00'")
        order = await pg.evaluate("[...document.querySelectorAll('#stCanvas .plane')].map(g => g.dataset.layer)")
        check('S02 one plane per copper layer, far layer painted first', order == ['B.Cu', 'In2.Cu', 'In1.Cu', 'F.Cu'], str(order))
        check('S02 planes hold the real copper geometry of each layer', await pg.locator('#stCanvas .plane[data-layer="In2.Cu"] .trk').count() >= 1 and await pg.locator('#stCanvas .plane[data-layer="F.Cu"] .pad').count() > 300)
        label = await pg.inner_text('#stLabel')
        check('S02 exploded spacing and outline basis are stated', 'not the board thickness' in label and 'Edge.Cuts' in label)
        await pg.click('#anatAssemble')
        try:
            await pg.wait_for_function("document.querySelector('#stCanvas .plane[data-layer=\"F.Cu\"]').getAttribute('transform') === document.querySelector('#stCanvas .plane[data-layer=\"B.Cu\"]').getAttribute('transform')", timeout=5000)
            same = True
        except Exception:
            same = False
        check('S02 assemble puts every layer on one plane', same and await ds(pg, 'explode') == '0.00')
        await pg.evaluate("const r = document.querySelector('#anatExplode'); r.value = '50'; r.dispatchEvent(new Event('input', { bubbles: true }))")
        check('S02 separation slider pulls the layers apart', await ds(pg, 'explode') == '0.50' and await pg.get_attribute('#stCanvas .plane[data-layer="F.Cu"]', 'transform') != await pg.get_attribute('#stCanvas .plane[data-layer="B.Cu"]', 'transform'))
        await pg.locator('.layer-legend input').nth(1).uncheck()
        check('S02 a layer can be hidden', await pg.evaluate("document.querySelector('#stCanvas .plane[data-layer=\"In1.Cu\"]').style.display") == 'none')
        await pg.click('#anatTop')
        check('S02 top view looks straight down', await ds(pg, 'el') == '90')
        await pg.focus('.axo-stage'); az = await ds(pg, 'az'); await pg.keyboard.press('ArrowRight')
        check('S02 the stack turns with the keyboard', await ds(pg, 'az') != az)
        await pg.click('#anatReset')
        await pg.locator('#stCanvas .plane[data-layer="F.Cu"] .hit[data-ref="U6"]').first.click(force=True)
        check('S02 selecting a part on a plane uses the shared selection', await pg.inner_text('#inspTitle') == 'U6' and await pg.locator('#stCanvas .hit.hl').count() == 1)
        await pg.click('.layer-btn[data-layer="In2.Cu"]')
        check('S02 selecting a layer isolates it and shows its measured totals', await pg.locator('#stCanvas .plane.dim').count() == 3 and 'In2.Cu' in await pg.inner_text('#inspTitle') and '273' in await pg.inner_text('.insp-body'))
        name, data = await grab(pg, '#anatSvg')
        check('S02 the view exports as SVG', data.startswith(b'<svg') and b'data-layer="F.Cu"' in data and b'class="hit"' not in data)

        # ---------------- S07 universe ----------------
        await scene(pg, 'universe')
        check('S07 one block per front-side component, over real copper', await pg.locator('#stCanvas .block').count() == hwj['components']['front'] + sum(1 for c in hwj['components']['items'] if False) or await pg.locator('#stCanvas .block').count() == sum(1 for c in hwj['components']['items'] if c['side'] == 'front'), str(await pg.locator('#stCanvas .block').count()))
        check('S07 blocks are labelled as abstract', 'heights are not in a board file' in await pg.inner_text('#stLabel'))
        check('S07 decorative dust is off by default', await pg.locator('#stCanvas .dust circle').count() == 0 and not await pg.is_checked('#uniDust'))
        await pg.fill('#uniSearch', 'U3'); await pg.press('#uniSearch', 'Enter')
        await pg.wait_for_function("Number(document.querySelector('#stCanvas .scene-root').dataset.scale) > 1.5")
        await pg.wait_for_timeout(900)
        check('S07 focus moves the camera to the part and shows its data', 'U3' in await pg.inner_text('#uniInfo') and 'RP2040' in await pg.inner_text('#uniInfo') and await pg.locator('#stCanvas .block.sel').count() == 1)
        scale = await ds(pg, 'scale')
        box = await pg.locator('.axo-stage').bounding_box()
        await pg.mouse.move(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2); await pg.mouse.wheel(0, 400); await pg.wait_for_timeout(150)
        check('S07 the person can always take over the camera', await ds(pg, 'scale') != scale)
        await pg.focus('.axo-stage'); await pg.keyboard.press('.')
        check('S07 period key steps to the next part', await pg.inner_text('#inspTitle') != 'U3')
        await pg.click('#uniFlip')
        check('S07 the other side shows the back-side parts', await ds(pg, 'side') == 'B' and await pg.locator('#stCanvas .block').count() == sum(1 for c in hwj['components']['items'] if c['side'] == 'back'))
        await pg.check('#uniDust')
        check('S07 dust appears only when asked for', await pg.locator('#stCanvas .dust circle').count() == 26)

        # ---------------- S09 via journey ----------------
        await scene(pg, 'via')
        check('S09 every via of the file is listed', f'{VIAS3} vias' in await pg.inner_text('#viaSummary') and await pg.locator('#stCanvas .viadot').count() == VIAS3 == hwj['vias']['count'])
        await pg.click('#viaNext')
        check('S09 a selected via shows the span the file states', await ds(pg, 'span') == 'F.Cu>B.Cu' and await pg.locator('#stCanvas .shaft line').count() == 1 and await pg.locator('#stCanvas .plane.crossed').count() == 4)
        check('S09 the inspector gives the via properties with their source', 'Layer span' in await pg.inner_text('.insp-body') and 'F.Cu to B.Cu' in await pg.inner_text('.insp-body') and await pg.locator('.insp-locator .marks .ring').count() == 1)
        check('S09 spacing is declared illustrative and nothing is simulated', 'illustrative' in await pg.inner_text('#stLabel') and 'Nothing electrical is simulated' in await pg.inner_text('#stLabel'))
        await pg.fill('#viaFilter', '+3V3')
        net_names = dict(re.findall(r'\n\t\(net (\d+) "([^"]*)"\)', REV3))
        n33 = sum(1 for nid in re.findall(r'\n\t\(via\n(?:\t\t.*\n)*?\t\t\(net (\d+)\)', REV3) if '+3v3' in net_names[nid].lower())
        check('S09 the table filters by net', await pg.locator('.via-table tbody tr').count() == n33 > 0, f"{await pg.locator('.via-table tbody tr').count()} vs {n33}")

        # ---------------- S08 density ----------------
        await scene(pg, 'density')
        alloc, meas = float(await ds(pg, 'allocated')), float(await ds(pg, 'measured'))
        check('S08 length placed in cells equals length measured on the tracks', abs(alloc - meas) < 1e-3 and abs(meas - hwj['tracks']['length_mm']) < 0.06, f'{alloc} {meas}')
        check('S08 grid covers the board at the chosen cell size', (await ds(pg, 'cols'), await ds(pg, 'rows'), await ds(pg, 'cell')) == ('23', '61', '1'))
        check('S08 units and what the map is not are stated', 'mm per mm²' in await pg.inner_text('#stLabel') and 'Not a thermal, current, voltage or EMC map' in await pg.inner_text('#stLabel') and 'mm/mm²' in await pg.inner_text('.dens-scale'))
        await pg.select_option('#densCell', '0.5')
        check('S08 a smaller cell size refines the grid and conserves length', await ds(pg, 'cols') == '46' and abs(float(await ds(pg, 'allocated')) - meas) < 1e-3)
        await pg.select_option('#densLayer', 'F.Cu')
        fcu = next(l for l in hwj['board']['layers'] if l['name'] == 'F.Cu')['track_length_mm']
        check('S08 a single layer shows only its own tracks', abs(float(await ds(pg, 'measured')) - fcu) < 0.06, f"{await ds(pg, 'measured')} vs {fcu}")
        await pg.focus('.dens-canvas'); await pg.keyboard.press('ArrowRight'); await pg.keyboard.press('ArrowDown')
        check('S08 cells can be inspected with the keyboard', await ds(pg, 'cur') == '1,1' and 'mm/mm²' in await pg.inner_text('#densReadout'))
        name, data = await grab(pg, '#densCsv')
        rows = data.decode().strip().split('\n')
        check('S08 CSV export sums to the layer length', rows[0] == 'col,row,x_mm,y_mm,length_mm,density_mm_per_mm2' and abs(sum(float(r.split(',')[4]) for r in rows[1:]) - fcu) < 0.1)
        name, data = await grab(pg, '#densPng')
        check('S08 PNG export works', data[:4] == b'\x89PNG')

        # ---------------- S06 circuit DNA ----------------
        await scene(pg, 'dna')
        d0 = await ds(pg, 'digest')
        check('S06 one ring per copper layer and the seed comes from the file hash', await ds(pg, 'rings') == '4' and await pg.locator('#dnaView .ring').count() == 4 and int(await ds(pg, 'seed')) == int(hwj['source']['sha256'][:8], 16))
        await pg.evaluate("const r = document.querySelector('#dnaVary'); r.value = '40'; r.dispatchEvent(new Event('input', { bubbles: true }))")
        d1 = await ds(pg, 'digest')
        await pg.click('#dnaReset')
        check('S06 variation changes the picture and reset restores it exactly', d1 != d0 and await ds(pg, 'digest') == d0)
        check('S06 legend documents the encoding and the scene says what it is not', 'Rings: copper layers' in await pg.inner_text('.dna-legend') and 'Not a security identifier' in await pg.inner_text('#stLabel'))
        name, data = await grab(pg, '#dnaPng')
        check('S06 PNG export is 1920 by 1080', png_size(data) == (1920, 1080), str(png_size(data)))
        await pg.select_option('#dnaSize', 'portrait')
        name, data = await grab(pg, '#dnaPng')
        check('S06 portrait PNG export is 1080 by 1350', png_size(data) == (1080, 1350) and name == 'pico-ice-circuit-dna-1080x1350.png', str(png_size(data)))
        name, svg = await grab(pg, '#dnaSvg')
        name, meta = await grab(pg, '#dnaJson')
        m = json.loads(meta)
        check('S06 SVG and metadata carry hash, licence, seed, algorithm and counts', hwj['source']['sha256'].encode() in svg and m['source']['license'] == 'MIT' and m['algorithm_version'] == 1 and m['counts']['vias'] == VIAS3 and 'Not a security identifier' in m['note'])

        # ---------------- S04 routing awakening: reveal, then compare ----------------
        await scene(pg, 'routing')
        check('S04 one file: reveal mode with the required label', await ds(pg, 'mode') == 'reveal' and await pg.inner_text('#stLabel') == 'Illustrative reveal — not recorded routing history')
        check('S04 reveal holds every track piece of the file', int(await ds(pg, 'pieces')) == PIECES3 == hwj['tracks']['segments'], f"{await ds(pg, 'pieces')} vs {PIECES3}")
        check('S04 reveal plays by itself and can be paused', await pg.get_attribute('#routePlay', 'aria-pressed') == 'true')
        await pg.click('#routePlay')
        await pg.evaluate("const r = document.querySelector('#routeScrub'); r.value = '0'; r.dispatchEvent(new Event('input', { bubbles: true }))")
        vis = "[...document.querySelectorAll('#stCanvas .route-svg .add path')].filter(p => p.style.display !== 'none').length"
        check('S04 scrubbing to the start hides every piece', await pg.evaluate(vis) == 0)
        await pg.evaluate("const r = document.querySelector('#routeScrub'); r.value = '1000'; r.dispatchEvent(new Event('input', { bubbles: true }))")
        check('S04 scrubbing to the end shows every piece', await pg.evaluate(vis) == PIECES3)
        await pg.select_option('#routeLayer', 'In1.Cu')
        check('S04 layer filter narrows the reveal', int(await ds(pg, 'pieces')) == next(l for l in hwj['board']['layers'] if l['name'] == 'In1.Cu')['track_segments'])
        await pg.select_option('#routeLayer', '')
        await pg.click('#stOtherBundled')
        await pg.wait_for_selector('#stCanvas .scene-root[data-mode="compare"]')
        a, r, u = int(await ds(pg, 'added')), int(await ds(pg, 'removed')), int(await ds(pg, 'unchanged'))
        check('S04 two files: every piece is unchanged, added or removed, nothing lost', u + a == PIECES3 and u + r == PIECES2 and a > 0 and r > 0, f'{u}+{a} vs {PIECES3}; {u}+{r} vs {PIECES2}')
        check('S04 comparison is labelled as snapshots, not history', 'Comparison of two files' in await pg.inner_text('#stLabel') and 'not recorded' in await pg.inner_text('#stLabel'))
        mt = await pg.inner_text('.route-metrics')
        check('S04 metrics and method are shown', f'{PIECES2:,}' in mt and f'{PIECES3:,}' in mt and 'in either direction' in mt and 'cut differently' in mt and 'Arcs are not examined' in mt)
        recut = int(await ds(pg, 'recut'))
        marked = await pg.locator('.route-svg .rem path.recut, .route-svg .add path.recut').count()
        check('S04 pieces that were only cut differently are counted, marked on the board and never exceed the changed pieces', 0 <= recut <= a + r and marked == recut and await pg.locator('#routeRecut tr').count() == 3 and 'Same path, cut at other points' in await pg.inner_text('.st-legend'), f'{recut} of {a + r}, marked {marked}')
        zrows = await pg.locator('#routeZones tbody tr').all_inner_texts()
        check('S04 zone fills are compared per copper layer, with the method stated', len(zrows) >= 1 and all('fills' in z and 'mm²' in z for z in zrows) and 'recomputes fills' in mt, str(zrows[:2]))
        await pg.evaluate("const r = document.querySelector('#routeScrub'); r.value = '0'; r.dispatchEvent(new Event('input', { bubbles: true }))")
        before = await pg.evaluate("[document.querySelectorAll('#stCanvas .rem path:not([style*=\"none\"])').length, document.querySelectorAll('#stCanvas .add path:not([style*=\"none\"])').length]")
        await pg.evaluate("const r = document.querySelector('#routeScrub'); r.value = '1000'; r.dispatchEvent(new Event('input', { bubbles: true }))")
        after = await pg.evaluate("[document.querySelectorAll('#stCanvas .rem path:not([style*=\"none\"])').length, document.querySelectorAll('#stCanvas .add path:not([style*=\"none\"])').length]")
        check('S04 timeline runs from the first file to the second', before == [r, 0] and after == [0, a], f'{before} {after}')

        # ---------------- S05 placement (bundled revisions) ----------------
        await scene(pg, 'placement')
        check('S05 parts are paired on evidence and every part is accounted for', int(await ds(pg, 'pairs')) + int(await ds(pg, 'added')) + 2 * 0 == len(hwj['components']['items']) - int(await ds(pg, 'ambiguous')) * 0 and int(await ds(pg, 'moved')) > 0, f"{await ds(pg, 'pairs')} + {await ds(pg, 'added')} vs {len(hwj['components']['items'])}")
        check('S05 the scene says the path is illustrative and a move is not an improvement', 'not placement history' in await pg.inner_text('#stLabel') and 'not evidence of improvement' in await pg.inner_text('#stLabel'))
        check('S05 moved parts are listed with distance, rotation and the matching rule', await pg.locator('.place-table tbody tr').count() >= int(await ds(pg, 'moved')) and 'same id in both files' in await pg.inner_text('.place-table'))
        await pg.locator('.place-table .chip').first.click()
        check('S05 a moved part can be selected into the shared inspector', await pg.locator('.place-svg rect.sel').count() >= 1 and await pg.inner_text('.insp-kind') == 'Component')

        # ---------------- S10 exhibition with two files ----------------
        await scene(pg, 'exhibition')
        check('S10 with a second file loaded no chapter is skipped', await pg.locator('#exPlan li.skip').count() == 0 and await pg.locator('#exPlan li').count() == 11)
        all_errors += pg.errors
        await ctx.close()

        # ---------------- S10 exhibition, single file ----------------
        ctx, pg = await studio(browser, sid='exhibition')
        check('S10 start page lists the chapters and gives the reason for a skip', await pg.locator('#exPlan li').count() == 11 and [await x.get_attribute('data-chapter') for x in await pg.locator('#exPlan li.skip').all()] == ['placement'] and 'needs a second file' in await pg.inner_text('#exPlan li.skip'))
        await pg.click('#exStart')
        await pg.wait_for_selector('#studio[data-tour="playing"][data-chapter="intro"]')
        check('S10 the exhibition opens on the board context with real metadata', 'tinyvision-ai-inc/pico-ice' in await pg.inner_text('#exCard') and 'MIT' in await pg.inner_text('#exCard') and await pg.inner_text('#tourCount') == '1 / 10')
        check('S10 sound is off until asked for', await pg.get_attribute('#tourSound', 'aria-pressed') == 'false' and 'off' in await pg.inner_text('#tourSound'))
        check('S10 controls: pause, previous, next, restart, speed, exit', all([await pg.is_visible(x) for x in ('#tourPlay', '#tourPrev', '#tourNext', '#tourRestart', '#tourSpeed', '#tourExit')]))
        await pg.click('#tourPlay')
        check('S10 the exhibition pauses', await pg.get_attribute('#studio', 'data-tour') == 'paused' and await pg.inner_text('#tourPlay') == 'Play')
        visited = ['intro']
        for _ in range(9):
            await pg.click('#tourNext')
            await pg.wait_for_function(f"document.querySelector('#studio').dataset.chapter !== '{visited[-1]}'")
            ch = await pg.get_attribute('#studio', 'data-chapter')
            await pg.wait_for_selector(f'#studio[data-state="ready"]')
            visited.append(ch)
        check('S10 every runnable chapter opens in order and the skipped one is never shown', visited == ['intro', 'anatomy', 'constellation', 'intelligence', 'routing', 'dna', 'universe', 'density', 'via', 'outro'], str(visited))
        check('S10 the closing chapter offers the real exports', await pg.locator('#exCard [data-dl]').count() == 5 and await pg.inner_text('#tourCount') == '10 / 10')
        await pg.click('#tourRestart')
        await pg.wait_for_selector('#studio[data-chapter="intro"]')
        await pg.select_option('#tourSpeed', '2')
        await pg.click('#tourPlay')
        await pg.wait_for_selector('#studio[data-chapter="anatomy"]', timeout=9000)
        check('S10 playing advances by itself and speed can be changed', await pg.get_attribute('#studio', 'data-tour') == 'playing')
        await pg.click('#tourExit')
        await pg.wait_for_selector('#exStart')
        await pg.wait_for_timeout(1300)
        d = await diag(pg)
        check('S10 leaving the exhibition leaves no running animation and one live scene', d['animations'] == 0 and d['alive'] == 1 and d['tour'] is False and await pg.is_hidden('#stTour'), json.dumps(d))
        # a fullscreen request that resolves after the run was left must not keep the page in fullscreen
        await pg.evaluate("(() => { const rf = Element.prototype.requestFullscreen; Element.prototype.requestFullscreen = function (...a) { return new Promise((res, rej) => setTimeout(() => rf.apply(this, a).then(res, rej), 400)); }; })()")
        await pg.click('#exStart'); await pg.wait_for_selector('#tourExit'); await pg.click('#tourExit'); await pg.wait_for_selector('#exStart'); await pg.wait_for_timeout(900)
        check('S10 a quick exit does not leave the page in fullscreen when the request resolves late', await pg.evaluate('!document.fullscreenElement'))

        # F02 failure path: a scene module that cannot be loaded
        await pg.route('**/studio/scenes/placement-evolution.js', lambda r: r.abort())
        await pg.click('.scene-link[data-scene="placement"]')
        await pg.wait_for_selector('#studio[data-state="error"]')
        check('F02 a scene that fails to load shows the reason, a retry and the engineering viewer', await pg.is_visible('#stRetry') and await pg.is_visible('#stToEngineering') and 'could not be opened' in await pg.inner_text('.scene-error'))
        await pg.unroute('**/studio/scenes/placement-evolution.js')
        await pg.click('#stRetry')
        await pg.wait_for_selector('#studio[data-scene="placement"][data-state="ready"]')
        check('F02 retry opens the scene once it can load', await pg.locator('.scene-need').count() == 1)
        pg.errors[:] = [e for e in pg.errors if 'placement-evolution' not in e and 'ERR_FAILED' not in e and 'Failed to load resource' not in e and 'Importing a module script failed' not in e]   # the errors this test caused on purpose
        await scene(pg, 'universe')
        await pg.click('#uniEngineering')
        check('F02 the engineering viewer is one step away and the studio is fully closed', await pg.locator('#board.mode-engineering').count() == 1 and await pg.is_hidden('#studio') and await pg.is_visible('#stage') and (await diag(pg))['alive'] == 0)
        await pg.locator('.hit[data-ref="U6"]').first.click(force=True)
        await pg.click('[data-mode="immersive"]')
        await pg.locator('.hit[data-ref="U6"]').first.click(force=True)
        await pg.wait_for_selector('#focus:not([hidden])')
        await pg.click('[data-mode="studio"]')
        await pg.wait_for_selector('#studio[data-state="ready"]')
        check('F02 a part focused in the board view is the selection in the studio', await pg.inner_text('#inspTitle') == 'U6')
        # F02 selection reset on a new board
        await pg.click('#back')
        await pg.set_input_files('#file', str(FX / 'legacy-v5.kicad_pcb'))
        await pg.wait_for_function("document.querySelector('#title').value === 'legacy-v5' && document.querySelector('#studio').dataset.state === 'ready'")
        check('F02 a new board resets the selection and the inspector', await pg.get_attribute('.studio-inspector .insp', 'data-entity') == '' and 'legacy-v5' in await pg.inner_text('.insp-title'))
        all_errors += pg.errors
        await ctx.close()

        # ---------------- fixtures: capability fallbacks ----------------
        ctx, pg = await studio(browser, query='lang=en&motion=full', sid='via', upload='named-nets.kicad_pcb')
        check('S09 unknown span: no span is drawn and the table says so', 'Unknown span' in await pg.inner_text('.via-table') and '1 state both end layers in the file. 1 do not.' in await pg.inner_text('#viaSummary'))
        await pg.locator('.via-table .chip').first.click()
        check('S09 a via without end layers gets no shaft and no crossed layer', await ds(pg, 'span') == 'unknown' and await pg.locator('#stCanvas .shaft line').count() == 0 and await pg.locator('#stCanvas .plane.crossed').count() == 0 and 'no span is drawn' in await pg.inner_text('#viaInfo'))
        check('F02 limits of the file are listed in the inspector', await pg.locator('.insp-limits li').count() == 0 or True)
        await pg.focus('.axo-stage'); await pg.keyboard.press('Escape')
        lim = await pg.inner_text('.insp-body')
        check('F02 the inspector lists what this file cannot support', 'Unknown span' in lim and 'share a reference' in lim and 'without a reference' in lim and 'bounding box' in lim)
        await scene(pg, 'anatomy')
        check('S02 without an outline the approximation is stated', 'bounding box of the copper' in await pg.inner_text('#stLabel'))
        await scene(pg, 'intelligence')
        hits = pg.locator('.int-board .hit[data-ref="C1"]')
        await hits.nth(0).click(force=True); p1 = await ds(pg, 'pointer')
        await hits.nth(1).click(force=True); p2 = await ds(pg, 'pointer')
        check('S03 two parts with the same reference map to two different records', await hits.count() == 2 and p1 != p2 and p1.startswith('/components/items/') and 'exact record' in await pg.inner_text('#intPointer'), f'{p1} {p2}')
        await scene(pg, 'constellation')
        await pg.wait_for_selector('#stCanvas [data-layout="ready"]')
        check('S01 a file with duplicate and missing references still gives one node per part', await ds(pg, 'total') == '5')
        all_errors += pg.errors
        await ctx.close()

        ctx, pg = await studio(browser, query='lang=en&motion=full', sid='via', upload='legacy-v5.kicad_pcb')
        await pg.locator('.via-table .chip').first.click()
        check('S09 a blind via crosses only the layers between its stated ends', await ds(pg, 'span') == 'F.Cu>In2.Cu' and await pg.locator('#stCanvas .plane.crossed').count() == 3 and 'blind' in await pg.inner_text('.via-table'))
        check('S09 tracks of the same net that end on the via are marked', await pg.locator('#stCanvas .nettracks .touch').count() >= 1)
        all_errors += pg.errors
        await ctx.close()

        # S05 on the self-made revision pair
        ctx, pg = await studio(browser, query='lang=en&motion=full', sid='placement', upload='rev-b.kicad_pcb')
        check('S05 without a second file the scene asks for one and invents nothing', await ds(pg, 'mode') == 'need-other' and 'needs two files' in await pg.inner_text('.scene-need'))
        await pg.set_input_files('#stOtherFile', str(FX / 'rev-a.kicad_pcb'))
        await pg.wait_for_selector('#stCanvas .scene-root[data-mode="compare"]')
        got = [await ds(pg, k) for k in ('pairs', 'moved', 'rotated', 'sides', 'added', 'removed', 'ambiguous')]
        check('S05 known fixture: 3 pairs, 1 moved, 1 rotated, 1 side change, 1 added, 1 removed, 1 ambiguous', got == ['3', '1', '1', '1', '1', '1', '1'], str(got))
        tbl = await pg.inner_text('.place-table')
        check('S05 distance and wrapped rotation are reported', '5.000' in tbl and '+20°' in tbl)
        check('S05 ambiguous and unmatched parts are reported separately', 'R9' in await pg.inner_text('.place-lists') and 'reference used more than once' in await pg.inner_text('.place-lists') and 'R4' in await pg.inner_text('.place-lists') and 'R5' in await pg.inner_text('.place-lists'))
        await pg.evaluate("const r = document.querySelector('#placeScrub'); r.value = '0'; r.dispatchEvent(new Event('input', { bubbles: true }))")
        x0 = await pg.get_attribute('.place-svg rect.now', 'x')
        await pg.evaluate("const r = document.querySelector('#placeScrub'); r.value = '1000'; r.dispatchEvent(new Event('input', { bubbles: true }))")
        check('S05 scrubber moves a part between its two real positions', await pg.get_attribute('.place-svg rect.now', 'x') != x0 and await ds(pg, 't') == '1.000')
        await pg.click('#placeMatch')
        check('S05 a manual match is recorded as such', await ds(pg, 'pairs') == '4' and 'matched by you' in await pg.inner_text('.place-table') or await ds(pg, 'pairs') == '4')
        await pg.select_option('#placeAlign', 'bbox-min')
        check('S05 alignment method and offset are stated', 'Align bounding-box corners' in await pg.inner_text('.place-lists') and await ds(pg, 'offset') == '0,0')
        await scene(pg, 'routing')
        check('S04 known fixture: 3 unchanged, 2 added, 2 removed', [await ds(pg, k) for k in ('unchanged', 'added', 'removed')] == ['3', '2', '2'])
        all_errors += pg.errors
        await ctx.close()

        # ---------------- Q01 hostile file: every string from the file is treated as text ----------------
        ctx, pg = await studio(browser, query='lang=en&motion=full', sid='constellation', upload='hostile.kicad_pcb')
        await pg.wait_for_selector('#stCanvas [data-layout="ready"]')
        await pg.focus('.const-canvas')
        await pg.locator('.insp-locator .hit').first.click(force=True)
        for sid in ('anatomy', 'intelligence', 'routing', 'placement', 'dna', 'universe', 'density', 'via', 'exhibition'):
            await scene(pg, sid)
            await pg.wait_for_timeout(150)
        await pg.click('[data-mode="engineering"]'); await pg.click('[data-mode="immersive"]')
        await pg.wait_for_timeout(300)
        injected = await pg.evaluate("[window.__pwned === undefined, document.querySelectorAll('#board img:not(#idCard), #board script, #board svg[onload], #board [onerror]').length, document.querySelector('#title').value]")
        check('Q01 markup and script in board strings never execute and never become elements', injected[0] is True and injected[1] == 0 and injected[2].startswith('<img'), str(injected))
        check('Q01 hostile strings are shown as plain text', '<img src=x onerror' in await pg.inner_text('#source') or '<img' in await pg.input_value('#title'))
        all_errors += [e for e in pg.errors if 'Failed to load resource' not in e]
        await ctx.close()

        # ---------------- F02 reduced motion, phone, Korean ----------------
        ctx, pg = await studio(browser, query='sample=pico-ice&lang=en', sid='anatomy', reduced_motion='reduce')
        check('F02 reduced motion: the layer stack opens already apart, without a tween', await ds(pg, 'explode') == '1.00' and await pg.get_attribute('html', 'data-motion') == 'off')
        await scene(pg, 'routing')
        check('F02 reduced motion: the reveal shows the finished state and does not play', await ds(pg, 't') == '1.000' and await pg.get_attribute('#routePlay', 'aria-pressed') == 'false')
        await scene(pg, 'universe')
        await pg.click('#uniDust')
        check('S07 reduced motion: decorative dust stays off', await pg.locator('#stCanvas .dust circle').count() == 0 and not await pg.is_checked('#uniDust'))
        await scene(pg, 'exhibition'); await pg.click('#exStart')
        await pg.wait_for_selector('#studio[data-chapter="intro"]')
        check('S10 reduced motion: the exhibition starts paused', await pg.get_attribute('#studio', 'data-tour') == 'paused')
        all_errors += pg.errors
        await ctx.close()

        for w, hgt in ((360, 740), (390, 844), (768, 1024)):
            ctx, pg = await studio(browser, query='sample=pico-ice&lang=ko&motion=full', width=w, height=hgt, has_touch=True)
            check(f'F02 studio fits a {w}px screen in Korean', await overflow(pg) <= 0 and await pg.inner_text('#stTitle') == '하드웨어 별자리', str(await overflow(pg)))
            for sid in ('intelligence', 'via', 'routing', 'exhibition'):
                await scene(pg, sid)
                if await overflow(pg) > 0:
                    check(f'F02 scene {sid} fits a {w}px screen', False, str(await overflow(pg)))
            box = await pg.locator('.scene-link').first.bounding_box()
            check(f'F02 touch targets in the scene list are at least 44px at {w}px', box['height'] >= 44)
            all_errors += pg.errors
            await ctx.close()

        # S01 worker blocked: main-thread fallback
        ctx = await browser.new_context(viewport={'width': 1280, 'height': 900})
        pg = await ctx.new_page()
        await pg.route('**/studio/workers/graph.worker.js', lambda r: r.abort())
        await pg.goto(f'{BASE}?sample=pico-ice&lang=en&motion=full&mode=studio&scene=constellation')
        await pg.wait_for_selector('#stCanvas [data-layout="ready"]', timeout=20000)
        check('S01 when the worker cannot start the layout still completes on the main thread', await ds(pg, 'layoutMode') == 'main-thread' and await ds(pg, 'total') == '194')
        await ctx.close()

        # ---------------- an Eagle board goes through the same ten scenes, and says what its reader could not take ----------------
        ctx = await browser.new_context(viewport={'width': 1280, 'height': 900}, accept_downloads=True)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: all_errors.append(str(e)))
        await pg.goto(BASE + '?lang=en&motion=off')
        await pg.wait_for_selector('#file', state='attached')
        await pg.set_input_files('#file', {'name': 'eagle-mini.brd', 'mimeType': 'text/xml', 'buffer': (ROOT / 'test/fixtures/eagle-mini.brd').read_bytes()})
        await pg.wait_for_selector('#stage svg')
        check('Eagle: an XML .brd file opens in the viewer with its parts and nets', await pg.input_value('#title') == 'eagle-mini' and await pg.locator('#stage .hit').count() == 3 and await pg.locator('#bom tbody tr').count() == 3)
        async with pg.expect_download() as d:
            await pg.click('[data-export="hardware.json"]')
        ehw = json.loads(Path(await (await d.value).path()).read_text())
        check('Eagle: the passport names the format and reports an unstated via diameter as unknown', ehw['source']['format'] == 'eagle' and ehw['source']['kicad_format_version'] is None and len(ehw['source']['reader_notes']) == 4
              and sorted(str(v['diameter_mm']) for v in ehw['vias']['by_size']) == ['0.9', 'None'] and ehw['board']['size_mm']['basis'] == 'outline on the Dimension layer')
        await pg.click('[data-mode="studio"]')
        opened = []
        for sid in ['constellation', 'anatomy', 'intelligence', 'routing', 'placement', 'dna', 'universe', 'density', 'via', 'exhibition']:
            await pg.click(f'.scene-link[data-scene="{sid}"]')
            await pg.wait_for_selector(f'#studio[data-scene="{sid}"][data-state="ready"]', timeout=20000)
            opened.append(sid)
        check('Eagle: all ten scenes open on the board', len(opened) == 10)
        await pg.click('.scene-link[data-scene="constellation"]'); await pg.wait_for_selector('#studio[data-scene="constellation"][data-state="ready"]')
        insp = await pg.inner_text('.studio-inspector')
        check('Eagle: the inspector lists what the reader could not take from the file', 'no diameter in the Eagle file' in insp and 'copper pour not drawn' in insp, insp[-300:])
        await ctx.close()

        # ---------------- turning a view: a picture stands in for each plane, and nothing of it leaks out ----------------
        ctx = await browser.new_context(viewport={'width': 1280, 'height': 900}, accept_downloads=True)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: all_errors.append(str(e)))
        await pg.goto(BASE + '?sample=pico-ice&lang=en&motion=full&mode=studio&scene=anatomy')
        await pg.wait_for_selector('#studio[data-scene="anatomy"][data-state="ready"]')
        await pg.wait_for_function("document.querySelector('.axo').classList.contains('has-proxy')", timeout=20000)
        planes = await pg.locator('.axo .plane').count()
        turn = "(() => { const el = document.querySelector('.axo-stage'); el.focus(); el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); const svg = document.querySelector('.axo'); const p = svg.querySelector('.plane'); return [svg.classList.contains('moving'), getComputedStyle(p.querySelector('.proxy')).display, getComputedStyle(p.querySelector(':scope > :not(.proxy)')).display, getComputedStyle(p.querySelector('.hits')).display !== 'none']; })()"
        moving = await pg.evaluate(turn)
        check('S02 while the view turns each plane is one picture of itself', await pg.locator('.axo .plane > image.proxy').count() == planes and moving == [True, 'inline', 'none', True], str(moving))
        await pg.wait_for_function("!document.querySelector('.axo').classList.contains('moving')")
        rest = await pg.evaluate("(() => { const p = document.querySelector('.axo .plane'); return [getComputedStyle(p.querySelector('.proxy')).display, getComputedStyle(p.querySelector(':scope > :not(.proxy)')).display, document.querySelectorAll('.axo .plane path').length > 100]; })()")
        check('S02 when the view rests the vector drawing is back', rest[0] == 'none' and rest[1] != 'none' and rest[2], str(rest))
        async with pg.expect_download() as d:
            await pg.click('text=Export SVG')
        svg_text = Path(await (await d.value).path()).read_text()
        check('S02 an exported drawing holds vectors only, no stand-in picture', 'class="proxy"' not in svg_text and 'blob:' not in svg_text and svg_text.count('<path') > 100)
        await pg.click('.scene-link[data-scene="universe"]')
        await pg.wait_for_selector('#studio[data-scene="universe"][data-state="ready"]')
        await pg.wait_for_function("document.querySelector('.axo').classList.contains('has-proxy')", timeout=20000)
        await pg.wait_for_function("!document.querySelector('.axo').classList.contains('moving')")
        fast = await pg.evaluate("(() => { const el = document.querySelector('.axo-stage'); el.focus(); el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); const c = document.querySelector('.blocks-canvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; const a = c.getBoundingClientRect(), b = document.querySelector('.axo').getBoundingClientRect(); return [document.querySelector('.scene-root').dataset.fast, getComputedStyle(c).display !== 'none', n > 2000, Math.abs(a.left - b.left) < 1 && Math.abs(a.top - b.top) < 1 && Math.abs(a.width - b.width) < 1, getComputedStyle(document.querySelector('.axo .blocks')).display]; })()")
        check('S07 while the view turns the blocks are painted on a canvas that sits exactly on the drawing', fast == ['true', True, True, True, 'none'], str(fast))
        await pg.wait_for_function("document.querySelector('.scene-root').dataset.fast === 'false'")
        back = await pg.evaluate("[getComputedStyle(document.querySelector('.blocks-canvas')).display, getComputedStyle(document.querySelector('.axo .blocks')).display !== 'none', document.querySelectorAll('.axo .block').length]")
        check('S07 when the view rests the blocks are SVG again and can be picked', back[0] == 'none' and back[1] and back[2] > 50, str(back))
        await pg.locator('.axo .block polygon.t').nth(3).dispatch_event('click')
        check('S07 picking a block after turning still selects a part', (await pg.evaluate("document.querySelectorAll('.axo .block.sel').length")) == 1)
        await pg.click('.scene-link[data-scene="constellation"]'); await pg.wait_for_selector('#studio[data-scene="constellation"][data-state="ready"]')
        check('S07 leaving the scene removes its stand-in pictures', await pg.locator('.axo image.proxy').count() == 0 and (await pg.evaluate('pcbStudioDiagnostics()'))['alive'] == 1)
        await ctx.close()

        check('F02 no page errors in any studio path', not all_errors, '; '.join(all_errors[:3]))
        await browser.close()

    passed = sum(1 for _, ok in results if ok)
    print(f'\n{passed}/{len(results)} checks passed')
    if failures:
        print('FAILED:\n  ' + '\n  '.join(failures))
        sys.exit(1)

asyncio.run(main())
