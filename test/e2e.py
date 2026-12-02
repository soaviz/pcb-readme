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
    # Chrome silently drops a download when more than ten start in under a second from one page (measured:
    # the eleventh of a burst never begins; with 300 ms between them none is dropped). A person cannot click
    # that fast, so the harness paces itself instead of tripping the browser's limit.
    await pg.wait_for_timeout(300)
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
        check('hardware.json downloads and parses', name == 'hardware.json' and hw['passport_version'] == '0.2')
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

        # ---- E. immersive experience: landing, awakening, focus, net pulse, layer stack, exhibition, identity card
        ctx = await browser.new_context(viewport={'width': 1280, 'height': 900}, accept_downloads=True)
        pg = await ctx.new_page()
        errors2 = []
        pg.on('pageerror', lambda e: errors2.append(str(e)))
        pg.on('console', lambda m: errors2.append(m.text) if m.type == 'error' else None)
        vbw = "Number(document.querySelector('#stage svg').getAttribute('viewBox').split(' ')[2])"
        await pg.goto(f'{BASE}?lang=en&motion=full')
        check('landing headline and subheading are shown', 'Hardware, decoded.' in await pg.inner_text('#hero h1') and 'evidence-linked context for humans and AI agents' in await pg.inner_text('#hero .subhead'))
        # exploded hero board: scroll takes the board apart, scrolling back assembles it exactly
        await pg.wait_for_selector('#hero.hero-ready')
        plane = "(i) => document.querySelector(`#heroBoard .hplane[data-i=\"${i}\"]`).getAttribute('transform')"
        t_top0, t_bot0, vb0 = await pg.evaluate(plane, 0), await pg.evaluate(plane, 3), await pg.get_attribute('#heroBoard svg', 'viewBox')
        check('hero board starts fully assembled', await pg.get_attribute('#heroBoard', 'data-progress') == '0.00' and t_top0 == t_bot0 and await pg.get_attribute('#hero', 'data-explode') == 'none')
        check('hero has one block per front-side component of the bundled board', await pg.locator('#heroBoard .hblock').count() == 67 and await pg.locator('#heroBoard .hplane').count() == 4)
        await pg.mouse.move(900, 450)
        for _ in range(6):
            await pg.mouse.wheel(0, 260)
        await pg.wait_for_function("Number(document.querySelector('#heroBoard').dataset.progress) > 0.5")
        # mouse.wheel returns before the browser has scrolled. Let every queued wheel land before the script
        # sets a scroll position itself, or a late one moves the page after the jump (seen once in 70 runs).
        await pg.evaluate("() => new Promise((done) => { let last = scrollY, same = 0; const t = setInterval(() => { if (scrollY === last) { if (++same >= 4) { clearInterval(t); done(); } } else { last = scrollY; same = 0; } }, 100); })")
        check('wheel down takes the board apart: layers separate and labels appear', await pg.evaluate(plane, 0) != await pg.evaluate(plane, 3) and await pg.get_attribute('#hero', 'data-explode') in ('mid', 'far') and await pg.evaluate("getComputedStyle(document.querySelector('.herolabels li')).opacity") != '0')
        check('the actions stay usable while the board is apart', await pg.is_visible('#explore') and await pg.is_visible('#drop') and await pg.evaluate("document.elementFromPoint(...(() => { const r = document.querySelector('#explore').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()).id") == 'explore')
        await pg.evaluate("scrollTo(0, document.querySelector('#hero').offsetHeight)")
        await pg.wait_for_function("document.querySelector('#heroBoard').dataset.progress === '1.00'")
        check('at the end of the hero the board is fully apart and the page scrolls on', await pg.get_attribute('#hero', 'data-explode') == 'far' and await pg.evaluate('scrollY') > 500)
        await pg.evaluate("scrollTo(0, 0)")
        await pg.wait_for_function("document.querySelector('#heroBoard').dataset.progress === '0.00'")
        check('wheel up puts every layer back exactly where it was', await pg.evaluate(plane, 0) == t_top0 and await pg.evaluate(plane, 3) == t_bot0 and await pg.get_attribute('#heroBoard svg', 'viewBox') == vb0)
        await pg.evaluate("const r = document.querySelector('#heroRange'); r.focus(); r.value = '80'; r.dispatchEvent(new Event('input', { bubbles: true }))")
        await pg.wait_for_function("Math.abs(Number(document.querySelector('#heroBoard').dataset.progress) - 0.8) < 0.03")
        check('the slider drives the same explode value', await pg.get_attribute('#heroToggle', 'aria-pressed') == 'true')
        await pg.click('#heroReset')
        await pg.wait_for_function("scrollY === 0 && document.querySelector('#heroBoard').dataset.progress === '0.00'", timeout=8000)
        check('reset view assembles the board', await pg.evaluate('scrollY') < 5)
        check('after a smooth scroll back, every layer is exactly where it started', await pg.evaluate(plane, 0) == t_top0 and await pg.evaluate(plane, 3) == t_bot0 and await pg.get_attribute('#heroBoard svg', 'viewBox') == vb0)
        check('four primary actions are visible at once', all([await pg.is_visible(x) for x in ('#drop', '#explore', '#url', '#hero a[href*="github.com/soaviz/pcb-readme"]')]))
        await pg.set_input_files('#file', {'name': 'mine.kicad_pcb', 'mimeType': 'text/plain', 'buffer': SAMPLE})
        await pg.wait_for_selector('#stage svg')
        check('a file can be uploaded while the entrance animation is still running', 'Local file' in await pg.inner_text('#source') and await pg.locator('.stat').count() == 9)
        await pg.click('#back')
        # a licence the designer wrote in the board file is shown and exported with its origin
        await pg.set_input_files('#file', {'name': 'lic.kicad_pcb', 'mimeType': 'text/plain', 'buffer': (ROOT / 'test/fixtures/licence-vars.kicad_pcb').read_bytes()})
        await pg.wait_for_selector('#stage svg')
        lic_json = json.loads((await grab(pg, '[data-export="hardware.json"]'))[1])
        check('a licence written in the board file is shown and exported with where it was read',
              'Licensed under the CERN-OHL-P v2' in await pg.inner_text('#source') and await pg.input_value('#title') == 'Variable Board'
              and lic_json['source']['license']['stated_by'] == 'designer in the board file (board text variable "LICENSE")' and lic_json['source']['license_in_file']['text'] == 'Licensed under the CERN-OHL-P v2',
              json.dumps(lic_json['source'].get('license')))
        # schematic files are optional; when given, their fields reach the passport and the page says what was read
        fxb = lambda n: (ROOT / 'test/fixtures' / n).read_bytes()
        await pg.click('#back')
        await pg.set_input_files('#file', {'name': 'sch-board.kicad_pcb', 'mimeType': 'text/plain', 'buffer': fxb('sch-board.kicad_pcb')})
        await pg.wait_for_selector('#stage svg')
        plain = json.loads((await grab(pg, '[data-export="hardware.json"]'))[1])
        await pg.set_input_files('#schFile', [{'name': n, 'mimeType': 'text/plain', 'buffer': fxb(n)} for n in ('sch-root.kicad_sch', 'sch-child.kicad_sch')])
        await pg.wait_for_selector('#schInfo.on')
        info = await pg.inner_text('#schInfo')
        withsch = json.loads((await grab(pg, '[data-export="hardware.json"]'))[1])
        hmd = (await grab(pg, '[data-export="HARDWARE.md"]'))[1].decode()
        r1 = next(c for c in withsch['schematic']['components']['items'] if c['ref'] == 'R1')
        check('schematic files add sheets, fields and part numbers to the passport, with the field name',
              plain['schematic'] is None and withsch['schematic']['components']['count'] == 6 and r1['mpn'] == {'value': 'RC0402FR-0710KL', 'field': 'MPN'}
              and [s['name'] for s in withsch['schematic']['sheets']] == ['(root)', 'Channel A', 'Channel B', 'Power']
              and withsch['schematic']['cross_check']['on_board_not_in_schematic'] == ['J1'] and len(withsch['schematic']['files'][0]['sha256']) == 64 and '## Schematic' in hmd, info)
        check('the page states what the schematic added and what it did not read', '2 files, 6 components, 5 with a part number' in info and 'not-given.kicad_sch' in info and 'Wiring in the schematic is not read' in info, info)
        await pg.click('#schClear')
        again = json.loads((await grab(pg, '[data-export="hardware.json"]'))[1])
        check('removing the schematic restores the board-only passport', again['schematic'] is None and await pg.is_hidden('#schClear') and 'Optional' in await pg.inner_text('#schInfo'))
        await pg.click('#back')
        await pg.wait_for_selector('#heroBoard.awake svg .trk', state='attached')
        check('hero draws the real geometry of the bundled board', await pg.locator('#heroBoard svg .trk').count() > 10 and await pg.locator('#heroBoard svg .pad').count() > 300)
        check('hero credits the board, its authors and its licence', 'pico-ice' in await pg.inner_text('#heroPlate') and 'MIT' in await pg.inner_text('#heroPlate'))
        await pg.click('#explore')
        await pg.wait_for_selector('#stage svg')
        check('explore opens the bundled board in immersive mode', await pg.input_value('#title') == 'pico-ice' and await pg.locator('#board.mode-immersive').count() == 1)
        check('circuit awakening runs on open', await pg.get_attribute('#stage', 'data-awake') == 'running' and 'awaken' in await pg.get_attribute('#stage svg', 'class'))
        home = await pg.get_attribute('#stage svg', 'viewBox')
        await pg.mouse.move(640, 520); await pg.mouse.wheel(0, -300); await pg.wait_for_timeout(100)
        check('zooming during the awakening works and ends it at once', await pg.get_attribute('#stage', 'data-awake') == 'done' and await pg.get_attribute('#stage svg', 'viewBox') != home and 'awaken' not in (await pg.get_attribute('#stage svg', 'class')))
        await pg.click('#fit')
        check('awakening leaves no animation attributes on the drawing', await pg.locator('#stage svg [pathLength]').count() == 0)

        await pg.locator('.hit[data-ref="U6"]').first.click(force=True)
        await pg.wait_for_function(f"{vbw} < 60 && !document.querySelector('#focus').hidden")
        await pg.wait_for_timeout(1100)
        card = await pg.inner_text('#focus')
        check('component focus shows the part as the file describes it', 'U6' in card and 'ICE40UP5K-SG48ITR' in card and '65' in card and 'Front side' in card)
        check('component focus says that function is not in the file', 'not written in a board file' in card)
        check('the camera moves in on the focused component', await pg.evaluate(vbw) < 60 and await pg.locator('#stage .viz .spot').count() == 1)
        check('picking a part does not scroll the page away from the board', await pg.evaluate('scrollY') == 0)
        await pg.locator('#focus .net.more').click()
        await pg.locator('#focus .net[data-net="+3V3"]').click()
        await pg.wait_for_selector('#stage .viz .netpulse .np', state='attached')
        info = await pg.inner_text('#netInfo')
        check('net pulse lights exactly the tracks, vias and pads of the net', await pg.locator('#stage .netpulse .np').count() == 86 and await pg.locator('#stage .netpulse .npv').count() == 23 and await pg.locator('#stage .netpulse .npp').count() == 46, info)
        check('net pulse states its counts and that it is not a simulation', '86 track segments' in info and '23 vias' in info and 'not an electrical simulation' in info)
        pulse = await pg.evaluate('''() => { const g = document.querySelector('#stage .netpulse'); const t0 = (e) => parseFloat(e.style.getPropertyValue('--t0')) || 0;
            const runs = [...g.querySelectorAll('.np .run')], pads = [...g.querySelectorAll('.npp')];
            return { mode: g.dataset.mode, total: Number(g.dataset.total), speed: Number(g.dataset.speed), runs: runs.length, unit: runs.every((r) => r.getAttribute('pathLength') === '1'),
              src: pads.filter((p) => p.classList.contains('src')).map(t0), last: Math.max(...pads.map(t0)), off: g.querySelectorAll('.off').length } }''')
        check('net pulse runs light along the drawn tracks, timed by distance at one speed', pulse['mode'] == 'trace' and pulse['runs'] >= 86 and pulse['unit'] and pulse['off'] == 0 and pulse['src'] and max(pulse['src']) == 0 and 0 < pulse['last'] <= pulse['total'] / pulse['speed'] * 1000 + 1, json.dumps(pulse))
        check('net pulse says it shows connectivity, not current', await pg.inner_text('#readout') == 'Connectivity, not current direction or magnitude')
        await pg.wait_for_function('''() => { const g = document.querySelector('#stage .netpulse'); return g && [...g.querySelectorAll('.np .run')].every((r) => parseFloat(getComputedStyle(r).strokeDashoffset) < 0.001)
            && [...g.querySelectorAll('.npp, .npv')].every((e) => getComputedStyle(e).opacity === '1') && [...g.querySelectorAll('clipPath circle')].every((c) => Number(c.getAttribute('r')) > 0) }''', timeout=8000)
        check('when the light has run its course every track, via and pad of the net is lit', True)
        await pg.focus('#stage')
        await pg.keyboard.press('.')
        await pg.wait_for_function("document.querySelector('#stage').dataset.focus !== 'U6'")
        nxt = await pg.get_attribute('#stage', 'data-focus')
        check('period key steps to the next component', nxt and nxt != 'U6' and nxt in await pg.inner_text('#focus .fref') and await pg.locator('#stage .netpulse').count() == 0, str(nxt))
        await pg.keyboard.press(',')
        check('comma key steps back', await pg.get_attribute('#stage', 'data-focus') == 'U6')
        await pg.keyboard.press('Escape')
        await pg.wait_for_function(f"document.querySelector('#stage svg').getAttribute('viewBox') === '{home}'", timeout=5000)
        check('escape releases the focus and the camera returns home', await pg.is_hidden('#focus') and await pg.locator('#stage .viz .spot').count() == 0)

        await pg.click('#explode')
        await pg.wait_for_selector('#exploded .explane')
        legend = await pg.inner_text('#exploded .exlegend')
        check('layer stack shows one plane per copper layer in file order', await pg.locator('#exploded .explane').count() == 4 and [await x.inner_text() for x in await pg.locator('#exploded .exlayer b').all()] == ['F.Cu', 'In1.Cu', 'In2.Cu', 'B.Cu'])
        check('layer stack labels carry the measured totals', '787 track segments' in legend and '618 track segments' in legend and 'exaggerated' in await pg.inner_text('#exploded'))
        await pg.wait_for_function("Number(document.querySelector('#exGap').value) > 50")
        await pg.focus('.exscene'); rz = await pg.evaluate("getComputedStyle(document.querySelector('.exstack')).getPropertyValue('--rz')")
        await pg.keyboard.press('ArrowRight')
        check('layer stack turns with the keyboard', await pg.evaluate("getComputedStyle(document.querySelector('.exstack')).getPropertyValue('--rz')") != rz)
        await pg.locator('#exploded .exlayer').nth(2).click()
        check('choosing a layer isolates it', await pg.locator('#exploded .explane.dim').count() == 3)
        await pg.click('#explode')
        check('closing the layer stack restores the viewer', await pg.is_visible('#stage') and await pg.is_hidden('#exploded') and await pg.locator('#stage svg').count() == 1)

        await pg.click('[data-mode="exhibition"]')
        await pg.wait_for_selector('#exhibit:not([hidden])')
        check('exhibition opens with the board title and its source', await pg.inner_text('#exTitle') == 'pico-ice' and 'tinyvision-ai-inc/pico-ice' in await pg.inner_text('#exSub'))
        check('exhibition sound is off by default', await pg.get_attribute('#exSound', 'aria-pressed') == 'false' and 'off' in await pg.inner_text('#exSound'))
        check('exhibition has play, pause, restart and exit controls', all([await pg.is_visible(x) for x in ('#exPlay', '#exRestart', '#exExit', '#exPrev', '#exNext')]) and await pg.inner_text('#exPlay') == 'Pause')
        await pg.click('#exNext')
        check('exhibition shows verified metadata in sequence', await pg.inner_text('#exTitle') == '22.9 × 61 mm' and await pg.inner_text('#exCount') == '2 / 9')
        await pg.click('#exPlay')
        check('exhibition pauses', await pg.inner_text('#exPlay') == 'Play' and await pg.get_attribute('#exhibit', 'data-playing') == 'false')
        await pg.click('#exNext'); await pg.click('#exNext'); await pg.click('#exNext')
        await pg.wait_for_function("document.querySelector('#exTitle').textContent === 'U3'")
        await pg.wait_for_function("Number(document.querySelector('#exStage svg').getAttribute('viewBox').split(' ')[3]) < 40", timeout=5000)
        check('exhibition camera visits the component with the most pads', '70 pads' in await pg.inner_text('#exSub'))
        await pg.click('#exRestart')
        check('exhibition restarts', await pg.inner_text('#exCount') == '1 / 9')
        await pg.keyboard.press('Escape')
        await pg.wait_for_selector('#exhibit', state='hidden')
        await pg.wait_for_timeout(250)
        check('escape leaves the exhibition and returns to the mode switch', await pg.is_hidden('#exhibit') and await pg.evaluate("document.activeElement.dataset.mode") == 'exhibition' and await pg.get_attribute('[data-mode="immersive"]', 'aria-pressed') == 'true')

        await pg.wait_for_function("document.querySelector('#idCard').naturalWidth === 1012")
        name, data = await grab(pg, '#idPng')
        check('identity card downloads as a PNG at 2024x1276', name == 'pico-ice-identity.png' and png_size(data) == (2024, 1276), str(png_size(data)))
        name, data = await grab(pg, '#idSvg')
        _, hwdata = await grab(pg, '[data-export="hardware.json"]')
        sha = json.loads(hwdata)['source']['sha256']
        check('identity card carries the facts and the file hash from the passport', sha.encode() in data and b'pico-ice' in data and b'2,289.4' in data and b'class="bars"' in data)

        await pg.click('[data-mode="engineering"]')
        check('engineering mode keeps the precise viewer and hides the immersive layer', await pg.locator('#board.mode-engineering').count() == 1 and await pg.is_hidden('#focus') and await pg.is_hidden('#explode') and await pg.is_visible('#layers'))
        await pg.locator('.hit[data-ref="U6"]').first.click(force=True)
        await pg.wait_for_timeout(300)
        check('engineering mode highlights a part without moving the camera', await pg.get_attribute('#stage svg', 'viewBox') == home and await pg.locator('#stage .hit.hl').count() == 1 and await pg.is_hidden('#focus'))
        await pg.goto(f'{BASE}?sample=pico-ice&lang=en&motion=full')
        await pg.wait_for_selector('#stage svg')
        check('the chosen mode is remembered and engineering mode plays no awakening', await pg.locator('#board.mode-engineering').count() == 1 and 'awaken' not in (await pg.get_attribute('#stage svg', 'class')))
        await pg.click('[data-mode="immersive"]')
        check('switching back to immersive wakes the board again', await pg.get_attribute('#stage', 'data-awake') == 'running')
        check('no page errors in the immersive experience', not errors2, '; '.join(errors2[:3]))
        await ctx.close()

        # reduced motion: everything is reachable, nothing animates
        ctx = await browser.new_context(viewport={'width': 1280, 'height': 900}, reduced_motion='reduce')
        pg = await ctx.new_page()
        await pg.goto(f'{BASE}?sample=pico-ice&lang=en')
        await pg.wait_for_selector('#stage svg')
        check('reduced motion skips the awakening', await pg.get_attribute('html', 'data-motion') == 'off' and await pg.get_attribute('#stage', 'data-awake') == 'done' and 'awaken' not in (await pg.get_attribute('#stage svg', 'class')))
        await pg.locator('.hit[data-ref="U6"]').first.click(force=True)
        await pg.wait_for_selector('#focus:not([hidden])')
        check('reduced motion cuts straight to the focused component', await pg.evaluate(vbw) < 60)
        await pg.locator('#focus .net.more').click()
        await pg.locator('#focus .net[data-net="GND"]').click()
        await pg.wait_for_selector('#stage .viz .netpulse .np', state='attached')
        still = await pg.evaluate('''() => { const g = document.querySelector('#stage .netpulse'); const all = [...g.querySelectorAll('.run, .npp, .npv, .npz')];
            return { anim: all.filter((e) => getComputedStyle(e).animationName !== 'none').length, dash: [...g.querySelectorAll('.run')].filter((r) => parseFloat(getComputedStyle(r).strokeDashoffset) > 0.001).length,
              dim: [...g.querySelectorAll('.npp, .npv')].filter((e) => getComputedStyle(e).opacity !== '1').length, zero: [...g.querySelectorAll('clipPath circle')].filter((c) => Number(c.getAttribute('r')) === 0).length, runs: g.querySelectorAll('.run').length } }''')
        check('reduced motion shows the whole net pulse at once, with nothing moving', still['runs'] > 0 and still['anim'] == 0 and still['dash'] == 0 and still['dim'] == 0 and still['zero'] == 0, json.dumps(still))
        await pg.click('[data-mode="exhibition"]')
        await pg.wait_for_selector('#exhibit:not([hidden])')
        check('reduced motion starts the exhibition paused', await pg.inner_text('#exPlay') == 'Play')
        await pg.click('#exExit')
        await pg.click('#back')
        await pg.wait_for_selector('#hero.hero-ready')
        tall = await pg.evaluate("document.querySelector('#hero').offsetHeight <= innerHeight + 2")
        await pg.click('#heroToggle')
        check('reduced motion: the hero is static, and a button takes the board apart at once', tall and await pg.get_attribute('#heroBoard', 'data-progress') == '1.00' and await pg.is_hidden('#heroHint') and await pg.is_hidden('#heroRange'))
        await pg.click('#heroToggle')
        check('reduced motion: the same button assembles it again', await pg.get_attribute('#heroBoard', 'data-progress') == '0.00')
        check('reduced motion shows the hero board without animation', await pg.evaluate("getComputedStyle(document.querySelector('#heroBoard svg')).opacity") == '1' and await pg.evaluate("getComputedStyle(document.querySelector('#heroBoard svg .trk')).animationName") == 'none')
        await ctx.close()

        # phone: immersive overlays stay inside the screen, in Korean
        ctx = await browser.new_context(viewport={'width': 390, 'height': 844}, has_touch=True)
        pg = await ctx.new_page()
        await pg.goto(f'{BASE}?sample=pico-ice&lang=ko&motion=full')
        await pg.wait_for_selector('#stage[data-awake="done"]', timeout=20000)
        check('awakening completes on its own', await pg.locator('#stage svg [pathLength]').count() == 0 and '부품' in await pg.inner_text('#readout'))
        await pg.locator('.hit[data-ref="U6"]').first.click(force=True)
        await pg.wait_for_selector('#focus:not([hidden])')
        check('focus card fits a phone screen', await overflow(pg) <= 0 and '앞면' in await pg.inner_text('#focus'))
        await pg.locator('#focus .net.more').click()
        await pg.locator('#focus .net[data-net="+3V3"]').click()
        await pg.wait_for_selector('#stage .viz .netpulse .np', state='attached')
        check('net pulse note is in Korean and fits a phone screen', await pg.inner_text('#readout') == '연결 표시입니다. 전류의 방향이나 크기가 아닙니다' and await overflow(pg) <= 0)
        await pg.click('#explode')
        await pg.wait_for_selector('#exploded .explane')
        check('layer stack fits a phone screen', await overflow(pg) <= 0)
        await pg.click('#explode')
        await pg.click('[data-mode="exhibition"]')
        await pg.wait_for_selector('#exhibit:not([hidden])')
        bar = await pg.locator('.exbar').bounding_box()
        check('exhibition controls fit a phone screen', await overflow(pg) <= 0 and bar['y'] + bar['height'] <= 844 and await pg.inner_text('#exExit') == '나가기')
        await pg.click('#exExit')
        await pg.click('#back')
        # leaving before a slow fullscreen request resolves must not strand the page behind a hidden fullscreen element
        await pg.evaluate("(() => { const rf = Element.prototype.requestFullscreen; Element.prototype.requestFullscreen = function (...a) { return new Promise((res, rej) => setTimeout(() => rf.apply(this, a).then(res, rej), 400)); }; })()")
        await pg.click('#explore'); await pg.wait_for_selector('[data-mode="exhibition"]'); await pg.wait_for_timeout(600)
        await pg.click('[data-mode="exhibition"]'); await pg.wait_for_selector('#exhibit:not([hidden])'); await pg.click('#exExit'); await pg.wait_for_timeout(900)
        hit = await pg.evaluate("(() => { const r = document.querySelector('#back').getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return [!!document.fullscreenElement, e && e.id]; })()")
        check('a quick exit from the exhibition leaves the page clickable, even when fullscreen arrives late', hit == [False, 'back'], str(hit))
        await pg.click('#back')
        check('Korean landing headline is shown', '해독' in await pg.inner_text('#hero h1') and await overflow(pg) <= 0)
        await pg.wait_for_selector('#hero.hero-ready')
        await pg.evaluate("scrollTo(0, (document.querySelector('#hero').offsetHeight - innerHeight) * 0.6)")
        await pg.wait_for_function("Number(document.querySelector('#heroBoard').dataset.progress) > 0.4")
        box = await pg.locator('#explore').bounding_box()
        check('on a phone, scrolling by touch takes the board apart and the actions stay on screen', box['y'] >= 0 and box['y'] + box['height'] <= 844 and await pg.is_visible('#heroRange') and await overflow(pg) <= 0, str(box))
        await ctx.close()

        # ---- community gallery: nothing is shown while the list is empty; an owner's entry appears as written
        ctx = await browser.new_context(viewport={'width': 1280, 'height': 900})
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(str(e)))
        await pg.goto(BASE + '?lang=en&motion=off')
        await pg.wait_for_selector('#faqSearch')
        check('gallery: with an empty list nothing is shown', await pg.is_hidden('#community') and await pg.locator('#cards .card').count() == 6)
        entry = {'id': 'my-board', 'title': 'My <b>Board</b>', 'owner': 'Example Lab', 'repository': 'https://github.com/me/my-board', 'board': 'https://github.com/me/my-board/blob/main/hw/b.kicad_pcb',
                 'license': {'name': 'CERN-OHL-P v2', 'url': 'https://github.com/me/my-board/blob/main/LICENSE'}, 'consent': {'public_listing': True, 'declared_by': 'me'}, 'added': '2026-12-01', 'note': 'A test entry'}
        bad = dict(entry, id='no-consent', title='No consent', consent={'public_listing': False, 'declared_by': 'x'})
        await pg.route('**/gallery/community.json', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps({'format': 1, 'boards': [entry, bad, dict(entry, board='https://evil.example/x.kicad_pcb')]})))
        await pg.reload()
        await pg.wait_for_selector('#community:not([hidden])')
        row = await pg.inner_text('#comList')
        check('gallery: an entry with the owner\'s consent is listed with owner and licence, as plain text', await pg.locator('#comList li').count() == 1 and 'My <b>Board</b>' in row and 'Example Lab' in row and 'CERN-OHL-P v2' in row and await pg.locator('#comList b b').count() == 0, row)
        check('gallery: the page says a listing is not AI training consent', 'no consent for AI training' in await pg.inner_text('#community'))
        await ctx.close()

        # ---- FAQ: reachable from the top bar, readable without script, searchable, in both languages
        ctx = await browser.new_context(viewport={'width': 1280, 'height': 900}, java_script_enabled=False)
        pg = await ctx.new_page()
        await pg.goto(BASE + '?lang=en')
        n_static = await pg.locator('#faq details.qa').count()
        await pg.click('#faq-free summary')
        check('FAQ: every answer is in the page and opens without any script', n_static >= 12 and await pg.locator('#faq-free[open] .ans').is_visible() and 'MIT licence' in await pg.inner_text('#faq-free .ans'), str(n_static))
        await ctx.close()
        ctx = await browser.new_context(viewport={'width': 1280, 'height': 900}, accept_downloads=True)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(str(e)))
        await pg.goto(BASE + '?lang=en&motion=off')
        await pg.wait_for_selector('#faqSearch')
        await pg.click('#navFaq')
        await pg.wait_for_function("document.querySelector('#faq').getBoundingClientRect().top < innerHeight * 0.5")
        check('FAQ: the top bar link jumps to the questions', pg.url.endswith('#faq') and await pg.is_visible('#faqTitle'))
        total = await pg.locator('#faq details.qa').count()
        await pg.fill('#faqSearch', 'upload')
        shown = await pg.locator('#faq details.qa:not([hidden])').count()
        check('FAQ: search narrows the list and says how many are left', 0 < shown < total and await pg.is_visible('#faq-upload') and f'{shown} of {total}' in await pg.inner_text('#faqCount'), f'{shown}/{total}')
        await pg.fill('#faqSearch', 'zzzz-no-such-word')
        check('FAQ: a search with no match says so and offers a place to ask', await pg.is_visible('#faqNone') and await pg.locator('#faq details.qa:not([hidden])').count() == 0 and 'github.com/soaviz/pcb-readme/issues' in await pg.get_attribute('#faqNone a', 'href'))
        await pg.fill('#faqSearch', '')
        await pg.click('.faqcats .chip[data-cat="privacy"]')
        in_cat = await pg.locator('#faq details.qa:not([hidden])').count()
        check('FAQ: a category shows only its questions', in_cat == await pg.locator('.faqgroup[data-group="privacy"] details.qa').count() and await pg.is_hidden('.faqgroup[data-group="basics"]') and await pg.get_attribute('.chip[data-cat="privacy"]', 'aria-pressed') == 'true')
        await pg.focus('#faq-training summary'); await pg.keyboard.press('Enter')
        await pg.wait_for_function("location.hash === '#faq-training'")
        check('FAQ: a question opens from the keyboard and its address can be shared', await pg.locator('#faq-training[open]').count() == 1 and pg.url.endswith('#faq-training'))
        await pg.click('#lang')
        check('FAQ: switching to Korean keeps the open question and the category', '학습' in await pg.inner_text('#faq-training summary') and await pg.locator('#faq-training[open]').count() == 1
              and await pg.locator('#faq details.qa:not([hidden])').count() == in_cat and '자주 묻는 질문' in await pg.inner_text('#faqTitle'))
        await pg.goto(BASE + '?lang=en&motion=off#faq-other-eda')
        await pg.wait_for_selector('#faq-other-eda[open]')
        # same page, new address: the question was hidden by the category filter, so the filter is cleared for it
        check('FAQ: a link to one question opens it, even when a filter was hiding it', await pg.locator('#faq-other-eda .ans').is_visible() and await pg.get_attribute('.faqcats .chip[data-cat=""]', 'aria-pressed') == 'true')
        fresh = await ctx.new_page()
        await fresh.goto(BASE + '?lang=ko&motion=off#faq-upload')
        await fresh.wait_for_selector('#faq-upload[open]')
        check('FAQ: a shared link opens that one question on a fresh page', await fresh.locator('#faq details.qa[open]').count() == 1 and '아니요' in await fresh.inner_text('#faq-upload .ans'))
        await fresh.close()
        await pg.click('#explore'); await pg.wait_for_selector('#stage svg')
        hidden_on_board = await pg.is_hidden('#faq')
        await pg.click('#navFaq')
        await pg.wait_for_function("!document.querySelector('#faq').hidden && document.querySelector('#faq').getBoundingClientRect().top < innerHeight * 0.5")
        check('FAQ: from an open board the link returns to the landing page and shows the questions', hidden_on_board and await pg.is_hidden('#board') and await pg.is_visible('#faqTitle'))
        await pg.set_viewport_size({'width': 360, 'height': 740})
        box = await pg.locator('#faq-what summary').bounding_box()
        check('FAQ: fits a 360 px screen with touch-sized rows', await overflow(pg) <= 0 and box['height'] >= 44 and (await pg.locator('.faqcats .chip').first.bounding_box())['height'] >= 44, str(box))
        await ctx.close()
        await browser.close()

    passed = sum(1 for _, ok in results if ok)
    print(f'\n{passed}/{len(results)} checks passed')
    if failures:
        print('FAILED:\n  ' + '\n  '.join(failures))
        sys.exit(1)

asyncio.run(main())
