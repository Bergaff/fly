"""Optional Chromium smoke test with only the local artifact, no external traffic."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import shutil
import sys

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'),headless=True)
    p = browser.new_page()
    p.set_default_timeout(4000)
    errors = []
    url = 'https://flybrain.test/brain.html'
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.on('request',lambda r: errors.append(r.url) if r.url!=url else None)
    p.on('dialog',lambda dialog:dialog.accept())
    p.route('**/*',lambda r:r.fulfill(path='brain.html',content_type='text/html; charset=utf-8')
            if r.request.url==url else r.abort())
    p.goto(url)
    assert not errors,errors
    assert p.inner_text('#guess')=='Треугольник'
    if len(sys.argv)>1:
        p.screenshot(path=str(Path(sys.argv[1])/'web.png'),full_page=True)
    for width in [1280,390]:
        p.set_viewport_size({'width':width,'height':860})
        p.click('[data-tab="demo"]')
        assert p.locator('#buffer button').count()==32
        p.click('#clear')
        assert p.is_disabled('#teach')
        p.click('#pad',position={'x':40,'y':60})
        p.click('#teach')
        assert '49' in p.inner_text('#last')
        p.click('#buffer button:first-child')
        p.click('#zero')
        assert p.locator('#buffer button').count()==0
        p.click('#stamps button:first-child')
        p.click('#teach')
        assert p.inner_text('#guess')=='Квадрат'
        p.click('#restart')
        for tab in ['demo','study','journal']:
            p.click(f'[data-tab="{tab}"]')
            assert p.evaluate('document.documentElement.scrollWidth')<=width
        p.select_option('#flow','skew')
        p.select_option('#source','segment')
        p.locator('#steps').press('End')
        assert '96 из 96' in p.inner_text('#counter')
        assert p.locator('#tokens div').count()==32
        p.click('#prev')
        assert '95 из 96' in p.inner_text('#counter')
        p.click('[data-tab="study"]')
        assert p.locator('#followup tr').count()==7
        assert '80,29' in p.inner_text('#followup')
        p.select_option('#mode','skew')
        for domain in ['pen','letter','har','mfeat','segment','overall']:
            p.select_option('#domain',domain)
            assert p.locator('#results tr').count()==15
            assert p.locator('#effects tr').count()==7
    assert not errors,errors
    browser.close()
    print('Chromium OK')
