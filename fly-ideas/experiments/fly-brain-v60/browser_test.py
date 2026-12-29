"""Optional local smoke test in headless Chromium."""
from pathlib import Path
import shutil
import sys
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'),headless=True)
    p = browser.new_page()
    p.set_default_timeout(5000)
    errors = []
    url = 'https://flybrain.test/brain.html'
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.on('request',lambda r: errors.append(r.url) if r.url!=url else None)
    p.route('**/*',lambda r:r.fulfill(path='brain.html',content_type='text/html; charset=utf-8')
            if r.request.url==url else r.abort())
    p.goto(url)
    assert not errors,errors
    for width in [1280,390]:
        p.set_viewport_size({'width':width,'height':860})
        p.click('[data-tab="timing"]')
        p.select_option('#domain','overall')
        p.select_option('#mode','balanced')
        if len(sys.argv)>1:
            p.screenshot(path=str(Path(sys.argv[1])/f'overview{width}.png'),full_page=True)
        for tab in ['timing','compare','journal']:
            p.click(f'[data-tab="{tab}"]')
            assert p.evaluate('document.documentElement.scrollWidth')<=width
        p.select_option('#domain','isolet')
        p.select_option('#mode','skew')
        assert p.locator('#heat button').count()==32
        p.click('#next')
        assert '2 из 32' in p.inner_text('#counter')
        p.select_option('#schedule','locked')
        p.click('#heat button:last-child')
        assert p.is_disabled('#next')
        p.select_option('#lesson','0')
        assert '—' in p.inner_text('#checks')
        p.click('[data-tab="compare"]')
        for d in ['pen','letter','har','mfeat','segment','isolet','overall']:
            p.select_option('#domain',d)
            assert p.locator('#results tr').count()==12
            assert p.locator('#effects tr').count()==15
        p.click('[data-tab="timing"]')
        assert p.locator('#plot svg circle').count()==4
        assert '144' in p.inner_text('#interval')
    assert not errors,errors
    browser.close()
    print('Chromium OK')
