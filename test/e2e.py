#!/usr/bin/env python3
"""Browser regression and responsive tests for the pcb-readme web app.

Optional developer tool. Needs Python Playwright and a Chromium-based browser:
    pip install playwright && playwright install chromium
    npm start &                      # serves the app on http://localhost:8080
    python3 test/e2e.py http://localhost:8080/
Set CHROME=/path/to/chrome to use an installed browser, or BROWSER=webkit to run on the WebKit engine
(this is Playwright's WebKit build, not Safari on a Mac or an iPhone).
No network is needed: requests to GitHub are answered by the test itself.
"""
import asyncio, io, json, os, struct, sys, zipfile
from pathlib import Path
from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8080/'
ROOT = Path(__file__).resolve().parent.parent
SAMPLE = (ROOT / 'examples/pico-ice/pico-ice.kicad_pcb').read_bytes()
SRC = 'https://github.com/example-owner/example-repo/blob/main/board.kicad_pcb'
RAW = 'https://raw.githubusercontent.com/example-owner/example-repo/main/board.kicad_pcb'
WIDTHS = [(360, 740), (390, 844), (768, 1024), (1280, 900)]
results, failures = [], []


def check(name, ok, detail=''):
    results.append((name, bool(ok)))
    if not ok:
        failures.append(f'{name} {detail}')
    print(('PASS ' if ok else 'FAIL ') + name + (f'  [{detail}]' if detail and not ok else ''))


def png_size(data):
    return struct.unpack('>II', data[16:24])


async def overflow(pg):
    return await pg.evaluate('document.documentElement.scrollWidth - window.innerWidth')


async def grab(pg, selector):
    async with pg.expect_download() as d:
        await pg.click(selector)
    dl = await d.value
    return dl.suggested_filename, Path(await dl.path()).read_bytes()


