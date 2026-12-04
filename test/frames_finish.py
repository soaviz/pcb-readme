#!/usr/bin/env python3
"""Frame times of the immersive surface finish, one effect at a time.

Optional developer tool, like test/e2e.py. Needs Python Playwright and a running copy of the app:
    npm start &
    python3 test/frames_finish.py http://localhost:8080/ [board.kicad_pcb]
BROWSER=webkit runs on Playwright's WebKit build. Without a board file the bundled pico-ice is used.

Two scenes, each the same sequence for every setting of ?finish=:
  viewer - focus a component, then step to the next one six times (a camera flight of 850 ms each)
  stack  - open the layer stack and turn it by dragging for about two seconds
The page records the time between animation frames while the scene runs. Printed: median and 90th
percentile in milliseconds, and how many frames took longer than 33 ms. 16.7 ms is one frame at 60 Hz.
Headless numbers: they compare settings on one machine and are not a prediction for any device.
"""
import asyncio, json, os, statistics, sys
from pathlib import Path
from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8080/'
BOARD = Path(sys.argv[2]) if len(sys.argv) > 2 else None
ENGINE = os.environ.get('BROWSER', 'chromium')
REPEAT = int(os.environ.get('REPEAT', '2'))
VIEWER = ['none', 'gloss', 'metal', 'depth', 'lamp', 'gloss,metal,depth,lamp']
STACK = ['none', 'pillars']

RECORD = '''() => { window.__ft = []; window.__run = true; let last = 0;
  const f = (t) => { if (last) window.__ft.push(t - last); last = t; if (window.__run) requestAnimationFrame(f); };
  requestAnimationFrame(f); }'''
STOP = '() => { window.__run = false; return window.__ft; }'


def stats(ft):
    ft = sorted(ft)
    if not ft:
        return {'n': 0}
    return {'n': len(ft), 'median': round(statistics.median(ft), 1), 'p90': round(ft[int(0.9 * (len(ft) - 1))], 1), 'over33': sum(1 for v in ft if v > 33.4)}


async def open_board(pg, finish):
    q = f'finish={finish}&motion=full&lang=en'
    if BOARD:
        await pg.goto(f'{BASE}?{q}')
        await pg.set_input_files('#file', {'name': BOARD.name, 'mimeType': 'text/plain', 'buffer': BOARD.read_bytes()})
    else:
        await pg.goto(f'{BASE}?sample=pico-ice&{q}')
    await pg.wait_for_selector('#stage svg')
    await pg.wait_for_selector('#stage[data-awake="done"]', timeout=30000)
    await pg.wait_for_timeout(500)


async def viewer(pg):
    ref = await pg.evaluate("[...document.querySelectorAll('#stage .hit[data-ref]')].map((h) => h.dataset.ref).sort()[0]")
    await pg.locator(f'.hit[data-ref="{ref}"]').first.click(force=True)
    await pg.wait_for_selector('#focus:not([hidden])')
    await pg.wait_for_timeout(1200)
    await pg.focus('#stage')
    await pg.evaluate(RECORD)
    for _ in range(6):
        await pg.keyboard.press('.')
        await pg.wait_for_timeout(1000)
    return await pg.evaluate(STOP)


async def stack(pg):
    await pg.click('#explode')
    await pg.wait_for_selector('#exploded .explane')
    await pg.wait_for_timeout(1300)
    box = await pg.locator('#exploded .exscene').bounding_box()
    x, y = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
    await pg.mouse.move(x, y)
    await pg.mouse.down()
    await pg.evaluate(RECORD)
    for i in range(120):
        await pg.mouse.move(x + (i % 60 - 30) * 6, y + (i % 30 - 15) * 2)
        await pg.wait_for_timeout(16)
    ft = await pg.evaluate(STOP)
    await pg.mouse.up()
    return ft


async def main():
    async with async_playwright() as p:
        browser = await getattr(p, ENGINE).launch()
        print(f'engine: {ENGINE} {browser.version}  board: {BOARD.name if BOARD else "pico-ice (bundled)"}  repeat: {REPEAT}')
        out = {}
        for scene, settings, run in (('viewer', VIEWER, viewer), ('stack', STACK, stack)):
            for finish in settings:
                ft = []
                for _ in range(REPEAT):
                    ctx = await browser.new_context(viewport={'width': 1440, 'height': 1000})
                    pg = await ctx.new_page()
                    await open_board(pg, finish)
                    ft += await run(pg)
                    await ctx.close()
                s = stats(ft)
                out[f'{scene} {finish}'] = s
                print(f'{scene:6} {finish:24} {json.dumps(s)}')
        await browser.close()

asyncio.run(main())
