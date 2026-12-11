"""Baixa do OpenStreetMap os mercados, atacarejos, hortifrútis, açougues e padarias do Brasil.

    python tools/atualizar_lojas.py [UF ...]

Faz uma consulta por estado na Overpass API e grava em data/lojas/ em quadrados de 0,25 grau
(uns 27 km), para o app baixar só os quadrados perto de quem usa. Cada estado também fica
guardado em data/lojas/uf/; se a consulta de um estado falhar, vale a da semana anterior.
"""
import json
import math
import os
import sys
import time
import urllib.parse
import urllib.request
from datetime import date

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAIDA = os.path.join(RAIZ, 'data', 'lojas')
AGENTE = 'pechincha/1.0 (+https://erasedsin.github.io/pechincha/)'
SERVIDORES = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter']
UFS = ['AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE',
       'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO']
TIPOS = {'supermarket': 's', 'wholesale': 'w', 'convenience': 'c', 'greengrocer': 'g', 'butcher': 'b', 'bakery': 'p'}
GRADE = 4


def consultar(uf):
    q = (f'[out:json][timeout:600];area["ISO3166-2"="BR-{uf}"]->.a;'
         f'nwr["shop"~"^({"|".join(TIPOS)})$"]["name"](area.a);out center tags;')
    dados = urllib.parse.urlencode({'data': q}).encode()
    for tentativa in range(4):
        url = SERVIDORES[tentativa % len(SERVIDORES)]
        try:
            pedido = urllib.request.Request(url, data=dados, headers={'User-Agent': AGENTE})
            with urllib.request.urlopen(pedido, timeout=700) as r:
                j = json.load(r)
            if 'elements' in j and not (j.get('remark') and not j['elements']):
                return j['elements']
            print(f'{uf}: resposta estranha ({j.get("remark", "")[:80]})', flush=True)
        except Exception as e:
            print(f'{uf}: {url} falhou ({e})', flush=True)
        time.sleep(30 * (tentativa + 1))
    return None


def loja(el):
    t = el.get('tags', {})
    lat = el.get('lat', el.get('center', {}).get('lat'))
    lng = el.get('lon', el.get('center', {}).get('lon'))
    nome = (t.get('name') or '').strip()
    if lat is None or lng is None or not nome or t.get('shop') not in TIPOS:
        return None
    rua = ', '.join(x for x in (t.get('addr:street'), t.get('addr:housenumber')) if x)
    endereco = ' · '.join(x for x in (rua, t.get('addr:suburb')) if x)
    marca = (t.get('brand') or '').strip()
    return [el['type'][0] + str(el['id']), nome, TIPOS[t['shop']], marca if marca != nome else '', endereco,
            round(lat, 5), round(lng, 5)]


def baixar_uf(uf):
    elementos = consultar(uf)
    if elementos is None:
        return False
    lojas = sorted({item[0]: item for item in map(loja, elementos) if item}.values())
    with open(os.path.join(SAIDA, 'uf', uf + '.json'), 'w', encoding='utf-8') as f:
        json.dump(lojas, f, ensure_ascii=False, separators=(',', ':'))
    print(f'{uf}: {len(lojas)} lojas', flush=True)
    return True


def main():
    os.makedirs(os.path.join(SAIDA, 'uf'), exist_ok=True)
    ufs = [u.upper() for u in sys.argv[1:]] or UFS
    falharam = []
    for uf in ufs:
        if not baixar_uf(uf):
            falharam.append(uf)
        time.sleep(10)
    if falharam:
        print(f'Tentando de novo: {", ".join(falharam)}', flush=True)
        time.sleep(120)
        falharam = [uf for uf in falharam if not baixar_uf(uf)]
    quadros = {}
    vistos = set()
    for nome in sorted(os.listdir(os.path.join(SAIDA, 'uf'))):
        with open(os.path.join(SAIDA, 'uf', nome), encoding='utf-8') as f:
            for item in json.load(f):
                if item[0] in vistos:
                    continue
                vistos.add(item[0])
                quadros.setdefault(f'{math.floor(item[5] * GRADE)}_{math.floor(item[6] * GRADE)}', []).append(item)
    if not quadros:
        print('Nenhum estado baixado. Nada foi gravado.', flush=True)
        sys.exit(1)
    for nome in os.listdir(SAIDA):
        if nome.endswith('.json') and nome != 'index.json' and nome[:-5] not in quadros:
            os.remove(os.path.join(SAIDA, nome))
    for chave, itens in quadros.items():
        itens.sort(key=lambda x: x[0])
        with open(os.path.join(SAIDA, chave + '.json'), 'w', encoding='utf-8') as f:
            json.dump(itens, f, ensure_ascii=False, separators=(',', ':'))
    indice = {'atualizado': date.today().isoformat(), 'grade': GRADE, 'total': len(vistos),
              'campos': ['id', 'nome', 'tipo', 'marca', 'endereco', 'lat', 'lng'],
              'tipos': {v: k for k, v in TIPOS.items()}, 'faltaram': falharam}
    with open(os.path.join(SAIDA, 'index.json'), 'w', encoding='utf-8') as f:
        json.dump(indice, f, ensure_ascii=False, separators=(',', ':'))
    print(f'Pronto: {len(vistos)} lojas em {len(quadros)} quadrados.' + (f' Sem dados novos: {", ".join(falharam)}.' if falharam else ''), flush=True)


if __name__ == '__main__':
    main()
