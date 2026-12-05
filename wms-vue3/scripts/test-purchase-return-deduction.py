"""采购退货页面回归：业务接口全部拦截，不写入真实业务数据。"""
import argparse
import json
import re
from email import policy
from email.parser import BytesParser
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser()
parser.add_argument('--base-url', default='http://localhost:3000')
parser.add_argument('--backend-responses',type=Path,help='由新版后端隔离查询路由生成的真实响应目录')
parser.add_argument('--selection-only', action='store_true')
parser.add_argument('--scenes',help='逗号分隔的页面回归场景')
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]
artifacts = root / 'tmp' / 'purchase-return-deduction-review'
artifacts.mkdir(parents=True, exist_ok=True)
base_row = dict(purchase_order_id='po-test', purchase_order_item_id='poi-test', product_id='product-test', product_code='P001', product_name='冲减验证产品', return_price='10', planned_return_qty='10.0000', return_qty='10.0000', actual_return_qty='0.0000')
saved_rows = [
    {**base_row, 'purchase_return_item_id':'ri-deducted', 'deducted_receipt_qty':'4.0000', 'warehouse_out_qty':'6.0000'},
    {**base_row, 'purchase_return_item_id':'ri-zero', 'deducted_receipt_qty':'0.0000', 'warehouse_out_qty':'10.0000'},
    {**base_row, 'purchase_return_item_id':'ri-missing'},
    {**base_row, 'purchase_return_item_id':'ri-completed', 'return_qty':'0.0000', 'actual_return_qty':'10.0000', 'deducted_receipt_qty':'4.0000', 'warehouse_out_qty':'0.0000'},
]
main_data = dict(purchase_return_id='return-test', supplier_id='supplier-test', supplier_name='验证供应商', payment_method='仅退货', return_address='验证地址', has_purchase_record=1, items=saved_rows)
raw = dict(qty='100', received_qty='6', returned_qty='0', pending_receipt_qty='94', pending_return_qty='0', exception_qty='0', remaining='100', received_available='6')
choice = {**base_row, **raw, 'purchase_price':'10', 'received_qty':'20', 'pending_receipt_qty':'80', 'received_available':'20'}
scenes = ['edit','readonly','new','new-decimal','new-selection','new-selection-search','new-missing','new-above','new-idle','new-save']
if args.selection_only: scenes=['new-selection','new-selection-search','new-selection-decimal']
if args.scenes: scenes=args.scenes.split(',')

