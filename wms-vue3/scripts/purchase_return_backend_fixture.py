"""前端联调专用：执行新版后端真实查询路由，所有数据库均为SQLite内存库。
仅替换测试身份、权限过滤及数据库依赖；不连接运行中的服务，不读取令牌，不改后端文件。
"""
import asyncio
import sys
from datetime import date, datetime, time
from decimal import Decimal
from pathlib import Path
from types import SimpleNamespace
from uuid import uuid4


class PurchaseReturnBackendFixture:
    def __init__(self, backend_root):
        sys.path.insert(0, str(Path(backend_root).resolve()))
        # 当前Windows主机WMI查询可能阻塞，令Python平台探测使用原生备用路径。
        # 仅影响隔离测试进程的系统信息探测，不改变接口或业务计算。
        if sys.platform == 'win32':
            import platform
            def unavailable_wmi(*args, **kwargs):
                raise OSError('WMI unavailable in isolated test')
            platform._wmi_query = unavailable_wmi
        import httpx
        from fastapi import APIRouter, FastAPI
        from sqlalchemy import create_engine, MetaData, Table, Column, Integer, Numeric, Float, DateTime, Date, Time, JSON, Boolean, LargeBinary, Text
        from sqlalchemy.orm import Session
        from sqlalchemy.pool import StaticPool
        from app.api.v1.endpoints import tenant_purchase_management as api
        from app.db.session import get_db
        from app.models import legacy_wms_models as models
        self.httpx = httpx
        self.api = api
        self.old_filter = api.apply_sensitive_query_filter
        self.engine = create_engine('sqlite://', poolclass=StaticPool, connect_args={'check_same_thread':False})
        metadata = MetaData()
        classes = [models.PurPurchaseOrder, models.PurPurchaseOrderItem, models.PmsProduct, models.SysEnumMapping, models.PurPurchaseReturn, models.PurPurchaseReturnItem]
        def sqlite_type(kind):
            for cls in (DateTime, Date, Time, Boolean, Integer, Float, JSON, LargeBinary):
                if isinstance(kind, cls): return cls()
            if isinstance(kind, Numeric): return Numeric(kind.precision, kind.scale)
            return Text()
        for model in classes:
            table = model.__table__
            Table(table.name, metadata, *[Column(col.name,sqlite_type(col.type),primary_key=col.primary_key,nullable=col.nullable) for col in table.columns])
        metadata.create_all(self.engine)
        self.session = Session(self.engine,expire_on_commit=False)
        def make(model, **values):
            data={}
            for col in model.__table__.columns:
                if col.name in values or col.nullable: continue
                kind=col.type
                if col.primary_key: value=uuid4().hex
                elif isinstance(kind, DateTime): value=datetime(2026,12,1,12)
                elif isinstance(kind, Date): value=date(2026,12,1)
                elif isinstance(kind, Time): value=time(12)
                elif isinstance(kind,(Integer,Float,Boolean)): value=0
                elif isinstance(kind,Numeric): value=Decimal('0')
                elif isinstance(kind,JSON): value={}
                else: value=''
                data[col.name]=value
            data.update(values)
            return model(**data)
        for label,standard in [('其他','OTHER'),('OTHER','OTHER'),('月结','MONTHLY'),('MONTHLY','MONTHLY')]:
            self.session.add(make(models.SysEnumMapping,mapping_id='map-'+label,company_id='all',mapping_group='PURCHASE_RETURN_TYPE_MAPPING',input_value=label,standard_value=standard,status=1))
        self.session.add_all([
            make(models.PurPurchaseOrder,purchase_order_id='po-real',company_id='test-tenant',supplier_id='supplier-test',order_no='PO-REAL',payment_method='CASH',is_audited=1,purchase_status=1,deleted_flag=0),
            make(models.PurPurchaseOrderItem,purchase_order_item_id='poi-real',purchase_order_id='po-real',company_id='test-tenant',item_no='1',product_id='product-real',product_code='P-REAL',product_name='后端联调产品',purchase_price=Decimal('10'),qty=Decimal('100'),received_qty=Decimal('20'),returned_qty=Decimal('0'),pending_receipt_qty=Decimal('80'),pending_return_qty=Decimal('4'),exception_qty=Decimal('0'),deleted_flag=0),
            make(models.PurPurchaseReturn,purchase_return_id='existing-return',company_id='test-tenant',supplier_id='supplier-test',return_no='RT-EXISTING',payment_method='RETURN_ONLY',audit_status=0,deleted_flag=0),
            make(models.PurPurchaseReturnItem,purchase_return_item_id='existing-item',purchase_return_id='existing-return',purchase_order_item_id='poi-real',company_id='test-tenant',item_no='1',product_id='product-real',planned_return_qty=Decimal('4'),return_qty=Decimal('4'),deducted_receipt_qty=Decimal('0'),confirmed_release_qty=Decimal('0'),deleted_flag=0),
        ])
        self.session.commit()
        session=self.session
        class AsyncReadDB:
            async def execute(self,statement): return session.execute(statement)
            async def scalar(self,statement): return session.scalar(statement)
            async def scalars(self,statement): return session.scalars(statement)
        async def database(): return AsyncReadDB()
        async def identity(): return SimpleNamespace(company_id='test-tenant',operator_id='test-operator',operator_name='隔离联调')
        async def filter_fields(**kwargs): return kwargs['data'],kwargs['success_message']
        api.apply_sensitive_query_filter=filter_fields
        paths=('/tenant-purchase-returns/available-order-items','/tenant-purchase-returns/available-order-items/search')
        router=APIRouter()
        router.routes.extend(route for route in api.router.routes if route.path in paths)
        self.app=FastAPI()
        self.app.include_router(router,prefix='/api/v1')
        self.app.dependency_overrides[get_db]=database
        for route in self.app.routes:
            for dependency in getattr(getattr(route,'dependant',None),'dependencies',[]):
                if dependency.name=='current_operator': self.app.dependency_overrides[dependency.call]=identity

    def get(self,path):
        async def request():
            async with self.httpx.AsyncClient(transport=self.httpx.ASGITransport(app=self.app),base_url='http://isolated-backend') as client:
                response=await client.get(path)
                assert response.status_code==200,response.text
                return response.json()
        return asyncio.run(request())

    def close(self):
        self.api.apply_sensitive_query_filter=self.old_filter
        self.session.close()
        self.engine.dispose()