async def main():
    async with async_playwright() as p:
        engine = os.environ.get('BROWSER', 'chromium')   # chromium | webkit | firefox
        kw = {'args': ['--no-sandbox']} if engine == 'chromium' else {}
        if engine == 'chromium' and os.environ.get('CHROME'):
            kw['executable_path'] = os.environ['CHROME']
        browser = await getattr(p, engine).launch(**kw)
        print(f'engine: {engine} {browser.version}')
        errors = []

        # ---- A. responsive: landing and board page at four widths, both languages
        for w, h in WIDTHS:
            for lang in ('en', 'ko'):
                ctx = await browser.new_context(viewport={'width': w, 'height': h})
                pg = await ctx.new_page()
                pg.on('pageerror', lambda e: errors.append(str(e)))
                await pg.goto(f'{BASE}?lang={lang}')
                await pg.wait_for_selector('.card')
                tag = f'{w}px {lang}'
                check(f'landing has no horizontal overflow at {tag}', await overflow(pg) <= 0, str(await overflow(pg)))
                if lang == 'en':
                    check(f'gallery shows six boards at {tag}', await pg.locator('.card').count() == 6)
                    check(f'every gallery board shows its repository and licence at {tag}', await pg.locator('.card .lic a').count() == 12)
                    check(f'status section separates works-today from roadmap at {tag}', await pg.locator('#worksList li').count() >= 6 and await pg.locator('#roadList li').count() >= 4)
                await pg.locator('.card[data-id="pico-ice"] .cardopen').click()
                await pg.wait_for_selector('#stage svg')
                check(f'board page has no horizontal overflow at {tag}', await overflow(pg) <= 0, str(await overflow(pg)))
                if lang == 'en':
                    check(f'board view, stats and BOM render at {tag}', await pg.locator('.stat').count() == 9 and await pg.locator('#bom tbody tr').count() > 10)
                    box = await pg.locator('#stage').bounding_box()
                    check(f'board viewer fits the screen width at {tag}', box['width'] <= w and box['width'] > w * 0.5)
                await ctx.close()

        # ---- B. regression of existing features, desktop
        ctx = await browser.new_context(viewport={'width': 1280, 'height': 900}, accept_downloads=True)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        await pg.goto(f'{BASE}?sample=pico-ice&vs=1&lang=en')
        await pg.wait_for_selector('#cmp tbody tr')
        check('sample opens from a share link with the comparison table', await pg.locator('#cmp tbody tr').count() == 6)
        check('summary sentence states the computed facts', '189 vias' in await pg.inner_text('#summary'))
        check('source line shows repository and licence', 'tinyvision-ai-inc/pico-ice' in await pg.inner_text('#source') and 'MIT' in await pg.inner_text('#source'))
        vb0 = await pg.get_attribute('#stage svg', 'viewBox')
        await pg.mouse.move(400, 500); await pg.mouse.wheel(0, -500); await pg.wait_for_timeout(150)
        check('wheel zoom changes the view', await pg.get_attribute('#stage svg', 'viewBox') != vb0)
        await pg.click('#fit')
        check('fit restores the view', await pg.get_attribute('#stage svg', 'viewBox') == vb0)
        await pg.click('[data-side="B"]')
        check('back side renders mirrored', 'side-B' in await pg.get_attribute('#stage svg', 'class'))
        await pg.click('[data-theme="layers"]')
        check('layers theme applies', 'theme-layers' in await pg.get_attribute('#stage svg', 'class'))
        await pg.click('[data-side="F"]'); await pg.click('[data-theme="real"]')
        await pg.locator('#layers input').nth(0).uncheck()
        check('layer toggle hides front copper', await pg.evaluate("document.querySelector('g.lay[data-layer=\"F.Cu\"]').style.display") == 'none')
        await pg.locator('#layers input').nth(0).check()
        await pg.locator('.hit[data-ref="U6"]').first.hover(force=True)
        check('hovering a part shows what it is', 'U6' in await pg.inner_text('#tip'))
        await pg.click('[data-ab="B"]'); await pg.click('[data-ab="A"]')
        check('A/B switch keeps the board view', await pg.locator('#stage svg').count() == 1)
        name, data = await grab(pg, '#dlSvg')
        check('board.svg downloads', name == 'board.svg' and data.startswith(b'<svg'))
        name, data = await grab(pg, '#dlCard')
        check('link-preview card downloads at 2400x1260', png_size(data) == (2400, 1260), str(png_size(data)))
        name, data = await grab(pg, '#dlBom')
        check('BOM.csv downloads', data.startswith(b'Qty,Value,Package,References'))

        # ---- C. hardware passport, exports, cards, consent
        await pg.wait_for_function("document.querySelector('#previewSel') && true")
        name, data = await grab(pg, '[data-export="hardware.json"]')
        hw = json.loads(data)
        check('hardware.json downloads and parses', name == 'hardware.json' and hw['passport_version'] == '0.1')
        check('hardware.json holds components, nets, layers, vias and source', hw['components']['count'] == 97 and hw['vias']['count'] == 189 and len(hw['board']['layers']) == 4 and len(hw['nets']['items']) > 50 and hw['source']['repository'].endswith('tinyvision-ai-inc/pico-ice'))
        check('hardware.json records the file hash', isinstance(hw['source']['sha256'], str) and len(hw['source']['sha256']) == 64)
        check('licence comes from the repository', hw['source']['license']['name'] == 'MIT')
        check('both consents default to not granted', hw['consent'] == {**hw['consent'], 'public_listing': 'not_granted', 'ai_training': 'not_granted'})
        await pg.check('#cTrain')
        _, data = await grab(pg, '[data-export="hardware.json"]')
        hw2 = json.loads(data)
        check('AI-training consent is recorded on its own', hw2['consent']['ai_training'] == 'granted' and hw2['consent']['public_listing'] == 'not_granted')
        await pg.uncheck('#cTrain'); await pg.check('#cPublic')
        _, data = await grab(pg, '[data-export="HARDWARE.md"]')
        md = data.decode()
        check('public-listing consent is recorded on its own', 'public gallery | granted' in md and 'AI training | not granted' in md)
        check('consent area says nothing is sent', 'Nothing is sent' in await pg.inner_text('.consent'))
        await pg.uncheck('#cPublic')
        _, data = await grab(pg, '[data-export="AGENTS.md"]')
        check('AGENTS.md tells agents not to infer', b'Do not infer circuit function' in data and b'What you cannot know' in data)
        _, data = await grab(pg, '[data-export="README.md"]')
        check('README.md links the passport files', b'[hardware.json](hardware.json)' in data and b'# pico-ice' in data)
        _, data = await grab(pg, '[data-export="BOM.csv"]')
        check('BOM.csv export works from the passport section', data.startswith(b'Qty,'))
        _, data = await grab(pg, '#dlZip')
        names = sorted(zipfile.ZipFile(io.BytesIO(data)).namelist())
        check('zip holds all six files and passes its CRC check', names == sorted(['hardware.json', 'HARDWARE.md', 'AGENTS.md', 'README.md', 'BOM.csv', 'board.svg']) and zipfile.ZipFile(io.BytesIO(data)).testzip() is None, str(names))
        for preset, size in {'github': (1280, 640), 'x': (2400, 1350), 'linkedin': (2400, 1254), 'threads': (2160, 2700)}.items():
            name, data = await grab(pg, f'[data-card="{preset}"]')
            check(f'{preset} card has the right pixel size', png_size(data) == size and data[:4] == b'\x89PNG', str(png_size(data)))
        await pg.select_option('#previewSel', 'AGENTS.md')
        check('file preview switches between exports', '# AGENTS.md' in await pg.text_content('#readme'))
        check('no page errors during regular use', not errors, '; '.join(errors[:3]))
        await ctx.close()

        # ---- D. external loading: failure message, retry, licence lookup
        ctx = await browser.new_context(viewport={'width': 390, 'height': 844})
        pg = await ctx.new_page()
        state = {'fail': True, 'license': 200}

        async def raw(route):
            if state['fail']:
                await route.abort()
            else:
                await route.fulfill(status=200, body=SAMPLE, headers={'access-control-allow-origin': '*', 'content-type': 'text/plain'})

        async def api(route):
            if state['license'] == 200:
                await route.fulfill(status=200, body=json.dumps({'license': {'spdx_id': 'CERN-OHL-P-2.0'}, 'html_url': 'https://github.com/example-owner/example-repo/blob/main/LICENSE'}), headers={'access-control-allow-origin': '*', 'content-type': 'application/json'})
            else:
                await route.fulfill(status=404, body='{}', headers={'access-control-allow-origin': '*'})

        await pg.route('https://raw.githubusercontent.com/**', raw)
        await pg.route('https://api.github.com/**', api)
        await pg.goto(f'{BASE}?lang=en&src={SRC}')
        await pg.wait_for_selector('#error:not([hidden])')
        check('a failed GitHub load shows an error with the reason', 'could not be loaded' in await pg.inner_text('#errTitle') and RAW in await pg.inner_text('#errDetail'))
        check('error panel offers retry and a fallback', await pg.is_visible('#retry') and await pg.is_visible('#errSample'))
        check('error panel fits a phone screen', await overflow(pg) <= 0)
        await pg.click('#retry')
        await pg.wait_for_selector('#error:not([hidden])')
        check('retry that fails again keeps the error visible', await pg.is_visible('#retry'))
        state['fail'] = False
        await pg.click('#retry')
        await pg.wait_for_selector('#stage svg')
        check('retry loads the board once the request succeeds', await pg.is_hidden('#error') and await pg.locator('.stat').count() == 9)
        check('licence is taken from GitHub for an arbitrary repository', 'CERN-OHL-P-2.0' in await pg.inner_text('#source'))
        state['license'] = 404
        await pg.goto(f'{BASE}?lang=en&src={SRC}')
        await pg.wait_for_selector('#stage svg')
        check('a repository without a licence is reported as not declared', 'not declared' in await pg.inner_text('#source'))
        await pg.click('#back')
        await pg.unroute('https://raw.githubusercontent.com/**')
        await pg.route('https://raw.githubusercontent.com/**', lambda r: r.fulfill(status=404, body='Not Found', headers={'access-control-allow-origin': '*'}))
        await pg.fill('#url', SRC); await pg.click('#urlform button')
        await pg.wait_for_selector('#error:not([hidden])')
        check('a 404 explains that the file was not found', '404' in await pg.inner_text('#errDetail'))
        await pg.click('#errSample')
        await pg.wait_for_selector('#stage svg')
        check('fallback opens the bundled sample', await pg.input_value('#title') == 'pico-ice')
        await ctx.close()
        # A visitor can try a board, search its BOM and reuse its public viewer.
        ctx = await browser.new_context(permissions=['clipboard-read', 'clipboard-write'] if engine == 'chromium' else [])
        pg = await ctx.new_page()
        await pg.goto(f'{BASE}?lang=ko')
        await pg.click('#demo')
        await pg.wait_for_selector('#stage svg')
        await pg.fill('#partSearch', 'QFN')
        check('filter matches footprint packages', await pg.locator('#bom tbody tr:visible').count() == 2)
        await pg.fill('#partSearch', 'missing-xyz')
        check('empty search explains the result', await pg.is_visible('#noParts'))
        await pg.fill('#partSearch', '')
        check('clearing filter restores all groups', await pg.locator('#bom tbody tr:visible').count() == 33)
        snippet = await pg.inner_text('#embedCode')
        check('public badge links directly to this board in Korean', 'assets/view-pcb.svg' in snippet and '?sample=pico-ice&lang=ko' in snippet)
        if engine == 'chromium':
            await pg.click('#copyBadge')
            check('copy button writes reusable Markdown', await pg.evaluate('navigator.clipboard.readText()') == snippet)
        await pg.click('#back')
        await pg.set_input_files('#file', str(ROOT / 'examples/pico-ice/pico-ice.kicad_pcb'))
        await pg.wait_for_selector('#stage svg')
        check('local file has exports and no public badge', await pg.is_hidden('#embed') and await pg.is_visible('#dlZip'))
        await ctx.close()
        await browser.close()

    passed = sum(1 for _, ok in results if ok)
    print(f'\n{passed}/{len(results)} checks passed')
    if failures:
        print('FAILED:\n  ' + '\n  '.join(failures))
        sys.exit(1)

asyncio.run(main())
