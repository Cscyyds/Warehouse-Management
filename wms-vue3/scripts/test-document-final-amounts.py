"""四类单据只读详情回归，全部业务接口由 fixture 拦截，不读写真实业务数据。"""
import argparse
import json
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser()
parser.add_argument('--base-url', default='http://localhost:3000')
parser.add_argument('--cases', help='只运行指定场景，格式 scene:case，多个以逗号分隔')
args = parser.parse_args()
artifacts = Path(__file__).resolve().parents[1] / 'tmp' / 'document-final-amounts'
artifacts.mkdir(parents=True, exist_ok=True)

def original(sales):
    return {
        ('sales_order_id' if sales else 'purchase_order_id'): 'order-1',
        ('total_sales_amount' if sales else 'order_amount'): '300.00',
        'total_tax_amount': '0.00', 'rounding_amount': '0.00',
        'use_gift_amount': '30.00', 'use_prepayment_amount': '54.00',
        ('receivable_amount' if sales else 'payable_amount'): '216.00',
        'customer_id': 'customer-1', 'supplier_id': 'supplier-1',
        'items': [{
            ('sales_order_item_id' if sales else 'purchase_order_item_id'): f'item-{i}',
            ('line_receivable_amount' if sales else 'payable_amount'): f'{amount}.00',
            'line_use_gift_amount': f'{amount // 10}.00', 'line_sales_amount': f'{amount}.00',
            'amount': f'{amount}.00', 'discount_price': f'{amount}.00', 'purchase_price': f'{amount}.00',
            'qty': '1', 'product_id': f'product-{i}', 'product_code': f'P00{i}',
            'product_name': f'金额验证产品{i + 1}', 'tax_rate': '0',
        } for i, amount in enumerate([100, 200])],
    }

def returned(sales):
    return {
        ('sales_return_id' if sales else 'purchase_return_id'): 'fixture',
        ('sales_order_id' if sales else 'purchase_order_id'): 'order-1',
        'return_method': 'RETURN_AND_REFUND', 'payment_method': '退货退款', 'payment_method_value': 'RETURN_AND_REFUND',
        'return_amount': '72.00', 'refund_prepayment_amount': '18.00', 'refund_gift_amount': '10.00',
        'customer_id': 'customer-1', 'supplier_id': 'supplier-1',
        'items': [{
            ('sales_return_item_id' if sales else 'purchase_return_item_id'): f'return-{i}',
            ('sales_order_item_id' if sales else 'purchase_order_item_id'): f'item-{i}',
            ('amount' if sales else 'return_amount'): '45.00' if sales else '50.00',
            'return_tax_amount': '5.00', 'return_gift_amount': '5.00',
            'return_qty': '10' if sales else '0', 'planned_return_qty': '10', 'return_price': '5.00',
            'product_id': f'product-{i}', 'product_code': f'P00{i}', 'product_name': f'退款验证产品{i + 1}',
            'deducted_receipt_qty': '0', 'product_status': '完好',
        } for i in [0, 1]],
    }

cases = [(scene, 'normal') for scene in ['salesOrder', 'purchaseOrder', 'salesReturn', 'purchaseReturn']]
cases += [('salesReturn', 'source-failed'), ('purchaseReturn', 'source-missing'),
          ('salesOrder', 'restricted'), ('purchaseOrder', 'mismatch'),
          ('salesReturn', 'return-only'), ('purchaseReturn', 'refund-only'),
          ('purchaseOrder', 'penny-rounding')]
if args.cases:
    cases = [case for case in cases if ':'.join(case) in args.cases.split(',')]

