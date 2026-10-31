"""Local integration test against the configured Supabase. Cleans only its own fixtures."""
import json
import os
from pathlib import Path
import secrets
import urllib.error
import urllib.request
import uuid
import datetime, calendar
from zoneinfo import ZoneInfo
TODAY = datetime.datetime.now(ZoneInfo("America/Sao_Paulo")).date()
def shift_months(date,months):
    month=date.month-1+months;year=date.year+month//12;month=month%12+1
    return date.replace(year=year,month=month,day=min(date.day,calendar.monthrange(year,month)[1]))


ROOT = Path(__file__).resolve().parents[2]
BASE = os.environ.get('LACRES_TEST_API', 'http://127.0.0.1:8787/api/v1')
CONFIG = dict(line.split('=', 1) for line in (ROOT / 'api/.dev.vars').read_text().splitlines() if '=' in line)
PREFIX = 'test-' + uuid.uuid4().hex[:10]
fixtures = {'users': [], 'orders': [], 'masters': [], 'colors': []}


def call(path, actor=None, body=None, method=None, token=None, ok=True):
    headers = {'Content-Type': 'application/json'}
    if actor:
        headers['Authorization'] = 'Bearer ' + actor['token']
    if token:
        headers['X-Master-Token'] = token
    req = urllib.request.Request(BASE + path, data=json.dumps(body).encode() if body is not None else None,
                                 method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            status, value = r.status, json.load(r)
    except urllib.error.HTTPError as e:
        status, value = e.code, json.load(e)
    if ok is True:
        assert status < 300 and value.get('success'), (path, status, value)
    elif ok is False:
        assert status >= 400 and not value.get('success'), (path, status, value)
    return value.get('data', value)


def remove(table, key, value):
    headers = {'apikey': CONFIG['SUPABASE_SERVICE_ROLE_KEY'], 'Authorization': 'Bearer ' + CONFIG['SUPABASE_SERVICE_ROLE_KEY']}
    req = urllib.request.Request(CONFIG['SUPABASE_URL'] + '/rest/v1/' + table + '?' + key + '=eq.' + value,
                                 method='DELETE', headers=headers)
    with urllib.request.urlopen(req, timeout=30) as r:
        assert r.status == 204


try:
    users = call('/users/available')
    assert {'Fulvio', 'Alvaro'}.issubset({u['name'] for u in users})
    admin_user = next(u for u in users if u['username'] == 'fulvio')
    signed = call('/auth/login', body={'username': admin_user['username'], 'password': '1234'})
    admin = {**signed['user'], 'token': signed['token']}
    master = call('/auth/unlock', admin, {'pin': CONFIG['MASTER_PASSWORD']})['token']
    call('/auth/login', body={'username': admin_user['username'], 'password': 'wrong-password'}, ok=False)
    call('/users', ok=False)
    assert isinstance(call('/loading-orders'), list)
    for role in ['operador', 'lideranca', 'portaria', 'consulta']:
        user = call('/users', admin, {'name': PREFIX + '-' + role, 'username': PREFIX + '-' + role, 'profile': role, 'password': '1234'}, token=master)
        signed = call('/auth/login', body={'username': user['username'], 'password': '1234'})
        user['token'] = signed['token']
        fixtures['users'].append(user)
    operator, leader, gate, reader = fixtures['users']
    leader_master = None
    call('/users', leader, ok=False)
    payload = {'data': '2026-10-30', 'placa': 'TEST123', 'destino': PREFIX, 'transportadora': PREFIX,
               'tanque': 'T01', 'produtoCodigo': 'P01', 'produtoDescricao': 'Produto teste', 'lote': 'TEST', 'volumeProgramado': 100}
    call('/loading-orders', operator, payload, ok=False)
    result = call('/loading-orders', leader, payload, token=leader_master)
    fixtures['orders'].append(result['id'])
    p = '/loading-orders/' + result['id']
    colors = call('/seal-colors', admin)
    assert {'Branco','Amarelo','Laranja'}.issubset({c['name'] for c in colors})
    call('/seal-colors', leader, {'name':PREFIX, 'hex':'#547789'}, ok=False)
    color=call('/seal-colors',admin,{'name':PREFIX,'hex':'#547789'})
    fixtures['colors'].append(color['id'])
    call(p+'/seals/register',admin,{'seal_number':PREFIX+'0'},ok=False)
    call(p+'/seal-color',operator,{'color_id':color['id']},ok=False)
    call(p+'/seal-color',leader,{'color_id':color['id']})
    assert call(p,admin)['sealColor']['name']==PREFIX
    call(p, operator, {'status': 'finalizado'}, method='PATCH', ok=False)
    call(p, leader, {'status': 'aguardando_conferencia_inicial'}, method='PATCH', token=leader_master, ok=False)
    positions = ['SAIDA_1', 'SAIDA_2', 'SAIDA_3', 'BOCA_1', 'BOCA_2', 'BOCA_3']
    for i, position in enumerate(positions):
        seal = {'seal_number': PREFIX + str(i), 'entry_method': 'MANUAL' if i == 0 else 'KEYBOARD'}
        if i == 0:
            call(p + '/seals/register', operator, seal, ok=False)
        call(p + '/seals/register', leader, seal, token=leader_master)
    call(p+'/seal-color',leader,{'color_id':next(c['id'] for c in colors if c['name']=='Branco')},ok=False)
    call(p + '/seals/register', leader, {'seal_number': PREFIX + 'extra'}, token=leader_master, ok=False)
    call(p + '/seals/register', leader, {'seal_number': PREFIX + '0'}, token=leader_master, ok=False)
    call(p, leader, {'status': 'aguardando_conferencia_inicial'}, method='PATCH', token=leader_master)
    call(p + '/seals/SAIDA_1', operator, method='DELETE', ok=False)
    call(p + '/seals/SAIDA_1', leader, method='DELETE', token=leader_master, ok=False)
    assert all(s['code'] == '' for s in call(p, operator)['expectedSeals'])
    call(p + '/seals/verify', operator, {'seal_number': 'DIVERGENT'}, ok=False)
    assert call(p, operator)['status'] == 'bloqueado_divergencia'
    call(p + '/seals/verify', operator, {'seal_number': PREFIX + '0'}, ok=False)
    call(p + '/unblock', leader, {'justification': 'Revisado pelo supervisor'}, token=leader_master, ok=False)
    call(p + '/unblock', operator, {'justification': 'Perfil forjado', 'profile': 'admin'}, token=master, ok=False)
    call(p + '/unblock', admin, {'justification': ''}, token=master, ok=False)
    call(p + '/unblock', admin, {'justification': 'Teste: lacre físico revisado e correto'}, token=master)
    for i in range(6):
        call(p + '/seals/verify', operator, {'seal_number': PREFIX + str(i)})
    assert call(p, operator)['status'] == 'aguardando_checklist'
    # Exactly three months is expired, and a justification cannot validate an old certificate.
    expired=shift_months(TODAY,-3).isoformat()
    call(p+'/hygiene',operator,{'date':expired},ok=False)
    blocked=call(p,admin)
    assert blocked['status']=='bloqueado_checklist' and blocked['blockType']=='hygiene_expired'
    call(p+'/unblock',admin,{'justification':'Não pode ignorar certificado vencido'},token=master,ok=False)
    call(p+'/hygiene',operator,{'date':TODAY.isoformat()},ok=False)
    call(p+'/hygiene',admin,{'date':(TODAY+datetime.timedelta(days=1)).isoformat()},ok=False)
    call(p+'/hygiene',admin,{'date':TODAY.isoformat()})
    assert call(p,admin)['status']=='bloqueado_checklist'
    call(p+'/unblock',admin,{'justification':'Novo certificado válido conferido'},token=master)
    assert call(p,operator)['checklist']['hygieneCertValidity']==shift_months(TODAY,3).isoformat()
    call(p + '/checklist/1', operator, {'response': 'nao', 'observation': 'Condição em revisão'}, method='PUT')
    assert call(p, operator)['status'] == 'bloqueado_checklist'
    call(p + '/checklist/2', operator, {'response': 'sim'}, method='PUT', ok=False)
    call(p + '/unblock', admin, {'justification': 'Exceção testada com revisão das condições'}, token=master)
    for i in range(2, 13):
        call(p + '/checklist/' + str(i), operator, {'response': 'sim'}, method='PUT')
    call(p, operator, {'status': 'aguardando_lacres_inferiores', 'extras': {'inmetroInspection': 'TEST','hygieneCertDate':TODAY.isoformat(),'hygieneCertValidity':'2099-12-31'}}, method='PATCH')
    assert call(p, operator)['checklist']['inmetroInspection'] == 'TEST'
    assert call(p,operator)['checklist']['hygieneCertValidity']==shift_months(TODAY,3).isoformat()
    for i in [5, 1, 3]:
        call(p + '/seals/apply', operator, {'seal_number': PREFIX + str(i)})
        if i == 5:
            call(p + '/seals/apply', operator, {'seal_number': PREFIX + str(i)}, ok=False)
            assert len(call(p, operator)['appliedSeals']) == 1
    assert {s['code'] for s in call(p, operator)['appliedSeals'] if s['stage'] == 'inferior'} == {(PREFIX+str(i)).upper() for i in [5,1,3]}
    assert call(p, operator)['status'] == 'aguardando_lideranca'
    checks = {k: 1 for k in ['trailer_confirmed', 'tank_confirmed', 'product_confirmed', 'lot_confirmed', 'line_confirmed', 'maneuvers_confirmed', 'valves_confirmed', 'safe_condition_confirmed', 'loto_removed']}
    call(p + '/leadership-release', operator, checks, ok=False)
    call(p + '/leadership-release', leader, checks, token=leader_master)
    # The creator is leadership; loading operators and relief operators are captured separately.
    relief=call('/users',admin,{'name':PREFIX+'-relief','username':PREFIX+'-relief','profile':'operador','password':'1234'})
    signed_relief=call('/auth/login',body={'username':relief['username'],'password':'1234'})
    relief['token']=signed_relief['token'];fixtures['users'].append(relief)
    call(p+'/start-loading',operator,{'observation':'Início conferido'})
    call(p+'/pause-loading',operator,{},ok=False)
    call(p+'/pause-loading',operator,{'reason':'almoco','observation':'Pausa para almoço'})
    assert call(p,reader)['status']=='carregamento_pausado'
    call(p+'/pause-loading',operator,{'reason':'almoco'},ok=False)
    call(p+'/finish-loading',operator,{'loaded_volume_liters':100},ok=False)
    call(p+'/resume-loading',leader,{},ok=False)
    call(p+'/resume-loading',relief,{'observation':'Outro operador assumiu'})
    call(p+'/pause-loading',relief,{'reason':'fim_expediente','observation':'Encerramento do turno'})
    call(p+'/resume-loading',operator,{'observation':'Retomada após troca'})
    call(p+'/finish-loading',relief,{'loaded_volume_liters':100,'occurrences':'Verificação teste','observation':'Carga conferida'})
    loading=call(p,reader)['loading'];events_loading=loading['events']
    assert [e['type'] for e in events_loading]==['inicio','pausa','retomada','pausa','retomada','finalizacao']
    assert [e['user'] for e in events_loading]==[operator['name'],operator['name'],relief['name'],relief['name'],operator['name'],relief['name']]
    assert loading['startedBy']==operator['name'] and loading['finishedBy']==relief['name']
    assert events_loading[1]['reason']=='almoco' and events_loading[1]['observation']=='Pausa para almoço'
    assert events_loading[2]['observation']=='Outro operador assumiu'
    assert events_loading[-1]['volumeLoaded']==100 and events_loading[-1]['observation']=='Carga conferida'
    assert [e['at'] for e in events_loading]==sorted(e['at'] for e in events_loading)
    for i in [4, 0, 2]:
        call(p + '/seals/apply', operator, {'seal_number': PREFIX + str(i)})
    assert call(p, operator)['status'] == 'aguardando_portaria'
    call(p + '/finalize', gate, {}, ok=False)
    driver = {'driver_name':'Teste', 'document_number':'TEST'}
    call(p+'/gate-check',gate,{'seal_number':PREFIX+'0'},ok=False)
    call(p + '/departure', operator, driver, ok=False)
    call(p + '/departure', gate, {'driver_name':'Teste'}, ok=False)
    call(p + '/departure', gate, driver)
    assert call(p,gate)['driver']['recordedBy']==gate['name']
    call(p + '/finalize', gate, {}, ok=False)
    call(p + '/gate-check', operator, {'seal_number': PREFIX + '0'}, ok=False)
    call(p + '/gate-check', gate, {'seal_number': PREFIX + '0'}, ok=False)
    call(p + '/unblock', admin, {'justification': 'Revisão dos lacres na saída realizada'}, token=master)
    for i in [5, 5, 1, 3]:
        call(p + '/gate-check', gate, {'seal_number': PREFIX + str(i)})
    assert len(call(p, gate)['gateChecks']) == 3
    call(p + '/finalize', gate, {})
    final = call(p, gate)
    assert final['status'] == 'finalizado' and final['gateFinishedAt'] and final['finalizedBy']==gate['name']
    assert not any(o['id']==result['id'] for o in call('/loading-orders?active=true',admin))
    assert any(o['id']==result['id'] for o in call('/loading-orders',admin))
    call(p + '/seals/register', admin, {'position': 'SAIDA_1', 'seal_number': 'CHANGE'}, token=master, ok=False)
    events = call('/audit?orderId=' + result['id'], reader)
    assert any(e['action'] == 'unblock' and e['justification'] for e in events)
    assert any(e['action'] == 'divergencia' for e in events)
    assert sum(e['action']=='pause' for e in events)==2 and sum(e['action']=='resume' for e in events)==2
    assert any(e['action']=='hygiene_expired' for e in events)
    call('/master-data', operator, {'category': 'tanque', 'name': PREFIX}, ok=False)
    call('/master-data', leader, {'category': 'tanque', 'name': PREFIX}, ok=False)
    m = call('/master-data', admin, {'category': 'tanque', 'name': PREFIX})
    fixtures['masters'].append(m['id'])
    call('/master-data/' + m['id'], admin, {**m, 'active': False}, method='PATCH')
    call('/users/' + operator['id'], admin, {**operator, 'active': False}, method='PATCH', token=master)
    call(p, operator, ok=False)
    # Reserved numbers cannot move to another order, even after removal/deletion.
    second = call('/loading-orders', admin, payload)
    fixtures['orders'].append(second['id'])
    q = '/loading-orders/' + second['id']
    call(q+'/seal-color',admin,{'color_id':color['id']})
    error = call(q + '/seals/register', admin, {'seal_number': PREFIX+'0'}, ok=False)
    assert 'já foi usado na ordem' in error['error']
    held = (PREFIX+'-RESERVED').upper()
    call(q+'/seals/register', admin, {'seal_number':held, 'entry_method':'KEYBOARD'})
    slot = next(s['position'] for s in call(q,admin)['expectedSeals'] if s['code']==held)
    call(q+'/seals/'+slot, admin, method='DELETE')
    call(q+'/seals/register', admin, {'seal_number':held})  # same-order correction is allowed
    call(q+'/seals/'+slot, admin, method='DELETE')
    remove('loading_orders','id',second['id'])
    third=call('/loading-orders',admin,payload);fixtures['orders'].append(third['id'])
    call('/loading-orders/'+third['id']+'/seal-color',admin,{'color_id':color['id']})
    error=call('/loading-orders/'+third['id']+'/seals/register',admin,{'seal_number':held},ok=False)
    assert second['order']['code'] in error['error']
    fourth=call('/loading-orders',admin,payload);fixtures['orders'].append(fourth['id'])
    call('/loading-orders/'+fourth['id']+'/seal-color',admin,{'color_id':color['id']})
    # Concurrent requests from distinct orders still reserve a seal only once.
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(max_workers=2) as executor:
        attempts=list(executor.map(lambda order_id:call('/loading-orders/'+order_id+'/seals/register',admin,{'seal_number':PREFIX+'-CONCURRENT'},ok=None),[third['id'],fourth['id']]))
    assert sum('order' in attempt for attempt in attempts)==1,attempts
    assert any('já foi usado na ordem' in attempt.get('error','') for attempt in attempts)
    # Password updates revoke old sessions and reject the previous password.
    call('/users/' + reader['id'], admin, {**reader, 'password': '4321'}, method='PATCH')
    call('/auth/me', reader, ok=False)
    call('/auth/login', body={'username': reader['username'], 'password': '1234'}, ok=False)
    renewed = call('/auth/login', body={'username': reader['username'], 'password': '4321'})
    new_reader = {**renewed['user'], 'token': renewed['token']}
    call('/auth/logout', new_reader, {})
    call('/auth/me', new_reader, ok=False)
    # Simulate idle expiry on only the test leader's session; polling must not renew it.
    import hashlib, datetime
    digest = hashlib.sha256(leader['token'].encode()).hexdigest()
    timestamp = (datetime.datetime.now(datetime.timezone.utc)-datetime.timedelta(minutes=16)).isoformat()
    req = urllib.request.Request(CONFIG['SUPABASE_URL'] + '/rest/v1/user_sessions?token_hash=eq.' + digest,
        data=json.dumps({'last_seen_at':timestamp}).encode(), method='PATCH',
        headers={'apikey':CONFIG['SUPABASE_SERVICE_ROLE_KEY'],'Authorization':'Bearer '+CONFIG['SUPABASE_SERVICE_ROLE_KEY'],'Content-Type':'application/json'})
    with urllib.request.urlopen(req,timeout=30) as r: assert r.status==204
    call('/auth/me', leader, ok=False)
    call('/auth/logout', admin, {})
    print('PASS: hygiene expiry/block/renewal, automatic calendar expiry, leadership restrictions, multi-operator pause/resume history, position-independent six-seal workflow, manual entry without justification, permanent cross-order uniqueness, concurrent reservation, actual lower-seal gate review, leadership registration, operator restrictions, individual sessions, password changes, logout, server idle expiry, admin-only registrations, divergence blocks, admin-only justified unlock, checklist, LOTO, loading, driver and gate merged without signatures, mandatory gate recheck, immutable final order, audit, master-data management, inactive users.')
finally:
    for order_id in fixtures['orders']:
        remove('loading_orders', 'id', order_id)
        remove('seal_registry', 'first_order_id', order_id)
    for color_id in fixtures['colors']:
        remove('seal_colors', 'id', color_id)
    for master_id in fixtures['masters']:
        remove('master_data', 'id', master_id)
    for user in fixtures['users']:
        remove('users', 'id', user['id'])
    print('Test fixtures cleaned.')