with sync_playwright() as p:
    browser = p.chromium.launch(channel='msedge', headless=True)
    for scene in scenes:
        context = browser.new_context(viewport=dict(width=1440,height=1000))
        draft = {**base_row, **raw}
        required = '4'
        next_qty, no_deduction_qty = '11', '6'
        if scene == 'new-one':
            draft.update(received_qty='0', received_available='0', pending_receipt_qty='100', return_qty='1')
            required, next_qty, no_deduction_qty = '1', '2', '0'
        elif scene == 'new-decimal':
            draft.update(qty='1', received_qty='0.1', pending_receipt_qty='0.9', remaining='1', received_available='0.1', return_qty='0.4')
            required, next_qty, no_deduction_qty = '0.3', '0.5', '0.1'
        elif scene == 'new-above':
            draft.update(received_qty='20', pending_receipt_qty='80', received_available='20', return_qty='110')
            required = '10'
        elif scene == 'new-idle':
            draft.update(received_qty='40', returned_qty='10', pending_receipt_qty='20', pending_return_qty='20', exception_qty='5', remaining='70', received_available='25', return_qty='35')
            required, next_qty, no_deduction_qty = '5', '36', '30'
        if scene.startswith('new'):
            preset = {**main_data, 'items':[draft]}
            if scene.startswith('new-selection'): preset['items'] = []
            if scene == 'new-missing': preset['items'][0].pop('received_available')
            context.add_init_script('sessionStorage.setItem("presetData:purchaseReturn", ' + json.dumps(json.dumps(preset,ensure_ascii=False)) + ')')
        page = context.new_page()
        errors, requests, posts = [], [], []
        page.on('pageerror',lambda e: errors.append(str(e)))
        def api(route):
            req=route.request
            parsed=urlparse(req.url)
            requests.append((req.method,parsed.path,parse_qs(parsed.query)))
            if req.method != 'GET':
                assert scene == 'new-save' and parsed.path.endswith('/tenant-purchase-returns/create'), ('unexpected business write',req.method,parsed.path)
                message = BytesParser(policy=policy.default).parsebytes(('Content-Type: '+req.headers['content-type']+'\r\n\r\n').encode()+req.post_data_buffer)
                fields = {part.get_param('name', header='content-disposition'):part.get_payload(decode=True).decode() for part in message.iter_parts()}
                posts.append(fields)
                data = main_data
            elif parsed.path.endswith('/tenant-purchase-returns/detail'):
                data=main_data
            elif '/available-order-items' in parsed.path:
                if args.backend_responses:
                    data=json.loads((args.backend_responses/('search.json' if parsed.path.endswith('/search') else 'list.json')).read_text(encoding='utf-8'))['data']
                else:
                    data={'items':[choice] if parsed.path.endswith('/search') else [dict(purchase_order_id='po-test',order_no='PO-TEST',children=[choice])],'total':1,'page':1,'page_size':20}
            elif parsed.path.endswith('/available-receipt-items-for-deduction'):
                data={'items':[dict(purchase_receipt_item_id='receipt-test',receipt_no='RK-TEST',product_code='P001',product_name='冲减验证产品',in_stock_qty='100',planned_in_stock_qty='100',warehouse_task_status=0)]}
                if scene == 'new-multiple':
                    data['items'].append({**data['items'][0], 'purchase_receipt_item_id':'receipt-test-2', 'receipt_no':'RK-TEST-2'})
            elif parsed.path.endswith('/items/deduction-records'):
                data={'records':[],'total':0}
            else:
                data=[]
            route.fulfill(status=200,content_type='application/json',body=json.dumps({'success':True,'data':data},ensure_ascii=False))
        page.route('**/api/v1/**',api)
        page.route('**/__purchase_return_deduction__*',lambda route: route.fulfill(content_type='text/html',body='<meta charset="UTF-8"><div id="app"></div><script type="module" src="/scripts/purchase-return-deduction-browser-harness.ts"></script>'))
        page.goto(args.base_url+'/__purchase_return_deduction__?scene='+scene)
        page.wait_for_load_state('networkidle')
        if scene.startswith('new-selection'):
            page.get_by_role('button',name=re.compile('新增退货明细')).first.click()
            picker=page.get_by_role('dialog',name='选择退货明细',exact=True)
            expect(picker).to_be_visible()
            if scene.endswith('-search'):
                picker.locator('.filter-form .el-input input').first.fill('后端' if args.backend_responses else '冲减')
                picker.get_by_role('button',name='查询',exact=True).click()
            expect(picker.locator('.el-table__body .el-table__row')).to_have_count(1)
            picker.locator('.el-table__body .el-checkbox').click()
            picker.locator('.el-input-number input').nth(1).fill('16.0001' if scene.endswith('-decimal') else '30')
            picker.locator('.el-input-number input').nth(1).press('Tab')
            picker.get_by_role('button',name='确定',exact=True).click()
        statuses=page.locator('.wms-detail-items .purchase-return-deduction-status')
        if not scene.startswith('new'):
            expect(statuses).to_have_count(4)
            for i,label in enumerate(['已冲减','无需冲减','状态待确认','已冲减']):
                expect(statuses.nth(i).locator('.el-tag')).to_have_text(label)
            expect(statuses.get_by_role('button',name='选择冲减',exact=True)).to_have_count(0)
            expect(statuses.get_by_role('button',name='调整',exact=True)).to_have_count(0)
            expect(statuses.get_by_role('button')).to_have_count(0)
            assert not any(path.endswith('/items/deduction-records') for _,path,_ in requests)
        else:
            expect(statuses).to_have_count(1)
            tag=statuses.locator('.el-tag')
            if scene == 'new-missing':
                expect(tag).to_have_text('状态待确认')
                expect(statuses.get_by_role('button')).to_have_count(0)
            else:
                expect(tag).to_have_text('待补冲减')
                statuses.get_by_role('button',name='选择冲减',exact=True).click()
                dialog=page.get_by_role('dialog',name='选择冲减入库明细',exact=True)
                expect(dialog).to_be_visible()
                if scene.startswith('new-selection'):
                    expect(dialog).to_contain_text('总可退余量：'+('96' if args.backend_responses else '100'))
                    expect(dialog).to_contain_text('已入库可用量：'+('16' if args.backend_responses else '20'))
                    expect(dialog).to_contain_text('空闲量：0')
                    required = '0.0001' if scene.endswith('-decimal') else '14' if args.backend_responses else '10'
                    expect(dialog).to_contain_text('需冲减数量：'+required)
                    assert any('/available-order-items' in path and (not scene.endswith('-search') or path.endswith('/search')) for _,path,_ in requests)
                else:
                    expect(dialog).to_contain_text('需冲减数量：'+required)
                    if scene == 'new-idle': expect(dialog).to_contain_text('空闲量：5')
                confirm = dialog.get_by_role('button',name='确认冲减',exact=True)
                quantity_input = dialog.locator('.el-input-number input').first
                if scene == 'new-multiple':
                    dialog.locator('.el-input-number input').nth(1).fill('2')
                    dialog.locator('.el-input-number input').nth(1).press('Tab')
                expect(confirm).to_be_disabled()
                # 单行上限为100，但本次所需冲减量更小；超出所需量必须提示并阻止确认。
                quantity_input.fill('3' if scene == 'new-multiple' else '45' if scene == 'new-one' else str(float(required) + 1))
                quantity_input.press('Tab')
                expect(dialog.get_by_role('alert')).to_contain_text('冲减数量合计不能大于需冲减数量 '+required)
                expect(dialog).not_to_contain_text('已满足冲减要求')
                expect(confirm).to_be_disabled()
                expect(dialog).to_be_visible()
                quantity_input.fill('2' if scene == 'new-multiple' else required)
                quantity_input.press('Tab')
                expect(confirm).to_be_enabled()
                expect(dialog.get_by_role('alert')).to_have_count(0)
                confirm.click()
                expect(tag).to_have_text('已补足')
                expect(statuses.get_by_role('button',name='调整',exact=True)).to_be_visible()
                qty=page.locator('.wms-detail-items .detail-col-return_qty input')
                if args.backend_responses:
                    expect(qty).to_have_value('16.0001' if scene.endswith('-decimal') else '30')
                    expect(page.locator('.wms-detail-items .detail-col-remaining input')).to_have_count(0)
                if scene == 'new-above':
                    qty.fill('100'); qty.press('Tab')
                    expect(tag).to_have_text('待补冲减')
                    statuses.get_by_role('button',name='选择冲减',exact=True).click()
                    expect(dialog).to_contain_text('需冲减数量：80')
                    dialog.get_by_role('button',name='取消',exact=True).click()
                    qty.fill('100.0001'); qty.press('Tab')
                    expect(tag).to_have_text('已补足')
                elif scene == 'new-save':
                    with page.expect_response(lambda response: response.request.method == 'POST' and response.url.endswith('/tenant-purchase-returns/create')):
                        page.get_by_role('button',name='保存',exact=True).click()
                    assert len(posts) == 1
                    lines = json.loads(posts[0]['items'])
                    assert lines[0]['receipt_item_deductions'] == [dict(purchase_receipt_item_id='receipt-test',deduction_qty='4')]
                    assert 'received_available' not in lines[0] and 'qty' not in lines[0]
                elif not scene.startswith('new-selection'):
                    qty.fill(next_qty); qty.press('Tab')
                    expect(tag).to_have_text('待补冲减')
                    qty.fill(no_deduction_qty); qty.press('Tab')
                    expect(tag).to_have_text('无需冲减')
                    expect(statuses.get_by_role('button')).to_have_count(0)
                    qty.fill(draft['return_qty']); qty.press('Tab')
                    expect(tag).to_have_text('已补足')
                expect(statuses.get_by_role('button',name='查看冲减记录',exact=True)).to_have_count(0)
        assert not errors,errors
        page.screenshot(path=str(artifacts/f'{scene}.png'),full_page=True)
        context.close()
        print('PASS',scene,': states, formula branches, actions; all business requests intercepted')
    browser.close()
