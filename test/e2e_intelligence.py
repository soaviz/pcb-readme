#!/usr/bin/env python3
"""Browser tests for the Hardware Intelligence workspace: the eleven-step demonstration flow, shared selection,
evidence pointers, query validation, keyboard, phone width and security regressions.

Optional developer tool, run like test/e2e.py:
    npm start &
    python3 test/e2e_intelligence.py http://localhost:8080/
BROWSER=webkit runs it on Playwright's WebKit build. No network is needed: every file is local.
"""
import asyncio, json, os, sys, time
from pathlib import Path
from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8080/'
ROOT = Path(__file__).resolve().parent.parent
FX = ROOT / 'test' / 'fixtures'
results, failures, timings = [], [], {}


def check(name, ok, detail=''):
    results.append((name, bool(ok)))
    if not ok:
        failures.append(f'{name} {detail}')
    print(('PASS ' if ok else 'FAIL ') + name + (f'  [{detail}]' if detail and not ok else ''))


async def ready(pg):
    await pg.wait_for_selector('#workspace[data-state="ready"]', timeout=30000)


async def tab(pg, name):
    await pg.click(f'#wsTab-{name}')
    await pg.wait_for_function(f"document.querySelector('#workspace').dataset.tab === '{name}' && document.querySelector('#workspace').dataset.state === 'ready'")


async def grab(pg, selector):
    await pg.wait_for_timeout(200)
    async with pg.expect_download() as d:
        await pg.click(selector)
    dl = await d.value
    return dl.suggested_filename, Path(await dl.path()).read_bytes()


async def sel(pg):
    return await pg.evaluate('pcbIntelligenceDiagnostics().selection.entityId')


