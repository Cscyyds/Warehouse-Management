"""四类仓储批量操作的真实 Vue/Element Plus 浏览器回归；所有业务 API 均被拦截，无业务写入。"""
import argparse
import json
from pathlib import Path
from urllib.parse import parse_qs, urlparse, urljoin
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser()
parser.add_argument('--base-url', default='http://localhost:3000')
parser.add_argument('--browser-channel', default='msedge')
args = parser.parse_args()
ROOT = Path(__file__).resolve().parents[1]
ARTIFACTS = ROOT / 'tmp' / 'warehouse-import-review'
ARTIFACTS.mkdir(parents=True, exist_ok=True)
SCENES = {
    'warehouse': ('仓库批量创建', '仓库创建记录', '/api/v1/tenant-warehouses/import', '提交创建'),
    'location': ('货位批量创建', '货位创建记录', '/api/v1/tenant-locations/import', '提交创建'),
    'product-position-bind': ('产品批量绑定位置', '位置绑定记录', '/api/v1/tenant-products/positions/import', '提交绑定'),
    'plastic-box-position-bind': ('塑料盒批量绑定位置', '位置绑定记录', '/api/v1/tenant-plastic-boxes/positions/import', '提交绑定'),
}


class Fixture:
    def __init__(self, kind):
        self.kind, self.mode, self.reads = kind, 'success', 0
        self.requests = []

    def task(self, task_id, status):
        return dict(import_task_id=task_id, task_type=self.kind.upper().replace('-', '_'), task_type_name=self.kind,
                    status=status, status_name=status, is_finished=status in ['SUCCESS', 'FAILED_VALIDATION', 'FAILED_SYSTEM'],
                    file_name='批量仓储测试.xlsx', file_url=None, file_size=100, total_count=12 if status == 'FAILED_VALIDATION' else 3,
                    order_total=None, item_total=None, processed_count=1 if status == 'VALIDATING' else 12 if status == 'FAILED_VALIDATION' else 3,
                    success_count=3 if status == 'SUCCESS' else 0, error_count=12 if status == 'FAILED_VALIDATION' else 0,
                    has_error=status == 'FAILED_VALIDATION', error_message='服务暂不可用，请先查询任务记录。' if status == 'FAILED_SYSTEM' else None,
                    latest_errors=[], created_by_name='测试员工', created_at='2026-11-30 10:00:00', updated_at=None, started_at=None, finished_at=None,
                    result_stats=dict(created_count=3) if self.kind == 'product-position-bind' else dict(bound_count=0, updated_count=1, unchanged_count=2, inherited_count=2) if self.kind == 'plastic-box-position-bind' else None)

    def handle(self, route):
        req = route.request
        parsed = urlparse(req.url)
        query = parse_qs(parsed.query)
        self.requests.append((req.method, parsed.path, query))
        def reply(data, status=200):
            route.fulfill(status=status, content_type='application/json', body=json.dumps(data, ensure_ascii=False))
        if req.method == 'POST':
            assert parsed.path == SCENES[self.kind][2]
            assert 'multipart/form-data; boundary=' in req.headers.get('content-type', '')
            assert b'name="file"' in req.post_data_buffer
            if self.mode == 'quick':
                reply(dict(success=False, message='缺少必填表头', data=dict(total_rows=0, valid_count=0, invalid_count=1, errors=[dict(row=1, name='表头', reason='缺少货位编号列')]))); return
            if self.mode == '503':
                reply(dict(detail='原文件保存失败，请稍后重试。'), 503); return
            reply(dict(success=True, message='任务已提交', data={**self.task('submitted', 'PENDING'), 'query_api': f'/api/v1/import-tasks/{self.kind}/list', 'detail_api': f'/api/v1/import-tasks/{self.kind}/detail'})); return
        if parsed.path.endswith('/list'):
            assert parsed.path == f'/api/v1/import-tasks/{self.kind}/list'
            page, size = int(query.get('page', ['1'])[0]), min(5, int(query.get('page_size', ['10'])[0]))
            reply(dict(success=True, data=dict(list=[self.task(f'history-{page}', 'FAILED_VALIDATION')], total=12, page=page, page_size=size))); return
        if parsed.path.endswith('/detail'):
            assert parsed.path == f'/api/v1/import-tasks/{self.kind}/detail'
            if self.mode == '403':
                reply(dict(detail='没有查询权限'), 403); return
            task_id = query['import_task_id'][0]
            if task_id == 'submitted':
                self.reads += 1
                # 服务端缩小分页后客户端会同步分页参数；保持校验态到下一次定时查询。
                status = 'VALIDATING' if self.reads <= 2 else 'WRITING' if self.reads == 3 else 'SUCCESS'
            else:
                status = 'FAILED_SYSTEM' if self.mode == 'system' else 'FAILED_VALIDATION'
            data = self.task(task_id, status)
            page, size = int(query.get('error_page', ['1'])[0]), min(5, int(query.get('error_page_size', ['50'])[0]))
            total = 12 if status == 'FAILED_VALIDATION' else 0
            data.update(total_rows=data['total_count'], valid_count=0, invalid_count=total, error_total=total, error_page=page, error_page_size=size,
                        errors=[dict(row=i + 2, name=f'错误行{i + 1}', reason=f'第{i + 2}行：货位名称与编号不匹配') for i in range((page-1)*size, min(page*size, total))])
            reply(dict(success=True, data=data)); return
        # 请求若误发到其他业务接口，直接让测试失败。
        raise AssertionError((req.method, parsed.path))


