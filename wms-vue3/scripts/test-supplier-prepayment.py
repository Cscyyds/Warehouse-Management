"""真实Vue页面回归；所有API均拦截，不读令牌或写业务数据。"""
import argparse
import json
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright, expect
parser=argparse.ArgumentParser()
parser.add_argument('--base-url',default='http://127.0.0.1:3042')
args=parser.parse_args()
artifacts=Path(__file__).resolve().parents[1]/'tmp'/'supplier-prepayment-review'
artifacts.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
    browser=p.chromium.launch(channel='msedge',headless=True)
    for scenario,theme in [('full','light'),('full','dark'),('summary-only','light'),('search-only','light'),('hidden','light'),('failed','light')]:
        page=browser.new_page(viewport=dict(width=1440,height=1000))
        errors,requests=[],[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        def handle(route):
            req=route.request
            assert req.method=='GET',('unexpected write',req.method)
            parsed=urlparse(req.url);query=parse_qs(parsed.query)
            def reply(data,status=200):route.fulfill(status=status,content_type='application/json',body=json.dumps(dict(success=status==200,message='模拟加载失败' if status!=200 else '查询成功',data=data),ensure_ascii=False))
            if parsed.path.endswith('/tenant-sensitive-fields/restrictions'):
                interface=query['interface_url'][0]
                restricted=[]
                if scenario=='hidden':
                    paths=['items[].prepayment_amount','global_remaining_prepayment_amount','global_cumulative_added_prepayment_amount','global_cumulative_used_prepayment_amount'] if 'summary' in interface else ['items[].amount','items[].before_amount','items[].after_amount','supplier_summary.prepayment_amount']
                    restricted=[dict(field_id='amount',param_name=key,io_type='OUTPUT',restriction_type=1) for key in paths]
                reply(dict(interface_url=interface,is_restricted=bool(restricted),restricted_fields=restricted));return
            assert '/tenant-suppliers/prepayment-' in parsed.path,parsed.path
            requests.append((parsed.path,query))
            if 'prepayment-summary/' in parsed.path:
                if scenario=='failed':reply({},503);return
                current=int(query.get('page',['1'])[0]);filters=json.loads(query.get('search_value',['{}'])[0]);filtered=bool(filters.get('supplier_name') or filters.get('supplier_code'))
                items=[dict(supplier_id='supplier-b' if filtered else 'supplier-a',supplier_name='供应商B' if filtered else '供应商A'+('第2页' if current==2 else ''),area_name='广东',prepayment_amount='500.00' if filtered else '1000.00',is_monthly_settlement=1,monthly_days=30,settlement_day=25)]
                reply(dict(items=items,total=1 if filtered else 41,page=current,page_size=10,global_remaining_prepayment_amount='500.00' if filtered else '1500.00',global_cumulative_added_prepayment_amount='2000.00',global_cumulative_used_prepayment_amount='500.00'));return
            assert query.get('supplier_id')==['supplier-a'],query
            row=dict(log_id='log-1',biz_no='PO-001' if 'usage' in parsed.path else 'PP-001',biz_type='PURCHASE_ORDER_AUDIT' if 'usage' in parsed.path else 'PREPAYMENT_ORDER_CREATE',record_type='USE' if 'usage' in parsed.path else 'ADD',amount='50.00',before_amount='100.00',after_amount='150.00',created_by_name='测试员',created_at='2026-12-01T10:00:00',remark='验证流水')
            reply(dict(items=[row],total=31,page=int(query.get('page',['1'])[0]),page_size=10,supplier_summary=dict(supplier_id='supplier-a',supplier_name='供应商A',prepayment_amount='1000.00')))
        page.route('**/api/v1/**',handle)
        page.route('**/__supplier_prepayment__*',lambda route:route.fulfill(content_type='text/html',body='<meta charset="UTF-8"><div id="app"></div><script type="module" src="/scripts/supplier-prepayment-browser-harness.ts"></script>'))
        page.goto(args.base_url+'/__supplier_prepayment__?scenario='+scenario+'&theme='+theme)
        page.wait_for_load_state('networkidle')
        main=page.locator('.list-content-panel')
        if scenario=='failed':
            expect(main.get_by_text('预存款与预付款数据加载失败，请重试',exact=True)).to_be_visible()
            expect(main.locator('.el-table__body .el-table__row')).to_have_count(0)
        else:
            expect(main.get_by_text('供应商A',exact=True)).to_be_visible()
            if scenario=='hidden':
                expect(main.get_by_role('columnheader',name='预存款／预付款余额',exact=True)).to_have_count(0)
                expect(main.locator('.balance-total')).to_have_count(0)
            else:
                expect(main.locator('.balance-totals')).to_contain_text('1,500.00')
            if scenario=='summary-only':
                expect(main.get_by_role('button',name='变动流水',exact=True)).to_have_count(0)
                expect(main.get_by_role('button',name='使用明细',exact=True)).to_have_count(0)
            elif scenario=='search-only':
                assert not any(path.endswith('/query') for path,_ in requests)
                main.get_by_role('button',name='变动流水',exact=True).click()
                dialog=page.get_by_role('dialog')
                expect(dialog.get_by_text('PP-001',exact=True)).to_be_visible()
                assert requests[-1][0].endswith('/prepayment-logs/search')
                expect(dialog.get_by_role('tab',name='使用明细',exact=True)).to_have_count(0)
            else:
                main.get_by_role('button',name='变动流水',exact=True).click()
                dialog=page.get_by_role('dialog')
                expect(dialog.get_by_text('PP-001',exact=True)).to_be_visible()
                if scenario=='hidden':
                    expect(dialog.get_by_role('columnheader',name='变动金额',exact=True)).to_have_count(0)
                else:
                    dialog.locator('.detail-search .el-input input').first.fill('PP')
                    dialog.get_by_role('button',name='查询',exact=True).click()
                    expect(dialog.get_by_text('PP-001',exact=True)).to_be_visible()
                    page.wait_for_timeout(150)
                    assert any(path.endswith('/prepayment-logs/search') and json.loads(query['search_value'][0])['biz_no']=='PP' for path,query in requests)
                dialog.get_by_role('tab',name='使用明细',exact=True).click()
                expect(dialog.get_by_text('PO-001',exact=True)).to_be_visible()
                dialog.locator('.el-pagination .btn-next').click()
                expect(dialog.locator('.el-pagination .number.is-active')).to_have_text('2')
                assert any(path.endswith('/prepayment-usage/list') and query.get('page')==['2'] for path,query in requests)
                dialog.get_by_role('button',name='Close this dialog').click()
                if scenario=='full':
                    main.locator('.el-pagination .btn-next').click()
                    expect(main.get_by_text('供应商A第2页',exact=True)).to_be_visible()
                    main.get_by_placeholder('请输入供应商名称').fill('B')
                    main.get_by_role('button',name='查询',exact=True).click()
                    expect(main.get_by_text('供应商B',exact=True)).to_be_visible()
                    assert requests[-1][1].get('page')==['1']
                    main.get_by_role('button',name='重置',exact=True).click()
                    expect(main.get_by_text('供应商A',exact=True)).to_be_visible()
                    main.locator('th').filter(has_text='预存款／预付款余额').locator('.ascending').click()
                    page.wait_for_timeout(150)
                    assert any(query.get('sort_by')==['prepayment_amount'] and query.get('sort_order')==['ASC'] for _,query in requests)
        assert not errors,errors
        if scenario=='full':
            page.screenshot(path=str(artifacts/f'{theme}.png'),full_page=True)
            page.set_viewport_size(dict(width=768,height=1000))
            expect(main.get_by_text('供应商预存款与预付款',exact=True)).to_be_visible()
            page.screenshot(path=str(artifacts/f'{theme}-768.png'),full_page=True)
        page.close()
        print('PASS',scenario,theme,flush=True)
    browser.close()