if __name__ == '__main__':
    import argparse
    import json
    from urllib.parse import urlencode
    parser=argparse.ArgumentParser()
    parser.add_argument('backend_root')
    parser.add_argument('--capture-dir',type=Path)
    args=parser.parse_args()
    fixture=PurchaseReturnBackendFixture(args.backend_root)
    try:
        for search in [False,True]:
            params=dict(supplier_id='supplier-test',return_type='OTHER')
            if search: params.update(search_field=json.dumps(['product_name']),search_value=json.dumps({'product_name':'后端'}))
            path='/api/v1/tenant-purchase-returns/available-order-items'+('/search' if search else '')+'?'+urlencode(params)
            result=fixture.get(path)
            items=result['data']['items']
            line=items[0] if search else items[0]['children'][0]
            assert line['received_qty']=='20' and line['received_available']=='16' and line['remaining']=='96',line
            if args.capture_dir:
                args.capture_dir.mkdir(parents=True,exist_ok=True)
                (args.capture_dir/('search.json' if search else 'list.json')).write_text(json.dumps(result,ensure_ascii=False,default=str),encoding='utf-8')
            print(json.dumps({'search':search,'quantities':{key:line[key] for key in ('qty','received_qty','returned_qty','pending_receipt_qty','pending_return_qty','exception_qty','remaining','received_available')}},ensure_ascii=False))
    finally:
        fixture.close()
