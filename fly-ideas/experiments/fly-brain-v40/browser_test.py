"""Optional UI smoke tests using Chromium in an isolated context, without external traffic."""
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'),headless=True)
    p = browser.new_page()
    p.set_default_timeout(4000)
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
        p.click('[data-tab="equiv"]')
        p.select_option('#series','main')
        p.select_option('#margin','2')
        assert p.inner_text('#status').startswith('6 из 6')
        p.select_option('#margin','1')
        assert 'не выполнен' in p.inner_text('#status')
        p.select_option('#margin','2')
        p.select_option('#series','extra')
        for rule,hits in [('real',5),('k16',4),('hebb',4),('fly_replay',5)]:
            p.select_option('#rule',rule)
            assert p.inner_text('#status').startswith(str(hits)+' из 6')
            assert p.locator('.range').count()==6
        for tab in ['equiv','classify','words']:
            p.click(f'[data-tab="{tab}"]')
            assert p.evaluate('document.documentElement.scrollWidth')<=width
        assert p.locator('#ret tr').count()==5
        p.click('[data-tab="classify"]')
        for domain in ['letter','pen','har']:
            p.select_option('#domain',domain)
            assert p.locator('#results tr').count()==17
        p.select_option('#sort','final')
        assert '86,92' in p.locator('#results tr').first.inner_text()
        p.select_option('#sort','maxBytes')
        assert 'Линейный слой' in p.locator('#results tr').first.inner_text()
    assert not errors,errors
    browser.close()
    print('Chromium OK')
