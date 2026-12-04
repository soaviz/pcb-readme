#!/usr/bin/env python3
"""Browser tests for the engineering workspace (Workspace mode on the board page).

Optional developer tool, run like test/e2e.py:
    npm start &
    python3 test/e2e_workspace.py http://localhost:8080/
BROWSER=webkit runs it on Playwright's WebKit build. No network is needed: every file is local.
"""
import asyncio, json, os, sys
from pathlib import Path
from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8080/'
ROOT = Path(__file__).resolve().parent.parent
FX = ROOT / 'test' / 'fixtures'
results, failures = [], []


def check(name, ok, detail=''):
    results.append((name, bool(ok)))
    if not ok:
        failures.append(f'{name} {detail}')
    print(('PASS ' if ok else 'FAIL ') + name + (f'  [{detail}]' if detail and not ok else ''))


async def grab(pg, selector):
    await pg.wait_for_timeout(300)
    async with pg.expect_download() as d:
        await pg.click(selector)
    dl = await d.value
    return dl.suggested_filename, Path(await dl.path()).read_bytes()


async def ready(pg):
    await pg.wait_for_selector('#workspace[data-state="ready"]', timeout=30000)


async def main():
    async with async_playwright() as p:
        engine = os.environ.get('BROWSER', 'chromium')
        kw = {}
        if engine == 'chromium' and os.environ.get('CHROME'):
            kw['executable_path'] = os.environ['CHROME']
        browser = await getattr(p, engine).launch(**kw)
        ctx = await browser.new_context(viewport={'width': 1440, 'height': 1000}, accept_downloads=True)
        pg = await ctx.new_page()
        errors, requests = [], []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        pg.on('request', lambda r: requests.append(r.url))

        # W01 the mode opens from the URL and keeps the other modes
        await pg.goto(BASE + '?sample=pico-ice&lang=en&motion=off&mode=workspace')
        await ready(pg)
        tabs = await pg.locator('#workspace [role="tab"]').all_inner_texts()
        check('W01 workspace opens from the address with its sections', await pg.get_attribute('[data-mode="workspace"]', 'aria-pressed') == 'true' and len(tabs) >= 4 and await pg.is_hidden('.layout'), str(tabs))
        check('W01 the other modes are still offered', all([await pg.is_visible(f'[data-mode="{m}"]') for m in ['immersive', 'engineering', 'exhibition', 'studio']]))

        # W02 Explore shows facts with classes and switches to an existing experience
        # (the workspace now opens on Intelligence → Overview; Explore is one click away)
        await pg.click('#wsTab-explore'); await ready(pg)
        facts = await pg.inner_text('#wsPanel')
        check('W02 Explore states facts read from the file with their class', '97' in facts and 'extracted' in facts and 'measured' in facts and 'not in a board file' in facts.lower())
        await pg.click('#wsMode-studio')
        await pg.wait_for_selector('#studio:not([hidden])')
        check('W02 Explore hands over to the studio', await pg.get_attribute('[data-mode="studio"]', 'aria-pressed') == 'true' and await pg.is_hidden('#workspace'))
        await pg.click('[data-mode="workspace"]'); await ready(pg)

        # W03 Understand lists every net with measured and estimated figures apart
        await pg.click('#wsTab-understand'); await pg.wait_for_selector('#wsNets tbody tr')
        n_nets = await pg.locator('#wsNets tbody tr').count()
        heads = await pg.locator('#wsNets thead th').all_inner_texts()
        check('W03 Understand lists the nets with the class of every column', n_nets == 97 and 'measured' in heads[2] and 'estimate' in heads[4], f'{n_nets} {heads}')
        await pg.fill('#wsFilter', 'ICE_SCK')
        check('W03 filtering narrows both lists', await pg.locator('#wsNets tbody tr').count() == 1 and await pg.inner_text('#wsNets tbody tr td:nth-child(4)') == 'joins every pad')

        # W04 Compare: bundled second revision, then a local file added as a third candidate
        await pg.click('#wsTab-compare'); await pg.wait_for_selector('#wsCands')
        check('W04 one board alone asks for another', await pg.is_visible('#wsCmpNeed'))
        before = len(requests)
        await pg.click('#wsCmpBundled'); await pg.wait_for_selector('#wsCmpFigures')
        rows = await pg.locator('#wsCmpFigures tbody tr').count()
        classes = await pg.locator('#wsCmpFigures tbody tr td:nth-child(2)').all_inner_texts()
        check('W04 the candidate table classes every figure', rows >= 20 and set(classes) == {'extracted', 'measured', 'estimate'}, str(set(classes)))
        comp = await pg.inner_text('[data-diff="A-B"] [data-part="components"]')
        check('W04 the component diff of the two revisions', comp.startswith('96 paired') and '1 removed' in comp, comp)
        check('W04 the overlay is drawn from the files', await pg.locator('#wsOverlay svg .ov-before').count() == 1 and await pg.locator('#wsOverlay svg .ov-after').count() == 1)
        await pg.set_input_files('#wsCmpFile', [str(FX / 'rev-a.kicad_pcb')])
        await pg.wait_for_selector('#wsCands li:nth-child(3)')
        check('W04 a third candidate from a local file', await pg.locator('#wsCmpFigures thead th').count() == 5 and await pg.locator('[data-diff="A-C"]').count() == 1)
        local_reqs = [u for u in requests[before:] if not u.startswith(BASE)]
        check('W04 nothing leaves the page when candidates are added', local_reqs == [], str(local_reqs))

        # W05 baseline change and exports
        await pg.check('#wsCands li:nth-child(2) input[type="radio"]'); await pg.wait_for_selector('[data-diff="B-A"]')
        check('W05 another baseline compares the others with it', await pg.locator('[data-diff="B-A"]').count() == 1 and await pg.locator('[data-diff="B-C"]').count() == 1)
        name, data = await grab(pg, '#wsCmpJson')
        doc = json.loads(data)
        check('W05 comparison.json download', name.endswith('comparison.json') and doc['comparison_version'] == '0.1' and doc['baseline'] == 'B' and len(doc['candidates']) == 3 and all(len(c['source']['sha256']) == 64 for c in doc['candidates']))
        name, data = await grab(pg, '#wsCmpMd')
        check('W05 COMPARISON.md download', name.endswith('COMPARISON.md') and data.decode().startswith('# Hardware review:'))
        name, data = await grab(pg, '#wsCmpSvg')
        check('W05 overlay SVG download', name.endswith('.svg') and b'<svg' in data[:200])
        await pg.click('#wsCands li:nth-child(3) button')
        await pg.wait_for_function("document.querySelectorAll('#wsCands li').length === 2")
        check('W05 a candidate can be removed', await pg.locator('#wsCmpFigures thead th').count() == 4)

        # W06 Passport section
        await pg.click('#wsTab-passport'); await pg.wait_for_selector('#wsPpJson', state='attached')
        pp = json.loads(await pg.text_content('#wsPpJson'))
        check('W06 Passport shows the versioned facts file', pp['passport_version'] in ('0.2', '0.3') and pp['components']['count'] == 97)

        # W07 keyboard and language
        await pg.focus('#wsTab-passport'); await pg.keyboard.press('ArrowUp'); await ready(pg)
        check('W07 arrow keys move between sections', await pg.get_attribute('#workspace', 'data-tab') != 'passport' and 'tab=' in pg.url)
        await pg.click('#lang'); await ready(pg)
        check('W07 Korean labels', '탐색' in await pg.inner_text('#workspace nav'))
        await pg.click('#lang'); await ready(pg)

        # W08 phone width
        await pg.set_viewport_size({'width': 360, 'height': 740})
        for tab in ['explore', 'understand', 'compare', 'passport']:
            await pg.click(f'#wsTab-{tab}'); await ready(pg)
            ov = await pg.evaluate('document.documentElement.scrollWidth - window.innerWidth')
            check(f'W08 {tab} fits a 360 px screen', ov <= 0, str(ov))
        await pg.set_viewport_size({'width': 1440, 'height': 1000})

        # W09 leaving the board closes the workspace; other modes are unchanged
        await pg.click('[data-mode="engineering"]')
        check('W09 Engineering mode is unchanged', await pg.is_visible('.layout') and await pg.is_hidden('#workspace') and 'tab=' not in pg.url)
        await pg.click('#back')
        check('W09 a new board closes the workspace', await pg.is_hidden('#board') and await pg.is_hidden('#workspace'))

        # W11 Intent on a local board: requirements checked, results classed, exports
        await pg.goto(BASE + '?lang=en&motion=off')
        await pg.set_input_files('#file', [str(FX / 'wired-board.kicad_pcb')])
        await pg.wait_for_selector('#board:not([hidden])')
        await pg.click('[data-mode="workspace"]'); await ready(pg)
        await pg.click('#wsTab-intent'); await ready(pg)
        check('W11 Intent explains how to start', await pg.is_visible('#wsIntNone') and 'kept apart' in await pg.inner_text('.ws-lede'))
        name, data = await grab(pg, '#wsIntTemplate')
        tpl = json.loads(data)
        check('W11 a starting design-intent.json for this board', name.endswith('design-intent.json') and tpl['intent_version'] == '0.1' and len(tpl['board']['sha256'] or '') == 64)
        await pg.set_input_files('#wsIntentFile', [str(FX / 'wired-intent.json')])
        await pg.wait_for_selector('#wsIntTable')
        counts = await pg.inner_text('#wsIntCounts')
        check('W11 requirements checked against the board', '17 pass, 3 fail, 3 unknown' in counts, counts)
        check('W11 no empty value is printed as text', 'null' not in await pg.inner_text('#wsPanel') and 'undefined' not in await pg.inner_text('#wsPanel'))
        check('W11 a failed check shows its measured evidence', await pg.get_attribute('[data-check="decoupling"]', 'data-status') == 'fail' and 'measured' in await pg.inner_text('[data-check="decoupling"]'))
        check('W11 a part-number check without schematic is unknown', await pg.get_attribute('[data-check="pn"]', 'data-status') == 'unknown')
        name, data = await grab(pg, '#wsIntJson')
        check('W11 intent-report.json download', json.loads(data)['intent_report_version'] == '0.1')

        # W12 Review: preflight, schematic wiring, imported KiCad reports
        await pg.click('#wsTab-review'); await ready(pg)
        check('W12 preflight computed here: twelve checks, none called a DRC', await pg.locator('#wsRvChecks tr').count() == 12 and 'Not a design rule check' in await pg.inner_text('#wsPanel'))
        await pg.set_input_files('#wsSchFile', [str(FX / 'wired-root.kicad_sch'), str(FX / 'wired-child.kicad_sch')])
        await pg.wait_for_selector('#wsRvWiring')
        check('W12 schematic wiring set against the board', '8 the same' in await pg.inner_text('#wsRvWiring'))
        await pg.set_input_files('#wsReportFile', [str(FX / 'wired-drc.json'), str(FX / 'wired-erc.json')])
        await pg.wait_for_selector('[data-report="erc"]')
        drc = await pg.inner_text('[data-report="drc"]')
        check('W12 imported DRC report as KiCad wrote it, linked by uuid', '2 errors' in drc and '4 of 5 items' in drc and 'imported' in drc, drc)
        name, data = await grab(pg, '#wsRvJson')
        rv = json.loads(data)
        check('W12 review.json keeps computed and imported apart', rv['preflight']['class'] == 'computed' and [r['class'] for r in rv['imported_reports']] == ['imported', 'imported'])
        await pg.click('#wsTab-intent'); await ready(pg)
        check('W12 with the schematic, the part-number check is decided', await pg.get_attribute('[data-check="pn"]', 'data-status') == 'fail')
        await pg.set_viewport_size({'width': 360, 'height': 740})
        for tab in ['intent', 'review']:
            await pg.click(f'#wsTab-{tab}'); await ready(pg)
            ov = await pg.evaluate('document.documentElement.scrollWidth - window.innerWidth')
            check(f'W12 {tab} fits a 360 px screen', ov <= 0, str(ov))

        # W13 Connect: context built from everything open, snippets with the real file names, local mode stated
        await pg.set_viewport_size({'width': 1440, 'height': 1000})
        await pg.click('#wsTab-connect'); await ready(pg)
        check('W13 local mode is stated', 'Your files stay on your device' in await pg.inner_text('#wsLocalMode'))
        counts = await pg.inner_text('#wsCnCounts')
        check('W13 the context holds the intent and both reports', '23 requirements' in counts and '2 imported' in counts and '0 interpretations' in counts, counts)
        check('W13 MCP and CLI snippets name the files', 'wired-board.kicad_pcb' in await pg.inner_text('#wsPanel') and '--intent wired-intent.json' in await pg.inner_text('#wsPanel') and '--context' in await pg.inner_text('#wsPanel'))
        name, data = await grab(pg, '#wsCnJson')
        ctxj = json.loads(data)
        check('W13 ai-context.json download', ctxj['context_version'] == '0.1' and ctxj['interpretations'] == [] and any(s['role'] == 'drc-report' for s in ctxj['sources']))
        await pg.set_viewport_size({'width': 360, 'height': 740})
        await pg.click('#wsTab-connect'); await ready(pg)
        ov = await pg.evaluate('document.documentElement.scrollWidth - window.innerWidth')
        check('W13 connect fits a 360 px screen', ov <= 0, str(ov))

        check('W10 no script errors', errors == [], ' | '.join(errors[:3]))
        await ctx.close()
        await browser.close()

    passed = sum(1 for _, ok in results if ok)
    print(f'\n{passed}/{len(results)} checks passed')
    if failures:
        print('FAILED:\n  ' + '\n  '.join(failures))
        sys.exit(1)

asyncio.run(main())
