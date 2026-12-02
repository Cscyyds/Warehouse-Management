import json
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, channel='msedge')
    page = browser.new_page(viewport={'width': 1280, 'height': 900})
    page.goto(os.environ.get('WMS_TEST_BASE_URL', 'http://localhost:3000') + '/scripts/sales-return-actions-browser-harness.html' + ('?role' if os.environ.get('WMS_ACTIONS_ROLE') else '?legacy' if os.environ.get('WMS_ACTIONS_LEGACY') else '?global' if os.environ.get('WMS_ACTIONS_GLOBAL') else ''))
    page.wait_for_load_state('networkidle')
    page.wait_for_selector('.el-table__body button')
    # 页面使用真实操作列模板及全局、列表样式；仅将业务回调替换为记录器。
    failures = []
    for width in ([1600] if os.environ.get('WMS_ACTIONS_SMOKE') else [1280, 1600, 900]):
        page.set_viewport_size({'width': width, 'height': 900})
        page.evaluate("document.body.style.zoom = " + ('1.25' if width == 1600 else '1'))
        for scroll in [0, 10000]:
            page.locator('.el-table__body-wrapper .el-scrollbar__wrap').evaluate('(el, x) => el.scrollLeft = x', scroll)
            page.wait_for_timeout(150)
            rows = page.locator('.el-table__body tr')
            for i in range(rows.count()):
                cell = rows.nth(i).locator('td').last
                metrics = cell.evaluate('''el => {
                  const cell = el.querySelector('.cell');
                  const rect = cell.getBoundingClientRect();
                  return {width: rect.width, scroll: cell.scrollWidth, buttons: [...cell.querySelectorAll('button')].map(b => ({text:b.textContent.trim(), x:b.getBoundingClientRect().x, right:b.getBoundingClientRect().right}))};
                }''')
                if metrics['scroll'] > metrics['width'] + 1:
                    failures.append({'width': width, 'scroll': scroll, 'row': i, 'overflow': metrics})
                buttons = cell.locator('button')
                for j in range(buttons.count()):
                    button = buttons.nth(j)
                    if button.get_attribute('aria-label') == '更多操作':
                        continue
                    label = button.inner_text().strip()
                    page.evaluate('window.calls = []')
                    box = button.bounding_box()
                    for fraction in [0.25, 0.75]:
                        page.mouse.click(box['x'] + box['width'] * fraction, box['y'] + box['height']/2)
                    calls = page.evaluate('window.calls')
                    expected = '审核' if label == '反审核' else label
                    if calls != [expected, expected]:
                        failures.append({'width':width, 'scroll':scroll, 'row':i, 'button':label, 'calls':calls})
                # 按钮之间的空白区域不能触发任何操作。
                boxes = [buttons.nth(j).bounding_box() for j in range(buttons.count())]
                assert max(b['y'] + b['height']/2 for b in boxes) - min(b['y'] + b['height']/2 for b in boxes) < 2, '操作按钮不允许换行'
                for left, right in zip(boxes, boxes[1:]):
                    if abs(left['y'] - right['y']) < 1 and right['x'] > left['x'] + left['width']:
                        page.evaluate('window.calls = []')
                        page.mouse.click((left['x'] + left['width'] + right['x']) / 2, left['y'] + left['height'] / 2)
                        assert page.evaluate('window.calls') == [], '按钮间空白处触发了操作'
                more = cell.get_by_role('button', name='更多操作')
                if more.count():
                    assert buttons.count() == 4, '应仅显示前三个操作加省略号入口'
                    more.click()
                    menu = page.locator('.wms-row-actions-menu:visible')
                    menu.wait_for()
                    assert menu.locator('.el-dropdown').count() == 0, '不应出现两层下拉菜单'
                    labels = menu.locator('button:not([disabled])').all_text_contents()
                    for menu_index, label in enumerate(labels):
                        if menu_index:
                            more.click()
                            menu.wait_for()
                        page.evaluate('window.calls = []')
                        menu.get_by_role('button', name=label.strip(), exact=True).click()
                        assert page.evaluate('window.calls') == [label.strip()], '下拉操作未正确执行'
                        menu.wait_for(state='hidden')
    if os.environ.get('WMS_ACTIONS_SCREENSHOT'):
        page.screenshot(path=os.environ['WMS_ACTIONS_SCREENSHOT'], full_page=True)
    browser.close()
    print(json.dumps(failures, ensure_ascii=False, indent=2) if failures else 'PASS: 4 row states, 3 widths, both scroll positions; button clicks and gaps match.')
    assert not failures, '操作列存在裁剪或点击错位'
