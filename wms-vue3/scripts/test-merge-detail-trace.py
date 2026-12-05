"""Real Vue components + intercepted APIs. No business writes or real printing.

Usage: python scripts/test-merge-detail-trace.py [base_url] [browser_executable]
"""
import json
import sys
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from playwright.sync_api import expect, sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3000'
BROWSER = sys.argv[2] if len(sys.argv) > 2 else None
OUTPUT = Path(__file__).resolve().parents[1] / 'tmp' / 'merge-detail-trace'
OUTPUT.mkdir(parents=True, exist_ok=True)

def package(identity='mpb_fixture'):
    return dict(merge_package_id=identity, barcode_code='MP-TRACE', product_code='P-001',
        product_name='精密铝型材', product_item_no='AL-001', specification='20 × 40',
        product_specification='20 × 40', color='银色', unit_name='米', merge_qty=15,
        warehouse_status='OUTBOUND', barcode_status='VALID', source_type='PURCHASE_IN',
        source_type_desc='采购单据创建', source_no='PC-CREATE', source_id='poi_fixture',
        inbound_type='LOCATION_PLACE', inbound_biz_item_id='pos_current', inbound_no='POS-NEW',
        inbound_type_desc='货位放货', inbound_doc_no=None, inbound_traces=[],
        outbound_type='BOX_PLACE_CONSUME', biz_item_id='pbox_target', outbound_no='BOX-NEW',
        outbound_type_desc='放入塑料盒', outbound_doc_no=None, history_complete=False,
        merge_length_text='1.5m', length_status=1, printed_qty=7, print_time=None,
        created_at='2026-11-30T10:00:00', created_by_name='仓库管理员',
        current_position_info=dict(place_type='DISTRIBUTION_SPOT', position_id='dsp_1',
            position_code='DSP-1', spot_no='DSP-1', spot_name='发货暂存区',
            warehouse_name='成品仓', floor_no=0, position_no=0,
            location_name='发货暂存区', is_bound_plastic_box=False, bound_plastic_box_info=None))

