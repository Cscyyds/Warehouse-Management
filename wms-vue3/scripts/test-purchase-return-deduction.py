"""采购退货真实详情/新增页面回归。拦截业务接口，不提交或修改业务数据。"""
import argparse
import json
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser()
parser.add_argument('--base-url', default='http://localhost:3000')
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]
artifacts = root / 'tmp' / 'purchase-return-deduction-review'
artifacts.mkdir(parents=True, exist_ok=True)
base_row = dict(purchase_order_item_id='poi-test', product_id='product-test', product_code='P001', product_name='冲减验证产品', return_price='10', planned_return_qty='10.0000', return_qty='10.0000', actual_return_qty='0.0000')
saved_rows = [
    {**base_row, 'purchase_return_item_id':'ri-deducted', 'deducted_receipt_qty':'4.0000', 'warehouse_out_qty':'6.0000'},
    {**base_row, 'purchase_return_item_id':'ri-zero', 'deducted_receipt_qty':'0.0000', 'warehouse_out_qty':'10.0000'},
    {**base_row, 'purchase_return_item_id':'ri-missing'},
    {**base_row, 'purchase_return_item_id':'ri-completed', 'return_qty':'0.0000', 'actual_return_qty':'10.0000', 'deducted_receipt_qty':'4.0000', 'warehouse_out_qty':'0.0000'},
]
main_data = dict(purchase_return_id='return-test', supplier_id='supplier-test', supplier_name='验证供应商', payment_method='RETURN_ONLY', return_address='验证地址', has_purchase_record=1, items=saved_rows)

with sync_playwright() as p:
    browser = p.chromium.launch(channel='msedge', headless=True)
    for scene in ['edit','readonly','new','new-decimal']:
        context = browser.new_context(viewport=dict(width=1440,height=1000))
        if scene.startswith('new'):
            decimal = scene == 'new-decimal'
            preset = {**main_data, 'items':[{**base_row, 'return_qty':'0.4' if decimal else '10', 'remaining':'0.1' if decimal else '6'}]}
            context.add_init_script('sessionStorage.setItem("presetData:purchaseReturn", ' + json.dumps(json.dumps(preset,ensure_ascii=False)) + ')')
        page = context.new_page()
        errors, requests = [], []
        page.on('pageerror',lambda e: errors.append(str(e)))
        def api(route):
            req=route.request
            parsed=urlparse(req.url)
            requests.append((req.method,parsed.path,parse_qs(parsed.query)))
            assert req.method == 'GET', ('unexpected business write',req.method,parsed.path)
            if parsed.path.endswith('/tenant-purchase-returns/detail'):
                data=main_data
            elif parsed.path.endswith('/available-receipt-items-for-deduction'):
                data={'items':[dict(purchase_receipt_item_id='receipt-test',receipt_no='RK-TEST',product_code='P001',product_name='冲减验证产品',in_stock_qty='10',planned_in_stock_qty='10',warehouse_task_status=0)]}
            elif parsed.path.endswith('/items/deduction-records'):
                data={'records':[],'total':0}
            else:
                data=[]
            route.fulfill(status=200,content_type='application/json',body=json.dumps({'success':True,'data':data},ensure_ascii=False))
        page.route('**/api/v1/**',api)
        page.route('**/__purchase_return_deduction__*',lambda route: route.fulfill(content_type='text/html',body='<meta charset="UTF-8"><div id="app"></div><script type="module" src="/scripts/purchase-return-deduction-browser-harness.ts"></script>'))
        page.goto(args.base_url+'/__purchase_return_deduction__?scene='+scene)
        page.wait_for_load_state('networkidle')
        statuses=page.locator('.wms-detail-items .purchase-return-deduction-status')
        if not scene.startswith('new'):
            expect(statuses).to_have_count(4)
            for i,label in enumerate(['已冲减','无需冲减','状态待确认','已冲减']):
                expect(statuses.nth(i).locator('.el-tag')).to_have_text(label)
            expect(statuses.get_by_role('button',name='选择冲减',exact=True)).to_have_count(0)
            expect(statuses.get_by_role('button',name='调整',exact=True)).to_have_count(0)
            statuses.nth(0).get_by_role('button',name='查看冲减记录',exact=True).click()
            expect(page.get_by_role('dialog',name='冲减记录',exact=True)).to_be_visible()
            assert any(path.endswith('/items/deduction-records') and query.get('purchase_return_item_id')==['ri-deducted'] for _,path,query in requests)
            page.get_by_role('dialog',name='冲减记录',exact=True).get_by_role('button',name='Close this dialog').click()
            if scene == 'readonly':
                expect(page.locator('.wms-detail-items').get_by_role('button',name='选择冲减',exact=True)).to_have_count(0)
            page.screenshot(path=str(artifacts/f'{scene}.png'),full_page=True)
        else:
            expect(statuses).to_have_count(1)
            tag=statuses.locator('.el-tag')
            expect(tag).to_have_text('待补冲减')
            statuses.get_by_role('button',name='选择冲减',exact=True).click()
            dialog=page.get_by_role('dialog',name='选择冲减入库明细',exact=True)
            expect(dialog).to_be_visible()
            dialog.locator('.el-input-number input').fill('0.3' if scene == 'new-decimal' else '4')
            dialog.locator('.el-input-number input').press('Tab')
            dialog.get_by_role('button',name='确认冲减',exact=True).click()
            expect(tag).to_have_text('已补足')
            expect(statuses.get_by_role('button',name='调整',exact=True)).to_be_visible()
            qty=page.locator('.wms-detail-items .detail-col-return_qty input')
            qty.fill('0.5' if scene == 'new-decimal' else '11'); qty.press('Tab')
            expect(tag).to_have_text('待补冲减')
            qty.fill('0.1' if scene == 'new-decimal' else '6'); qty.press('Tab')
            expect(tag).to_have_text('无需冲减')
            expect(statuses.get_by_role('button')).to_have_count(0)
            qty.fill('0.4' if scene == 'new-decimal' else '10'); qty.press('Tab')
            expect(tag).to_have_text('已补足')
            expect(statuses.get_by_role('button',name='查看冲减记录',exact=True)).to_have_count(0)
            page.screenshot(path=str(artifacts/f'{scene}.png'),full_page=True)
        assert not errors,errors
        context.close()
        print('PASS',scene,': states, actions and dialogs; no business writes or page errors')
    browser.close()
