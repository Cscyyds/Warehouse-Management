"""Real Vue pages with intercepted APIs; no real business data is read or written.

Usage: python scripts/test-organization-profile.py [base_url] [browser_executable]
"""
import re
import sys
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from playwright.sync_api import expect, sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:3000'
BROWSER = sys.argv[2] if len(sys.argv) > 2 else None
OUTPUT = Path(__file__).resolve().parents[1] / 'tmp' / 'organization-profile'
OUTPUT.mkdir(parents=True, exist_ok=True)
ORG = dict(org_code='org_test', org_name='仓库', org_type='DEPARTMENT', parent_id='parent',
           org_full_name='仓储部', leader_name='张三', contact_address='地址', email='a@example.com',
           post_code='100000', remark='原备注', status=1, sort_no=10)
USER = dict(user_id='user_self', user_name='本人', external_code='E001', office_phone='010',
            email='a@example.com', mobile='13800000000', role_id='', avatar_url=None)

def field(page, label):
    return page.locator('.el-form-item').filter(
        has=page.locator('.el-form-item__label', has_text=re.compile('^' + label + '[：:]?$'))
    ).locator('input,textarea').first

scenarios = ['org-create', 'org-remark', 'org-null-remark', 'org-reset', 'org-clear', 'org-zero', 'org-parent', 'org-422',
             'org-blocked', 'org-detail-failure', 'profile-save', 'profile-reset',
             'profile-empty', 'profile-duplicate', 'profile-session', 'profile-load-failure',
             'profile-mixed-forbidden']

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, **({'executable_path': BROWSER} if BROWSER else {}))
    for scenario in scenarios:
        context = browser.new_context(service_workers='block', viewport={'width': 1440, 'height': 1000})
        page = context.new_page()
        page.set_default_timeout(10000)
        writes, errors = [], []
        page.on('pageerror', lambda error: errors.append(str(error)))

        def intercept(route):
            parsed = urlsplit(route.request.url)
            path = parsed.path
            if path == '/__organization-profile':
                route.fulfill(content_type='text/html', body='<html><body></body></html>')
                return
            if path.startswith('/api/'):
                data = {}
                status = 200
                success = True
                if route.request.method == 'POST':
                    form = {key: values[0] for key, values in parse_qs(route.request.post_data or '', keep_blank_values=True).items()}
                    writes.append((path, form))
                    assert 'application/x-www-form-urlencoded' in route.request.headers.get('content-type', '')
                    assert path in ['/api/v1/tenant-orgs', '/api/v1/tenant-orgs/update', '/api/v1/tenant-users/profile/update', '/api/v1/tenant-users/me/external-code/update']
                    if path.startswith('/api/v1/tenant-orgs'):
                        data = {**ORG, **form}
                        if scenario == 'org-422':
                            status, success = 422, False
                            data = [dict(loc=['body', 'email'], msg='邮箱格式不正确（服务端校验）')]
                        elif scenario == 'org-blocked':
                            status, success, data = 400, False, '当前已存在相同的组织简称'
                    elif path == '/api/v1/tenant-users/me/external-code/update':
                        assert set(form) == {'external_code'}, 'self-code API must not send any target ID or management field'
                        data = {'user_id': 'user_self', 'external_code': form['external_code']}
                        if scenario == 'profile-duplicate':
                            status, success, data = 400, False, '员工代号已存在，请更换'
                    else:
                        assert form['target_user_id'] == 'user_self', 'must use /me identity, not stale local ID'
                        assert 'external_code' not in form, 'employee code must never use the HR API'
                        # 普通员工没有人事管理权限，旧接口始终拒绝。
                        status, success, data = 403, False, '权限不足，无法执行该操作'
                elif path.endswith('/tenant-orgs/detail'):
                    org = dict(ORG)
                    if scenario == 'org-null-remark':
                        org.update(**{key: None for key in ['org_full_name', 'leader_name', 'contact_address', 'email', 'post_code', 'remark']})
                    data = {'total': 1, 'org': org}
                    if scenario == 'org-detail-failure':
                        status, success, data = 500, False, '加载失败'
                elif path.endswith('/tenant-orgs/query'):
                    data = {'total': 1, 'org': [dict(org_code='parent', name='上级机构')]}
                elif path.endswith('/tenant-enum-mappings'):
                    data = {'items': [dict(mapping_id='d', input_value='部门', standard_value='DEPARTMENT', display_label='部门', is_canonical=1, sort_no=0)]}
                elif path.endswith('/tenant-users/me'):
                    data = USER
                    if scenario == 'profile-load-failure':
                        status, success, data = 403, False, '无法读取本人资料'
                elif 'purposes' in path:
                    data = {'supported_channels': ['EMAIL']}
                route.fulfill(status=status, json={'success': success, 'message': '操作成功' if success else '操作失败', 'data': data})
                return
            if parsed.netloc != urlsplit(BASE).netloc:
                route.abort()
            else:
                route.continue_()

        context.route('**/*', intercept)
        page.goto(BASE + '/__organization-profile')
        path = '/profile' if scenario.startswith('profile-') else '/common/add?type=organization'
        if scenario.startswith('org-') and scenario != 'org-create':
            path += '&id=org_test&mode=edit'
        if scenario == 'org-detail-failure':
            page.evaluate("sessionStorage.setItem('editData:organization', JSON.stringify({org_code:'org_test', org_name:'不完整缓存'}))")
        page.evaluate("async path => { const h = await import('/scripts/organizationProfileUiHarness.ts'); await h.mountOrganizationProfileFixture(path) }", path)
        page.wait_for_load_state('networkidle')
        save = page.get_by_role('button', name='保存', exact=True)
        if scenario.endswith('failure'):
            expect(save).to_be_disabled()
        elif scenario.startswith('profile-'):
            code = field(page, '员工代号')
            expect(code).to_have_value('E001')
            code.fill(' E002 ')
            if scenario == 'profile-mixed-forbidden':
                field(page, '用户昵称').fill('新昵称')
            if scenario == 'profile-reset':
                page.get_by_role('button', name='还原', exact=True).click()
                expect(code).to_have_value('E001')
                save.click()
                expect(page.get_by_text('未检测到可保存的变更', exact=True)).to_be_visible()
                assert not writes
            elif scenario == 'profile-empty':
                code.fill('   ')
                save.click()
                expect(page.get_by_text('员工代号不能为空', exact=True)).to_be_visible()
                assert not writes
            elif scenario == 'profile-session':
                page.evaluate("localStorage.setItem('token', 'another-session')")
                save.click()
                expect(page.get_by_text('当前账号已变化或本人信息未加载，请重新打开个人中心', exact=True)).to_be_visible()
                assert not writes
            else:
                save.click()
                if scenario == 'profile-mixed-forbidden':
                    expect(page.get_by_text('员工代号已保存；其他资料未全部保存，请核对提示后重试', exact=True)).to_be_visible()
                    expect(code).to_have_value('E002')
                    expect(field(page, '用户昵称')).to_have_value('新昵称')
                    assert len(writes) == 2
                    page.get_by_role('button', name='知道了', exact=True).click()
                    page.get_by_role('button', name='还原', exact=True).click()
                    expect(code).to_have_value('E002')
                    expect(field(page, '用户昵称')).to_have_value('本人')
                    save.click()
                    expect(page.get_by_text('未检测到可保存的变更', exact=True)).to_be_visible()
                    assert len(writes) == 2
                elif scenario == 'profile-duplicate':
                    expect(page.get_by_text('该员工代号已被使用，请更换', exact=True)).to_be_visible()
                    expect(code).to_have_value(' E002 ')
                else:
                    expect(page.get_by_text('保存成功', exact=True)).to_be_visible()
                    expect(code).to_have_value('E002')
                    page.get_by_role('button', name='还原', exact=True).click()
                    expect(code).to_have_value('E002')
                assert writes[0] == ('/api/v1/tenant-users/me/external-code/update', {'external_code': 'E002'})
                if scenario != 'profile-mixed-forbidden':
                    assert len(writes) == 1
        else:
            if scenario == 'org-create':
                field(page, '机构简称').fill('新机构')
                page.locator('.el-form-item').filter(has=page.locator('.el-form-item__label', has_text='机构类型')).locator('.el-select').click()
                page.get_by_role('option', name='部门', exact=True).click()
                field(page, '电子邮箱').fill('   ')
            elif scenario in ['org-remark', 'org-null-remark']:
                field(page, '备注信息').fill('新备注')
            elif scenario == 'org-reset':
                field(page, '机构全称').fill('临时修改')
                field(page, '电子邮箱').fill('')
                page.get_by_role('button', name='重置', exact=True).click()
                expect(field(page, '机构全称')).to_have_value('仓储部')
                expect(field(page, '电子邮箱')).to_have_value('a@example.com')
            elif scenario == 'org-clear':
                for label in ['机构全称', '负责人', '联系地址', '电子邮箱', '邮政编码', '备注信息']:
                    field(page, label).fill('   ')
            elif scenario == 'org-zero':
                field(page, '排序号').fill('0')
                page.locator('.el-radio').filter(has_text='停用').click()
            elif scenario == 'org-parent':
                item = page.locator('.el-form-item').filter(has=page.locator('.el-form-item__label', has_text='上级机构'))
                item.hover()
                item.locator('.el-select__clear').click()
            elif scenario == 'org-422':
                field(page, '电子邮箱').fill('valid@example.com')
            elif scenario == 'org-blocked':
                field(page, '机构简称').fill('重复机构')
            save.click()
            if scenario == 'org-422':
                expect(page.get_by_text('邮箱格式不正确（服务端校验）', exact=True)).to_be_visible()
                expect(field(page, '电子邮箱')).to_have_value('valid@example.com')
            elif scenario == 'org-blocked':
                expect(page.get_by_text(re.compile('当前已存在相同的组织简称'))).to_be_visible()
                expect(field(page, '机构简称')).to_have_value('重复机构')
            else:
                expect(page.get_by_text('保存成功', exact=True)).to_be_visible()
            if scenario == 'org-reset':
                assert not writes
                assert not errors, errors
                print('PASS ' + scenario, flush=True)
                context.close()
                continue
            assert len(writes) == 1, writes
            form = writes[0][1]
            if scenario in ['org-remark', 'org-null-remark']:
                assert form == {'org_id': 'org_test', 'remark': '新备注'}, form
            elif scenario == 'org-clear':
                assert form == dict(org_id='org_test', **{key: '' for key in ['org_full_name', 'leader_name', 'contact_address', 'email', 'post_code', 'remark']}), form
            elif scenario == 'org-zero':
                assert form == {'org_id': 'org_test', 'sort_no': '0', 'status': '0'}, form
            elif scenario == 'org-parent':
                assert form == {'org_id': 'org_test', 'parent_id': '0'}, form
        assert not errors, errors
        if scenario in ['profile-save', 'org-422']:
            page.screenshot(path=str(OUTPUT / (scenario + '.png')), full_page=True)
        print('PASS ' + scenario, flush=True)
        context.close()
    browser.close()