async def main():
    async with async_playwright() as p:
        engine = os.environ.get('BROWSER', 'chromium')
        browser = await getattr(p, engine).launch()
        ctx = await browser.new_context(viewport={'width': 1440, 'height': 1000}, accept_downloads=True)
        pg = await ctx.new_page()
        errors, requests = [], []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        pg.on('request', lambda r: requests.append(r.url))

        # 1 public sample board, 2 Intelligence overview
        t0 = time.time()
        await pg.goto(BASE + '?sample=pico-ice&lang=en&motion=off&mode=workspace')
        await ready(pg)
        timings['open_to_overview_s'] = round(time.time() - t0, 2)
        check('I01 the Intelligence workspace opens on the overview', await pg.get_attribute('#workspace', 'data-tab') == 'overview' and await pg.inner_text('[data-mode="workspace"]') == 'Intelligence')
        groups = await pg.locator('#workspace .ws-group').all_inner_texts()
        check('I01 sections are grouped as the product is organised', [g.upper() for g in groups] == ['EXPLORE', 'INTELLIGENCE', 'VALIDATE', 'COMPARE', 'CONNECT', 'CREATE', 'EXPORT'], str(groups))
        metrics = await pg.locator('#wsOvMetrics .ov-metric').count()
        comp = await pg.inner_text('[data-metric="components"]')
        check('I02 overview figures with class and passport field', metrics == 9 and '97' in comp and 'extracted' in comp and '/components/count' in comp, comp)
        routed = await pg.inner_text('[data-metric="routed_length"]')
        check('I02 routed length is classed measured', 'measured' in routed and 'mm' in routed, routed)
        cov = {r: await pg.get_attribute(f'[data-cov="{r}"]', 'data-status') for r in ['pcb_geometry', 'schematic_wiring', 'design_intent', 'drc_report', 'electrical_simulation']}
        check('I02 source coverage separates loaded, not imported and unsupported', cov == {'pcb_geometry': 'available', 'schematic_wiring': 'not_imported', 'design_intent': 'not_imported', 'drc_report': 'not_imported', 'electrical_simulation': 'unsupported'}, str(cov))
        check('I02 no overall score is shown', 'score' not in (await pg.inner_text('#wsOvMetrics')).lower() and await pg.is_visible('#wsNoScore'))

        # 3 knowledge graph: pick a component
        await tab(pg, 'graph')
        counts = await pg.inner_text('#wsGraphCounts')
        check('I03 knowledge graph of the board', '867 nodes' in counts and '2551 relations' in counts, counts)
        await pg.fill('#wsGraphSearch', 'U1'); await pg.dispatch_event('#wsGraphSearch', 'change')
        await pg.wait_for_function("pcbIntelligenceDiagnostics().selection.entityId && pcbIntelligenceDiagnostics().selection.entityId.startsWith('component:')")
        u1 = await sel(pg)
        check('I03 searching selects the component everywhere', await pg.inner_text('#wsiTitle') == 'U1' and 'U1' in await pg.inner_text('#wsGraphCentre'), u1)
        etypes = set(await pg.locator('#wsGraphEdges tbody tr').evaluate_all('rs => rs.map(r => r.dataset.type)'))
        check('I03 relations carry their type and evidence', {'HAS_COMPONENT', 'HAS_PAD', 'USES_FOOTPRINT'} <= etypes and await pg.locator('#wsGraphEdges tbody tr td:nth-child(4) button').count() > 0, str(etypes))
        await pg.click('#wsGraphEdges tbody tr:first-child td:nth-child(4) button')
        ev = json.loads(await pg.text_content('#wsGraphEvidence'))
        check('I03 an edge opens its evidence record', ev['classification'] in ('extracted', 'measured') and 'source' in ev)
        name, data = await grab(pg, '#wsGraphExport')
        sub = json.loads(data)
        check('I03 subgraph export cites every edge evidence', name.endswith('subgraph.json') and sub['center'] == u1 and {e['evidenceId'] for e in sub['edges']} <= {e['id'] for e in sub['evidence']})
        await pg.check('#wsGraphIsolate')
        types = set(await pg.locator('#wsGraph .kg-n').evaluate_all('ns => ns.map(n => n.getAttribute("class").split(" ")[1])'))
        check('I03 isolate shows only the part, its pads and their nets', types <= {'kg-component', 'kg-pad', 'kg-net'}, str(types))
        await pg.uncheck('#wsGraphIsolate')

        # 4 connected nets: same net name vs drawn copper
        await tab(pg, 'nets')
        await pg.fill('#wsNetFilter', 'ICE_SCK'); await pg.click('#wsNetList [data-net="/ICE_SCK"] button')
        await pg.wait_for_selector('#wsNetTrace .ws-diffline')
        reached = await pg.get_attribute('#wsNetTrace .ws-diffline', 'data-reached'); pads = await pg.get_attribute('#wsNetTrace .ws-diffline', 'data-pads')
        check('I04 net membership is extracted, copper reach is measured', 'extracted' in await pg.inner_text('#wsNetDetail section:nth-of-type(1)') and 'measured' in await pg.inner_text('#wsNetTrace') and reached == pads, f'{reached}/{pads}')
        check('I04 the net is selected everywhere', await sel(pg) == 'net:/ICE_SCK' and await pg.inner_text('#wsiTitle') == '/ICE_SCK')
        await pg.click('#wsNetToGraph'); await ready(pg)
        check('I04 the copper trace appears in the graph as measured relations', await pg.locator('#wsGraphEdges tbody tr').count() > 0 and await pg.evaluate("pcbIntelligenceDiagnostics().graph.edges") > 2551)

        # 5 board view highlights the part; 6 evidence inspector
        await tab(pg, 'evidence')
        await pg.fill('#wsExFilter', 'U1'); await pg.click('#wsExList [data-id] button >> text="U1"')
        await pg.wait_for_function("document.querySelector('#wsExBoard').dataset.selected.startsWith('component:')")
        check('I05 the board drawing highlights the selected part', await pg.locator('#wsExBoard .hit.hl').count() == 1 and await pg.locator('#wsInspector .hit.hl').count() == 1)
        ptr = await pg.inner_text('#wsExPointer')
        rec = json.loads(await pg.text_content('#wsExRecord'))
        check('I06 the record in hardware.json is shown at its pointer', ptr.startswith('hardware.json#/components/items/') and rec['ref'] == 'U1', ptr)
        checks = await pg.locator('#wsiRecords .wsi-check').all_inner_texts()
        check('I06 every extracted field was compared with the value at its pointer', checks.count('value at pointer matches') >= 8 and 'value at pointer differs' not in checks and 'pointer did not resolve' not in checks, str(checks))
        rows = await pg.locator('#wsiRecords .wsi-rec').evaluate_all('rs => rs.map(r => r.dataset.cls)')
        check('I06 the inspector separates extracted, measured and unknown', {'extracted', 'measured', 'unknown'} <= set(rows), str(set(rows)))
        check('I06 the hash is described as identification, not proof', 'does not certify' in await pg.inner_text('#wsInspector'))
        await pg.click('#wsExBoard .hit[data-fp="0"]')
        await pg.wait_for_function("pcbIntelligenceDiagnostics().selection.entityId === 'component:0'")
        check('I06 clicking the board selects that footprint', await sel(pg) == 'component:0')
        await pg.click('details:has(#wsExRecords) > summary')
        await pg.click('#wsExRecords [data-pointer="/components/items/3"]')
        picked = await sel(pg)
        check('I06 picking a JSON record selects its entity', picked and picked.startswith('component:') and (await pg.inner_text('#wsExPointer')).startswith('hardware.json#/components/items/3'), picked)

        # 7 query console, same information
        await pg.fill('#wsExFilter', 'U1'); await pg.click('#wsExList [data-id] button >> text="U1"')
        await pg.click('#wsiQuery'); await ready(pg)
        check('I07 the query console opens with the selected part', json.loads(await pg.input_value('#wsQArgs')) == {'ref': 'U1'} and await pg.input_value('#wsQTool') == 'get_component')
        out = json.loads(await pg.text_content('#wsQOut'))
        check('I07 the answer is the tool answer, with evidence and limits', out['status'] == 'ok' and out['result']['components'][0]['ref'] == 'U1' and out['evidence'][0]['jsonPointer'].startswith('/components/items/') and out['limitations'])
        await pg.fill('#wsQArgs', '{"ref": 7}'); await pg.click('#wsQRun')
        check('I07 arguments are checked against the schema', await pg.get_attribute('#wsQStatus', 'data-status') == 'invalid')
        await pg.fill('#wsQArgs', '{"ref": "U1", "path": "/etc/passwd"}'); await pg.click('#wsQRun')
        check('I07 unknown arguments are refused', await pg.get_attribute('#wsQStatus', 'data-status') == 'invalid' and 'not an argument' in await pg.text_content('#wsQOut'))
        await pg.fill('#wsQArgs', 'alert(1)'); await pg.click('#wsQRun')
        check('I07 text that is not JSON is not run', await pg.get_attribute('#wsQStatus', 'data-status') == 'invalid')
        await pg.select_option('#wsQTool', 'get_design_intent'); await pg.click('#wsQRun')
        check('I07 a tool without its file says what it needs', await pg.get_attribute('#wsQStatus', 'data-status') == 'unavailable' and 'design-intent.json' in await pg.text_content('#wsQOut'))

        # analytics
        await tab(pg, 'analytics')
        check('IA analytics: classes per figure and density not called heat', 'measured' in await pg.inner_text('#wsAnTotal') and 'not heat' in await pg.inner_text('#wsPanel'))
        await pg.click('#wsAnNets tbody tr:first-child')
        check('IA a row selects its net everywhere', (await sel(pg) or '').startswith('net:'))
        await pg.click('#wsRegionRun')
        check('IA a region is measured', 'mm' in await pg.inner_text('#wsRegionOut'))

        # 5b the board view and studio follow the workspace selection
        await tab(pg, 'evidence')
        await pg.fill('#wsExFilter', 'U1'); await pg.click('#wsExList [data-id] button >> text="U1"')
        await pg.click('#wsiStudio')
        await pg.wait_for_selector('#studio[data-scene="intelligence"][data-state="ready"]', timeout=30000)
        check('I05 the studio opens on the same part', (await pg.get_attribute('#studio', 'data-scene')) == 'intelligence' and (await pg.get_attribute('.int-board .hit.hl', 'data-fp')) is not None)
        await pg.click('[data-mode="workspace"]'); await ready(pg)
        await pg.click('#wsiBoard')
        await pg.wait_for_selector('#stage[data-focus="U1"]', timeout=10000)
        check('I05 Show on board focuses the exact footprint in the board view', await pg.get_attribute('#stage', 'data-focus') == 'U1')

        # 8 add design intent and a comparison file; 9 results and limits; 10 export; 11 MCP setup
        await pg.goto(BASE + '?lang=en&motion=off')
        await pg.set_input_files('#file', [str(FX / 'wired-board.kicad_pcb')])
        await pg.wait_for_selector('#board:not([hidden])')
        await pg.click('[data-mode="workspace"]'); await ready(pg)
        await tab(pg, 'intent')
        await pg.set_input_files('#wsIntentFile', [str(FX / 'wired-intent.json')]); await pg.wait_for_selector('#wsIntTable')
        await tab(pg, 'review')
        await pg.set_input_files('#wsSchFile', [str(FX / 'wired-root.kicad_sch'), str(FX / 'wired-child.kicad_sch')]); await pg.wait_for_selector('#wsRvWiring')
        await pg.set_input_files('#wsReportFile', [str(FX / 'wired-drc.json'), str(FX / 'wired-erc.json')]); await pg.wait_for_selector('[data-report="erc"]')
        await tab(pg, 'compare')
        await pg.set_input_files('#wsCmpFile', [str(FX / 'wired-board.kicad_pcb')]); await pg.wait_for_selector('#wsCands li:nth-child(2)')
        await tab(pg, 'overview')
        cov = {r: await pg.get_attribute(f'[data-cov="{r}"]', 'data-status') for r in ['schematic_wiring', 'design_intent', 'drc_report', 'erc_report', 'revisions']}
        check('I08 coverage follows the files added', all(v in ('available', 'partial') for v in cov.values()), str(cov))
        await tab(pg, 'graph')
        await pg.fill('#wsGraphSearch', 'GND'); await pg.dispatch_event('#wsGraphSearch', 'change')
        await pg.wait_for_function("pcbIntelligenceDiagnostics().selection.entityId === 'net:GND'")
        types = set(await pg.locator('#wsGraphEdges tbody tr').evaluate_all('rs => rs.map(r => r.dataset.type)'))
        check('I09 requirements and schematic nets join the graph with their own classes', {'MEMBER_OF_NET', 'MAPS_TO_BOARD_NET'} <= types or {'MEMBER_OF_NET', 'SUBJECT_OF_REQUIREMENT'} <= types, str(types))
        await tab(pg, 'query')
        await pg.select_option('#wsQTool', 'get_drc_report'); await pg.fill('#wsQArgs', '{}'); await pg.click('#wsQRun')
        out = json.loads(await pg.text_content('#wsQOut'))
        check('I09 imported reports are answered as KiCad wrote them', out['status'] == 'ok' and out['result']['class'] == 'imported')
        await tab(pg, 'exports')
        name, data = await grab(pg, '#wsXpCtx')
        c = json.loads(data)
        check('I10 ai-context.json export holds intent, reports and comparison', c['context_version'] == '0.1' and len(c['requirements']) == 23 and len(c['imported']) == 2 and len(c['comparisons']) == 1 and c['interpretations'] == [])
        name, data = await grab(pg, '#wsXpCmp')
        check('I10 comparison.json export', json.loads(data)['comparison_version'] == '0.1')
        name, data = await grab(pg, '#wsXpPackage')
        pk = json.loads(data)
        check('I10 the evolution package leaves the board text out unless asked', pk['original_files'] == [] and pk['context']['context_version'] == '0.1' and 'consent' in pk['rights'])
        await pg.check('#wsXpInclude')
        name, data = await grab(pg, '#wsXpPackage')
        check('I10 and includes it when the box is ticked', len(json.loads(data)['original_files']) == 1)
        await tab(pg, 'connect')
        txt = await pg.inner_text('#wsPanel')
        check('I11 MCP setup names the files and does not claim a tested client', '--context' in txt and 'wired-board.kicad_pcb' in txt and 'Connection not tested' in txt and 'not in a tagged release' in txt)
        check('I11 the tool directory lists the read-only tools', await pg.locator('#wsCnTools li').count() == 17)

        # Create section opens the studio's DNA
        await tab(pg, 'create')
        await pg.click('#wsCrDnaOpen'); await pg.wait_for_selector('#studio[data-scene="dna"]', timeout=30000)
        check('IC Create opens Circuit DNA in the studio', await pg.get_attribute('#studio', 'data-scene') == 'dna')
        await pg.click('[data-mode="workspace"]'); await ready(pg)

        # keyboard, language, phone width
        await pg.focus('#wsTab-create'); await pg.keyboard.press('ArrowDown'); await ready(pg)
        check('IK arrow keys cross from one group to the next', await pg.get_attribute('#workspace', 'data-tab') == 'passport')
        await pg.click('#lang'); await ready(pg)
        check('IK Korean labels for the groups', '인텔리전스' in await pg.inner_text('#workspace nav'))
        await pg.click('#lang'); await ready(pg)
        await pg.set_viewport_size({'width': 360, 'height': 740})
        for name_ in ['overview', 'graph', 'nets', 'evidence', 'query', 'analytics', 'create', 'exports']:
            await tab(pg, name_)
            ov = await pg.evaluate('document.documentElement.scrollWidth - window.innerWidth')
            check(f'IM {name_} fits a 360 px screen', ov <= 0, str(ov))
        await pg.set_viewport_size({'width': 1440, 'height': 1000})

        # security: file text is never parsed as markup
        await pg.goto(BASE + '?lang=en&motion=off')
        await pg.set_input_files('#file', [str(FX / 'hostile.kicad_pcb')])
        await pg.wait_for_selector('#board:not([hidden])')
        await pg.click('[data-mode="workspace"]'); await ready(pg)
        for name_ in ['graph', 'nets', 'evidence', 'query', 'analytics']:
            await tab(pg, name_)
        check('IS hostile names stay text in every intelligence section', await pg.evaluate('window.__pwned === undefined') and await pg.locator('#workspace script, #workspace img[onerror], #workspace iframe').count() == 0)
        # blob: URLs are the downloads this page made itself; anything else must be the page's own origin
        outside = [u for u in requests if not u.startswith(BASE) and not u.startswith('blob:' + BASE.rstrip('/'))]
        check('IS nothing leaves the page', outside == [], str(outside[:3]))

        # landing: live figures computed from the bundled board
        await pg.goto(BASE + '?lang=en&motion=off')
        await pg.locator('#intel').scroll_into_view_if_needed()
        await pg.wait_for_function("document.querySelector('#intelLiveConnect').dataset.state === 'live'", timeout=30000)
        live = await pg.inner_text('#intelLiveGraph')
        check('IL landing sections show figures computed live', 'Live:' in live and 'relations' in live and 'Live:' in await pg.inner_text('#intelLiveCompare'), live)
        check('IL landing copy and CTAs', 'evidence-linked context' in await pg.inner_text('#hero .subhead') and await pg.is_visible('#openIntel') and await pg.inner_text('#explore') == 'Explore hardware')
        await pg.click('#explore'); await pg.wait_for_selector('#board:not([hidden])')
        check('IL the landing sections hide while a board is open', await pg.is_hidden('#intel'))

        check('IE no script errors', errors == [], ' | '.join(errors[:3]))
        print('timings', json.dumps(timings))
        await ctx.close()
        await browser.close()

    passed = sum(1 for _, ok in results if ok)
    print(f'\n{passed}/{len(results)} checks passed')
    if failures:
        print('FAILED:\n  ' + '\n  '.join(failures))
        sys.exit(1)

asyncio.run(main())