def open_page(browser, kind, extra=''):
    context = browser.new_context(viewport=dict(width=1440, height=1000))
    fixture = Fixture(kind)
    context.route('**/api/v1/**', fixture.handle)
    context.route('**/__warehouse_import_test__*', lambda route: route.fulfill(content_type='text/html', body='<html lang="zh"><body><div id="test-app"></div><script type="module" src="/scripts/warehouse-import-browser-harness.ts"></script></body></html>'))
    page = context.new_page()
    page.set_default_timeout(10000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(f'{args.base_url}/__warehouse_import_test__?types={kind}{extra}')
    page.wait_for_load_state('networkidle')
    assert not errors, errors
    return context, page, fixture, errors


def choose_file(page, name='测试.xlsx', content=b'fixture-xlsx'):
    page.locator('input[type=file]').set_input_files(dict(name=name, mimeType='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer=content))


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, channel=args.browser_channel)
    for kind, (title, records, _, submit) in SCENES.items():
        context, page, fixture, errors = open_page(browser, kind)
        page.get_by_role('button', name=title, exact=True).click()
        expect(page.get_by_role('dialog')).to_be_visible()
        link = page.get_by_role('link', name='下载模板')
        response = page.request.get(urljoin(page.url, link.get_attribute('href')))
        assert response.status == 200 and response.body()[:2] == b'PK'
        assert response.body() == (ROOT / 'public' / link.get_attribute('href').lstrip('/')).read_bytes()
        assert page.locator('input[type=file]').get_attribute('accept') == '.xlsx'
        choose_file(page, '错误格式.xls')
        expect(page.get_by_role('button', name=submit, exact=True)).to_be_disabled()
        assert not fixture.requests
        choose_file(page)
        page.get_by_role('button', name=submit, exact=True).click()
        expect(page.get_by_text('正在校验文件', exact=True)).to_be_visible()
        expect(page.locator('#completion-count')).to_have_text('0')
        expect(page.get_by_text('校验通过，正在写入', exact=True)).to_be_visible(timeout=10000)
        expect(page.locator('#completion-count')).to_have_text('0')
        expect(page.locator('#completion-count')).to_have_text('1', timeout=10000)
        if kind == 'plastic-box-position-bind':
            expect(page.get_by_text('新绑定 0，长度更新 1，无变化 2，其中继承位置长度 2', exact=True)).to_be_visible()
        page.get_by_role('button', name='刷新状态', exact=True).click()
        page.wait_for_load_state('networkidle')
        expect(page.locator('#completion-count')).to_have_text('1')
        assert len([r for r in fixture.requests if r[0] == 'POST']) == 1
        page.get_by_role('button', name='返回导入记录', exact=True).click()
        expect(page.get_by_role('button', name='查看详情', exact=True)).to_be_visible()
        page.locator('.task-pagination .btn-next').click()
        expect(page.locator('.task-pagination .number.is-active')).to_have_text('2')
        page.get_by_role('button', name='查看详情', exact=True).click()
        expect(page.get_by_text('本次导入全部驳回，未写入数据。请修正异常行后重新上传。', exact=True)).to_be_visible()
        expect(page.get_by_text('错误行1', exact=True)).to_be_visible()
        page.locator('.error-pagination .btn-next').click()
        expect(page.get_by_text('错误行6', exact=True)).to_be_visible()
        assert any(q.get('page') == ['2'] and q.get('page_size') == ['5'] for m, path, q in fixture.requests if path.endswith('/list'))
        assert any(q.get('error_page') == ['2'] and q.get('error_page_size') == ['5'] for m, path, q in fixture.requests if path.endswith('/detail'))
        if kind == 'plastic-box-position-bind':
            page.screenshot(path=str(ARTIFACTS / 'plastic-box-errors.png'), full_page=True)
        page.get_by_role('button', name='修正后重新上传', exact=True).click()
        fixture.mode = 'quick'
        choose_file(page)
        page.get_by_role('button', name=submit, exact=True).click()
        expect(page.get_by_text('缺少货位编号列', exact=True)).to_be_visible()
        expect(page.get_by_role('button', name=submit, exact=True)).to_be_enabled()
        fixture.mode = '503'
        page.get_by_role('button', name=submit, exact=True).click()
        expect(page.get_by_text('尚未确认任务是否已受理，请先查看导入记录再决定是否重新上传，避免重复导入。', exact=True)).to_be_visible()
        expect(page.get_by_role('button', name=submit, exact=True)).to_be_disabled()
        assert len([r for r in fixture.requests if r[0] == 'POST']) == 3
        page.get_by_role('button', name='关闭', exact=True).click()
        page.get_by_role('button', name=title, exact=True).click()
        expect(page.get_by_role('button', name=submit, exact=True)).to_be_disabled()
        assert not errors, errors
        context.close()
        print(f'PASS {kind}: template, upload, polling, completion, actual pagination, quick errors, 503 duplicate protection')

    context, page, fixture, errors = open_page(browser, 'warehouse,location', '&denied=location')
    expect(page.get_by_role('button', name='仓库批量创建', exact=True)).to_be_visible()
    expect(page.get_by_role('button', name='货位批量创建', exact=True)).to_have_count(0)
    expect(page.get_by_role('button', name='货位创建记录', exact=True)).to_have_count(0)
    context.close()
    context, page, fixture, errors = open_page(browser, 'warehouse,location', '&noPermissions=true')
    expect(page.locator('.test-actions button')).to_have_count(0)
    assert not fixture.requests
    context.close()
    print('PASS permission isolation: denied kind and unassigned role hide both upload and records')

    context, page, fixture, errors = open_page(browser, 'warehouse')
    fixture.mode = '403'
    page.get_by_role('button', name='仓库创建记录', exact=True).click()
    page.get_by_role('button', name='查看详情', exact=True).click()
    expect(page.get_by_text('状态更新失败：没有查询权限', exact=True)).to_be_visible()
    count = len(fixture.requests)
    page.wait_for_timeout(2300)
    assert len(fixture.requests) == count and not errors, (fixture.requests, errors)
    context.close()
    print('PASS 403 query stops polling')
    browser.close()
print(f'Browser regression passed; artifacts: {ARTIFACTS}')