def history(identity, query):
    number = int(query.get('page', ['1'])[0])
    event = dict(record_id='record-1', direction='OUTBOUND', direction_desc='出库',
        stock_type='BOX_PLACE_CONSUME', stock_type_desc='放入塑料盒', outbound_no='BOX-HISTORY',
        qty='9999999999999999.1234', place_no='DSP-HISTORY', operator_name='张师傅',
        occurred_at='2026-11-30T03:37:21Z', bindings=[
            dict(item_id='item-1', no='SA-1', qty='5.0000', item_no='01'),
            dict(item_id='item-2', no='SA-2', item_no='02')])
    if number == 2:
        event.update(record_id='record-2', outbound_no='PAGE-2', bindings=[])
    return dict(merge_package_id=identity, page=number,
        page_size=int(query.get('page_size', ['20'])[0]), total=21, history_complete=False, list=[event])

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, **({'executable_path': BROWSER} if BROWSER else {}))
    for scenario in ['modern', 'legacy', 'detail-only', 'list-only', 'masked', 'ancestry', 'history-failure', 'empty', 'converted', 'race', 'mobile', 'dark']:
        context = browser.new_context(service_workers='block', viewport={'width': 390 if scenario == 'mobile' else 1440, 'height': 1000})
        page = context.new_page()
        errors, calls, delayed = [], [], []
        state = {'fail_history': scenario == 'history-failure'}
        page.on('pageerror', lambda e: errors.append(str(e)))

        def intercept(route):
            parsed = urlsplit(route.request.url)
            if parsed.path == '/__merge-trace':
                route.fulfill(content_type='text/html', body='<html><body></body></html>')
                return
            if parsed.path.startswith(('/api/', '/scanner-api/')):
                assert route.request.method == 'GET', 'unexpected business write'
                query = parse_qs(parsed.query)
                identity = query.get('merge_package_id', query.get('keyword', ['mpb_fixture']))[0]
                calls.append((parsed.path, query))
                if scenario == 'race' and identity == 'mpb_fixture':
                    delayed.append(route)
                    return
                data = {}
                if parsed.path.endswith('/merge-packages/detail'):
                    if scenario == 'list-only':
                        route.fulfill(status=503, json={'message': '详情测试故障'})
                        return
                    data = package(identity)
                    if scenario == 'legacy':
                        for key in ['source_type_desc', 'source_no', 'inbound_no', 'outbound_no', 'inbound_type_desc', 'outbound_type_desc']:
                            data.pop(key, None)
                        data.update(inbound_type='PURCHASE_IN', inbound_doc_no='PC-LEGACY',
                            outbound_type='SALES_OUT', outbound_doc_no='SA-LEGACY',
                            current_position_info=None, length_status=0)
                    if scenario == 'masked':
                        data.update(source_no=None, source_id=None, source_name=None,
                            inbound_no=None, inbound_doc_no=None, inbound_biz_item_id=None,
                            outbound_no=None, outbound_doc_no=None, biz_item_id=None)
                    if scenario == 'ancestry':
                        data.update(inbound_type=None, inbound_no=None, inbound_biz_item_id=None,
                            inbound_traces=[dict(inbound_type='PURCHASE_IN', inbound_biz_item_id='ancestor', inbound_doc_no='ANCESTOR-PC')],
                            parent_lineage=[dict(entity_type='MERGE_PACKAGE', entity_id='mpb_parent', barcode_code='MP-PARENT')])
                    if scenario == 'race':
                        data.update(product_name='新合包产品', barcode_code='MP-NEW')
                    if scenario == 'converted':
                        data.update(warehouse_status='CONVERTED_TO_SIMPLE', barcode_status='INVALID', length_status=2)
                elif parsed.path.endswith('/merge-packages/search'):
                    if scenario == 'detail-only':
                        route.fulfill(status=503, json={'message': '搜索测试故障'})
                        return
                    row = package(identity)
                    if scenario == 'masked':
                        row.update(source_no='FORBIDDEN-SOURCE', inbound_no='FORBIDDEN-IN', outbound_no='FORBIDDEN-OUT')
                    if scenario == 'race':
                        row.update(product_name='新合包产品', barcode_code='MP-NEW')
                    data = dict(page=1, page_size=10, total=2, list=[dict(row, merge_package_id='mpb_similar', printed_qty=999), row])
                elif parsed.path.endswith('/merge-packages/operation-records'):
                    if state['fail_history']:
                        route.fulfill(status=503, json={'message': '历史测试故障'})
                        return
                    data = history(identity, query)
                    if scenario == 'empty':
                        data.update(total=0, list=[], history_complete=True)
                    if scenario == 'masked':
                        data['list'][0].pop('qty')
                        for binding in data['list'][0]['bindings']:
                            binding.pop('qty', None)
                route.fulfill(json={'success': True, 'code': 200, 'data': data})
                return
            if parsed.netloc != urlsplit(BASE).netloc:
                route.abort()
            else:
                route.continue_()

        context.route('**/*', intercept)
        page.goto(BASE + '/__merge-trace')
        page.evaluate("async () => { const h = await import('/scripts/mergePackageUiHarness.ts'); window.mergeFixture = await h.mountMergePackageDetailFixture() }")
        if scenario == 'race':
            page.wait_for_function('window.mergeFixture !== undefined')
            page.wait_for_timeout(100)
            page.evaluate("window.mergeFixture.router.push('/warehouse/merge-package/mpb_new')")
            expect(page.get_by_text('新合包产品', exact=True)).to_be_visible()
            for route in delayed:
                route.fulfill(json={'success': True, 'data': dict(package(), product_name='旧请求产品')})
            page.wait_for_timeout(200)
            expect(page.get_by_text('旧请求产品', exact=True)).to_have_count(0)
        else:
            expect(page.get_by_text('精密铝型材', exact=True)).to_be_visible()
            page.wait_for_load_state('networkidle')
            expect(page.get_by_role('heading', name='操作历史', exact=True)).to_be_visible()
            if scenario == 'legacy':
                expect(page.get_by_role('button', name='复制编号 PC-LEGACY', exact=True)).to_be_visible()
                expect(page.get_by_role('button', name='复制编号 SA-LEGACY', exact=True)).to_be_visible()
                expect(page.get_by_text('长度未知', exact=True)).to_be_visible()
            elif scenario == 'masked':
                for number in ['FORBIDDEN-SOURCE', 'FORBIDDEN-IN', 'FORBIDDEN-OUT', 'PC-CREATE', 'POS-NEW', 'BOX-NEW']:
                    expect(page.get_by_text(number, exact=True)).to_have_count(0)
                expect(page.locator('.merge-history-qty')).to_have_count(0)
            elif scenario == 'ancestry':
                expect(page.get_by_text('暂无已记录的实际入库', exact=True)).to_be_visible()
                page.get_by_role('button', name='来源追溯').click()
                expect(page.get_by_role('button', name='复制编号 ANCESTOR-PC', exact=True)).to_be_visible()
                expect(page.get_by_role('link', name='MP-PARENT')).to_have_attribute('href', '/warehouse/merge-package/detail/mpb_parent')
            else:
                expect(page.get_by_role('button', name='复制编号 POS-NEW', exact=True)).to_be_visible()
                expect(page.get_by_role('button', name='复制编号 BOX-NEW', exact=True)).to_be_visible()
                if scenario != 'list-only':
                    expect(page.get_by_text('发货暂存区', exact=True)).to_be_visible()
                    expect(page.get_by_text('0 层 / 0 位', exact=True)).to_have_count(0)
                    expect(page.get_by_role('heading', name='最近位置', exact=True)).to_be_visible()
            expect(page.get_by_text('来源单据记录缺失', exact=True)).to_have_count(0)
            if scenario == 'detail-only':
                expect(page.get_by_text('暂不可用', exact=True)).to_have_count(2)
            if scenario == 'converted':
                expect(page.get_by_text('已转无条码库存', exact=True)).to_be_visible()
                expect(page.get_by_role('button', name='补打', exact=True)).to_be_disabled()
                expect(page.get_by_text('不适用', exact=True)).to_be_visible()
            if scenario == 'empty':
                expect(page.get_by_text('暂无已记录的操作', exact=True)).to_be_visible()
                expect(page.get_by_text('部分早期操作未记录，以下为已记录历史。', exact=True)).to_have_count(0)
            if scenario == 'list-only':
                expect(page.get_by_text('详情暂不可用，当前显示列表摘要；位置信息需重试加载。')).to_be_visible()
            if scenario == 'history-failure':
                expect(page.get_by_text('操作历史加载失败：', exact=False)).to_be_visible()
                state['fail_history'] = False
                page.get_by_role('button', name='重试', exact=True).click()
                expect(page.get_by_role('button', name='复制编号 BOX-HISTORY', exact=True)).to_be_visible()
            if scenario == 'modern':
                expect(page.get_by_text('合包标识', exact=True)).to_have_count(0)
                expect(page.get_by_text('支持限定免单回仓', exact=True)).to_have_count(0)
                expect(page.get_by_role('heading', name='最近出库', exact=True)).to_be_visible()
                headers = page.locator('.merge-history-table > .el-table .el-table__header-wrapper th')
                assert [text.strip() for text in headers.all_text_contents()] == ['', '时间', '事件', '类型', '关联编号', '操作人']
                widths = page.locator('.merge-history-table > .el-table .el-table__header-wrapper').evaluate('(el) => [el.clientWidth, el.querySelector("table").getBoundingClientRect().width]')
                assert abs(widths[0] - widths[1]) <= 2, widths
                expect(page.get_by_text('2026-11-30 11:37:21', exact=True)).to_be_visible()
                expect(page.get_by_text('部分早期操作未记录，以下为已记录历史。', exact=True)).to_be_visible()
                page.locator('.merge-history .el-table__expand-icon').first.click()
                expect(page.get_by_text('5.0000', exact=True)).to_be_visible()
                page.get_by_label('Go to next page').click()
                expect(page.get_by_role('button', name='复制编号 PAGE-2', exact=True)).to_be_visible()
                page.locator('.merge-history-filter .el-select__wrapper').click()
                page.get_by_role('option', name='处置（出库）', exact=True).click()
                page.get_by_role('button', name='查询', exact=True).click()
                expect(page.get_by_role('button', name='复制编号 BOX-HISTORY', exact=True)).to_be_visible()
                matching = [q for path, q in calls if path.endswith('/operation-records') and q.get('event_kind') == ['DISPOSE']]
                assert matching and matching[-1]['page'] == ['1'], calls
                page.get_by_placeholder('开始时间').fill('2026-11-29 00:00:00')
                page.get_by_placeholder('结束时间').fill('2026-12-01 23:59:59')
                page.get_by_role('heading', name='操作历史', exact=True).click()
                page.get_by_role('button', name='查询', exact=True).click()
                page.wait_for_load_state('networkidle')
                matching = [q for path, q in calls if path.endswith('/operation-records') and q.get('start_time')]
                assert matching and matching[-1]['start_time'] == ['2026-11-29T00:00:00+08:00'], calls
                assert matching[-1]['end_time'] == ['2026-12-01T23:59:59+08:00'], calls
                page.get_by_role('button', name='重置', exact=True).click()
                page.wait_for_load_state('networkidle')
                expect(page.locator('.el-zoom-in-center-enter-active')).to_have_count(0)
                page.screenshot(path=str(OUTPUT / 'desktop.png'), full_page=True)
            if scenario == 'mobile':
                assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), 'page overflow'
                page.screenshot(path=str(OUTPUT / 'mobile.png'), full_page=True)
            if scenario == 'dark':
                page.evaluate("document.documentElement.classList.add('dark')")
                # 等待主题颜色和标签进入动画结束再记录视觉结果。
                page.wait_for_timeout(300)
                assert page.locator('.merge-history .el-table__row td').first.evaluate("el => getComputedStyle(el).backgroundColor") != 'rgb(255, 255, 255)'
                page.screenshot(path=str(OUTPUT / 'dark.png'), full_page=True)
        assert not errors, errors
        expect(page.get_by_role('dialog')).to_have_count(0)
        assert all(path.endswith(('/detail', '/search', '/operation-records', '/tenant-printer-models/query')) for path, query in calls), calls
        print('PASS:', scenario)
        context.close()
    browser.close()