with sync_playwright() as p:
    browser = p.chromium.launch(channel='msedge', headless=True)
    for scene, case in cases:
        sales = scene.startswith('sales')
        is_return = scene.endswith('Return')
        data = returned(sales) if is_return else original(sales)
        source = original(sales)
        expected = ['36.00', '36.00'] if is_return else ['72.00', '144.00']
        total = '72.00' if is_return else '216.00'
        if case in ['source-failed', 'source-missing', 'restricted', 'mismatch']:
            expected, total = ['—', '—'], None
        if case == 'source-missing':
            del source['items'][0]['line_use_gift_amount']
        elif case == 'restricted':
            data['restricted_sensitive_fields'] = [{'field_id': 'test-price', 'param_names': ['items[].line_receivable_amount']}]
        elif case == 'mismatch':
            data['payable_amount'] = '215.99'
        elif case == 'return-only':
            data['return_method'] = 'RETURN_ONLY'
            data['return_amount'] = data['refund_prepayment_amount'] = data['refund_gift_amount'] = '0.00'
            expected, total = ['0.00', '0.00'], '0.00'
        elif case == 'refund-only':
            data['payment_method'] = '仅退款'; data['payment_method_value'] = 'REFUND_ONLY'
        elif case == 'penny-rounding':
            data['items'] = [dict(data['items'][0], purchase_order_item_id=f'cent-{i}', amount='0.01', payable_amount='0.01', purchase_price='0.01', line_use_gift_amount='0.00') for i in range(3)]
            data.update(order_amount='0.03', payable_amount='0.02', use_gift_amount='0.00', use_prepayment_amount='0.01')
            expected, total = ['0.00', '0.01', '0.01'], '0.02'
        context = browser.new_context(viewport={'width': 1600, 'height': 1050})
        page = context.new_page()
        errors, sources, writes = [], [], []
        page.on('pageerror', lambda error: errors.append(str(error)))

        def api(route):
            request = route.request
            path = urlparse(request.url).path
            if request.method != 'GET':
                writes.append(path)
                route.abort()
                return
            if path.endswith('/tenant-sales-returns/detail') or path.endswith('/tenant-purchase-returns/detail'):
                payload = data
            elif path.endswith('/tenant-sales-orders/detail') or path.endswith('/tenant-purchase-orders/detail'):
                if is_return:
                    sources.append(path)
                    if case == 'source-failed':
                        route.fulfill(status=500, content_type='application/json', body=json.dumps({'detail': 'fixture source unavailable'}))
                        return
                payload = source if is_return else data
            elif path.endswith('/tenant-products/detail'):
                payload = {'available_stock': '100', 'suppliers': []}
            else:
                payload = []
            route.fulfill(status=200, content_type='application/json', body=json.dumps({'success': True, 'data': payload}, ensure_ascii=False))

        page.route('**/api/v1/**', api)
        page.route('**/__document_final_amounts__*', lambda route: route.fulfill(content_type='text/html', body='<meta charset="UTF-8"><div id="app"></div><script type="module" src="/scripts/document-final-amounts-browser-harness.ts"></script>'))
        page.goto(f'{args.base_url}/__document_final_amounts__?type={scene}')
        page.wait_for_load_state('networkidle')
        tab = page.get_by_role('tab', name='退货明细' if is_return else '订单明细', exact=True)
        if tab.count():
            tab.click()
        cells = page.locator('.el-table__body .document-final-amount .final-amount')
        expect(cells).to_have_text(expected)
        if scene == 'salesReturn':
            readonly_inputs = page.locator('.return-detail-table input:enabled:not([type="hidden"])')
            if readonly_inputs.count():
                print('Unexpected editable input:', readonly_inputs.evaluate_all('(nodes) => nodes.map(node => node.outerHTML)'))
            expect(readonly_inputs).to_have_count(0)
            expect(page.locator('.return-detail-table .wms-table-actions')).to_have_count(0)
        cells.first.scroll_into_view_if_needed()
        cells.first.hover()
        tooltip = page.get_by_role('tooltip').filter(has_text='本列合计' if total is not None else ('读取失败' if case == 'source-failed' else '无法计算' if case == 'source-missing' else '权限限制' if case == 'restricted' else '不一致'))
        expect(tooltip).to_be_visible()
        if total is not None:
            expect(tooltip).to_contain_text('本列合计 '+total)
        assert not writes, writes
        assert not errors, errors
        assert len(sources) == (1 if is_return and case != 'return-only' else 0), sources
        page.screenshot(path=str(artifacts/f'{scene}-{case}.png'), full_page=True)
        context.close()
        print('PASS', scene, case, expected)
    browser.close()
