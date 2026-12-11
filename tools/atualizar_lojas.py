"""Baixa do OpenStreetMap os mercados, atacarejos, hortifrútis, açougues e padarias do Brasil.

    python tools/atualizar_lojas.py [UF ...]

Faz uma consulta por estado na Overpass API e grava em data/lojas/ em quadrados de 0,25 grau
(uns 27 km), para o app baixar só os quadrados perto de quem usa. Se algum estado falhar,
não grava nada e o site continua com os dados da semana anterior.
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
SERVIDORES = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter']
UFS = ['AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE',
       'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO']
TIPOS = {'supermarket': 's', 'wholesale': 'w', 'convenience': 'c', 'greengrocer': 'g', 'butcher': 'b', 'bakery': 'p'}
GRADE = 4


def consultar(uf):
    q = (f'[out:json][timeout:600];area["ISO3166-2"="BR-{uf}"]->.a;'
         f'nwr["shop"~"^({"|".join(TIPOS)})$"]["name"](area.a);out center tags;')
    dados = urllib.parse.urlencode({'data': q}).encode()
    for tentativa in range(6):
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


def main():
    ufs = [u.upper() for u in sys.argv[1:]] or UFS
    quadros = {}
    vistos = set()
    total = 0
    for uf in ufs:
        elementos = consultar(uf)
        if elementos is None:
            print(f'{uf}: não consegui baixar. Nada foi gravado.', flush=True)
            sys.exit(1)
        n = 0
        for el in elementos:
            item = loja(el)
            if not item or item[0] in vistos:
                continue
            vistos.add(item[0])
            chave = f'{math.floor(item[5] * GRADE)}_{math.floor(item[6] * GRADE)}'
            quadros.setdefault(chave, []).append(item)
            n += 1
        total += n
        print(f'{uf}: {n} lojas', flush=True)
        time.sleep(10)
    os.makedirs(SAIDA, exist_ok=True)
    if not sys.argv[1:]:
        for nome in os.listdir(SAIDA):
            if nome.endswith('.json') and nome != 'index.json' and nome[:-5] not in quadros:
                os.remove(os.path.join(SAIDA, nome))
    for chave, itens in quadros.items():
        itens.sort(key=lambda x: x[0])
        with open(os.path.join(SAIDA, chave + '.json'), 'w', encoding='utf-8') as f:
            json.dump(itens, f, ensure_ascii=False, separators=(',', ':'))
    indice = {'atualizado': date.today().isoformat(), 'grade': GRADE, 'total': total,
              'campos': ['id', 'nome', 'tipo', 'marca', 'endereco', 'lat', 'lng'],
              'tipos': {v: k for k, v in TIPOS.items()}}
    with open(os.path.join(SAIDA, 'index.json'), 'w', encoding='utf-8') as f:
        json.dump(indice, f, ensure_ascii=False, separators=(',', ':'))
    print(f'Pronto: {total} lojas em {len(quadros)} quadrados.', flush=True)


if __name__ == '__main__':
    main()
