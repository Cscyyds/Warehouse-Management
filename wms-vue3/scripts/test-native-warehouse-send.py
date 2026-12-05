"""真实三单页面的发送回归；拦截全部 API，不修改本地业务数据。"""
import argparse
import json
from email import policy
from email.parser import BytesParser
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--base-url', default='http://localhost:3000')
parser.add_argument('--channel', default='msedge')
args = parser.parse_args()
DOCS = ['production-picking', 'production-return', 'finished-goods-stockin']


class Fixture:
    def __init__(self):
        self.writes = []
        self.reads = 0
        self.mode = 'ready'
        self.manage = True

    def handle(self, route):
        request = route.request
        path = urlparse(request.url).path
        if not path.startswith(('/api/', '/scanner-api/')):
            if urlparse(request.url).netloc == urlparse(args.base_url).netloc:
                route.continue_()
            else:
                route.abort()
            return

        def reply(data, status=200, message='模拟接口'):
            route.fulfill(status=status, content_type='application/json', body=json.dumps({
                'success': status == 200, 'code': status, 'message': message, 'data': data,
            }, ensure_ascii=False))

        if request.method != 'GET':
            assert path.endswith('/warehouse/send'), f'Unexpected write: {path}'
            assert 'multipart/form-data' in request.headers['content-type']
            mime = BytesParser(policy=policy.default).parsebytes(
                f"Content-Type: {request.headers['content-type']}\r\n\r\n".encode() + request.post_data_buffer)
            fields = {p.get_param('name', header='content-disposition'): p.get_payload(decode=True).decode()
                      for p in mime.iter_parts()}
            self.writes.append((path, fields))
            if self.mode in ('retry', 'stale'):
                reply({'error_code': 'VERSION_CONFLICT' if self.mode == 'stale' else 'TEMPORARY_ERROR'},
                      409 if self.mode == 'stale' else 503, '单据版本已更新' if self.mode == 'stale' else '请求失败，请重试')
            else:
                self.mode = 'sent'
                reply({'updated_count': 2, 'replayed': False}, message='发送仓库成功')
        elif path.endswith('/my-permissions'):
            codes = ['perm_production_native_view'] + (['perm_production_native_manage'] if self.manage else [])
            reply({'menus': [{'menu_id': 'menu_production', 'menu_name': '生产管理', 'buttons': [
                {'button_id': 'native', 'button_name': '本地生产',
                 'permissions': [{'perm_code': code} for code in codes]},
            ]}]})
        elif path.endswith('/tenant-trade/mode'):
            reply({'purchase_sales_mode': 'NATIVE', 'production_module_enabled': True,
                   'purchase_sales_module_enabled': True})
        elif path.endswith('/my-profile'):
            reply({'tenant_mode': 'LOCAL', 'tenant_mode_revision': 1, 'available_modules': ['PRODUCTION']})
        elif path.endswith('/tenant-production/overview'):
            reply({'enabled': True, 'channel_code': 'WMS_NATIVE', 'docs': []})
        elif '/tenant-production-native/' in path:
            self.reads += 1
            doc = path.split('/tenant-production-native/')[1].split('/')[0]
            rows = [dict(bill_id=f'{doc}-{i}', bill_no=f'TEST-{i}', version=i + 2,
                         bill_date='2026-12-01', audit_status=0 if self.mode == 'mixed' and i == 2 else 1,
                         warehouse_status=1 if self.mode == 'sent' else 0, business_status='NORMAL',
                         allowed_actions={'can_send': self.mode != 'sent' and not (self.mode == 'mixed' and i == 2),
                                          'can_audit': self.mode == 'mixed' and i == 2}) for i in (1, 2)]
            reply({'items': rows, 'total': 2, 'page': 1, 'page_size': 20})
        else:
            reply({})


def settle(page):
    page.wait_for_load_state('networkidle')


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, channel=args.channel)
    try:
        for doc in DOCS:
            fixture = Fixture()
            context = browser.new_context(viewport={'width': 1440, 'height': 900}, service_workers='block')
            context.add_init_script("""{
              const token = 'mock.' + btoa(JSON.stringify({exp: Math.floor(Date.now()/1000)+3600})) + '.test';
              for (const key of ['token', 'wms_token']) localStorage.setItem(key, token);
              localStorage.setItem('auth_kind', 'wms');
            }""")
            context.route('**/*', fixture.handle)
            page = context.new_page()
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.goto(f'{args.base_url}/production/native/{doc}')
            settle(page)
            expect(page.locator('.panel-header h3')).to_be_visible()
            expect(page.locator('.el-table__body .el-table__row')).to_have_count(2)
            # 顶部按钮必须始终可见，未选单据时禁用。
            toolbar = page.locator('.panel-header')
            send = toolbar.get_by_role('button', name='发送仓库', exact=True)
            expect(send).to_be_visible()
            expect(send).to_be_disabled()
            page.locator('thead .el-checkbox').first.click()
            expect(send).to_be_enabled()
            send.click()
            dialog = page.get_by_role('dialog', name='批量发送仓库', exact=True)
            expect(dialog).to_contain_text('2 张单据')
            dialog.get_by_role('button', name='确认', exact=True).click()
            expect(dialog).not_to_be_visible()
            settle(page)
            assert len(fixture.writes) == 1
            path, fields = fixture.writes[0]
            assert path == f'/api/v1/tenant-production-native/{doc}/warehouse/send'
            assert set(fields) == {'items', 'request_id'}
            assert fields['request_id']
            assert json.loads(fields['items']) == [
                {'bill_id': f'{doc}-1', 'expected_version': 3},
                {'bill_id': f'{doc}-2', 'expected_version': 4},
            ]
            expect(send).to_be_disabled()
            assert fixture.reads >= 2, '发送成功后必须重新加载列表'

            # 混选未审核单据须阻断整批，不能静默只发送部分。
            fixture.mode = 'mixed'
            page.reload()
            settle(page)
            page.locator('thead .el-checkbox').first.click()
            send.click()
            expect(page.get_by_role('dialog')).to_contain_text('不允许发送仓库')
            assert len(fixture.writes) == 1
            page.get_by_role('dialog').get_by_role('button', name='知道了', exact=True).click()

            # 可重试失败保留弹窗与 request_id；成功后刷新。
            fixture.mode = 'retry'
            page.reload()
            settle(page)
            page.locator('thead .el-checkbox').first.click()
            send.click()
            dialog.get_by_role('button', name='确认', exact=True).click()
            expect(dialog.locator('.el-alert')).to_be_visible()
            previous = fixture.writes[-1][1]
            fixture.mode = 'ready'
            dialog.get_by_role('button', name='确认', exact=True).click()
            expect(dialog).not_to_be_visible()
            assert fixture.writes[-1][1] == previous, '重试须复用同一幂等键和版本'

            # 并发版本冲突关闭旧弹窗并重读列表。
            fixture.mode = 'stale'
            page.reload()
            settle(page)
            reads = fixture.reads
            page.locator('thead .el-checkbox').first.click()
            send.click()
            dialog.get_by_role('button', name='确认', exact=True).click()
            expect(dialog).not_to_be_visible()
            expect(page.get_by_role('dialog', name='操作失败', exact=True)).to_contain_text('单据已更新')
            settle(page)
            assert fixture.reads > reads

            # 仅查询权限的员工不得看到发送入口。
            fixture.manage = False
            page.reload()
            settle(page)
            expect(send).not_to_be_visible()
            assert not errors, errors
            context.close()
            print(f'PASS {doc}: toolbar, payload, refresh, state guard, retry, version conflict, permissions')
    finally:
        browser.close()
