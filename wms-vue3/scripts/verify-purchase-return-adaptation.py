"""一键隔离联调：真实新版后端查询 + Vue 页面；不改后端，不读会话凭据。"""
import argparse
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import time

parser=argparse.ArgumentParser()
parser.add_argument('--backend-root',default=str(Path(__file__).resolve().parents[3]/'nuomi_wms'))
args=parser.parse_args()
root=Path(__file__).resolve().parents[1]
backend=Path(args.backend_root).resolve()
artifacts=root/'tmp'/'purchase-return-adaptation-review'
artifacts.mkdir(parents=True,exist_ok=True)
python=backend/'venv'/'Scripts'/'python.exe'
if not python.exists(): raise RuntimeError('请使用具备后端依赖的venv环境')
services=[('frontend',3041,['node','scripts/purchase-return-adaptation-server.mjs'])]
processes=[]
streams=[]
report={'environment':'isolated SQLite memory database; test identity and field permissions injected','backend_root':str(backend),'checks':[]}
flags=subprocess.CREATE_NO_WINDOW if os.name=='nt' else 0
try:
    responses=artifacts/'backend-responses'
    result=subprocess.run([str(python),'-B','scripts/purchase_return_backend_fixture.py',str(backend),'--capture-dir',str(responses)],cwd=root,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,encoding='utf-8',errors='replace',timeout=40,creationflags=flags,env={**os.environ,'PYTHONIOENCODING':'utf-8'})
    (artifacts/'backend.log').write_text(result.stdout,encoding='utf-8')
    report['checks'].append({'name':'actual-backend-responses','exit_code':result.returncode})
    if result.returncode: raise RuntimeError('Backend fixture failed; see backend.log')
    print('Captured actual backend list/search responses',flush=True)
    for name,port,command in services:
        log=(artifacts/(name+'.log')).open('w',encoding='utf-8')
        streams.append(log)
        process=subprocess.Popen(command,cwd=root,stdout=log,stderr=subprocess.STDOUT,creationflags=flags)
        processes.append(process)
        deadline=time.monotonic()+25
        while True:
            if process.poll() is not None: raise RuntimeError(name+' exited; see '+str(artifacts/(name+'.log')))
            try:
                with socket.create_connection(('127.0.0.1',port),timeout=0.3): break
            except OSError:
                if time.monotonic()>deadline: raise RuntimeError(name+' startup timed out')
                time.sleep(0.2)
        print('READY',name,flush=True)
    for name,extra in [('page-regression',[]),('real-backend-adaptation',['--backend-responses',str(responses),'--selection-only'])]:
        result=subprocess.run([sys.executable,'-B','scripts/test-purchase-return-deduction.py','--base-url','http://127.0.0.1:3041',*extra],cwd=root,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,encoding='utf-8',errors='replace',timeout=150,creationflags=flags,env={**os.environ,'PYTHONIOENCODING':'utf-8'})
        (artifacts/(name+'.log')).write_text(result.stdout,encoding='utf-8')
        report['checks'].append({'name':name,'exit_code':result.returncode,'passed_scenes':[line for line in result.stdout.splitlines() if line.startswith('PASS ')]})
        print(name,result.returncode,flush=True)
        if result.returncode: raise RuntimeError(name+' failed; see test log')
    report['success']=True
finally:
    for process in reversed(processes):
        if process.poll() is None:
            process.terminate()
            try: process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill();process.wait()
    for stream in streams: stream.close()
    (artifacts/'verification.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    print('Stopped test services; report:',str(artifacts/'verification.json'),flush=True)
