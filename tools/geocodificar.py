"""Acha a latitude/longitude dos postos da ANP pelo Nominatim (OpenStreetMap).

    python tools/geocodificar.py [UF ...]

Respeita a regra do Nominatim: uma consulta por segundo, um processo só, e guarda
tudo em data/combustivel/geo.json para nunca perguntar o mesmo posto duas vezes.
No fim de cada estado, grava as coordenadas no JSON daquele estado.
"""
import json
import math
import os
import sys
import time
import urllib.parse
import urllib.request

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PASTA = os.path.join(RAIZ, 'data', 'combustivel')
CACHE = os.path.join(PASTA, 'geo.json')
AGENTE = 'pechincha-precos/1.0 (comparador de precos sem fins lucrativos)'
ESTADOS = {
    'AC': 'Acre', 'AL': 'Alagoas', 'AP': 'Amapá', 'AM': 'Amazonas', 'BA': 'Bahia', 'CE': 'Ceará',
    'DF': 'Distrito Federal', 'ES': 'Espírito Santo', 'GO': 'Goiás', 'MA': 'Maranhão',
    'MT': 'Mato Grosso', 'MS': 'Mato Grosso do Sul', 'MG': 'Minas Gerais', 'PA': 'Pará',
    'PB': 'Paraíba', 'PR': 'Paraná', 'PE': 'Pernambuco', 'PI': 'Piauí', 'RJ': 'Rio de Janeiro',
    'RN': 'Rio Grande do Norte', 'RS': 'Rio Grande do Sul', 'RO': 'Rondônia', 'RR': 'Roraima',
    'SC': 'Santa Catarina', 'SP': 'São Paulo', 'SE': 'Sergipe', 'TO': 'Tocantins',
}
_ultima = [0.0]


def consulta(**params):
    espera = 1.1 - (time.time() - _ultima[0])
    if espera > 0:
        time.sleep(espera)
    params.update(format='jsonv2', limit=1, countrycodes='br')
    url = 'https://nominatim.openstreetmap.org/search?' + urllib.parse.urlencode(params)
    pedido = urllib.request.Request(url, headers={'User-Agent': AGENTE, 'Accept-Language': 'pt-BR'})
    for tentativa in range(3):
        try:
            with urllib.request.urlopen(pedido, timeout=60) as resposta:
                _ultima[0] = time.time()
                dados = json.load(resposta)
                return (round(float(dados[0]['lat']), 5), round(float(dados[0]['lon']), 5)) if dados else None
        except Exception:
            _ultima[0] = time.time()
            time.sleep(10 * (tentativa + 1))
    return None


def km(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))


def salvar(cache):
    temp = CACHE + '.tmp'
    with open(temp, 'w', encoding='utf-8') as f:
        json.dump(cache, f, separators=(',', ':'), sort_keys=True)
    os.replace(temp, CACHE)


def main():
    cache = {}
    if os.path.exists(CACHE):
        with open(CACHE, encoding='utf-8') as f:
            cache = json.load(f)
    indice = json.load(open(os.path.join(PASTA, 'index.json'), encoding='utf-8'))
    ufs = [u.upper() for u in sys.argv[1:]] or sorted(indice['ufs'], key=lambda u: -sum(indice['ufs'][u].values()))
    feitos = 0
    for uf in ufs:
        postos = json.load(open(os.path.join(PASTA, uf + '.json'), encoding='utf-8'))
        centros = {}
        for p in postos:
            if p['id'] in cache:
                continue
            cidade = p['cidade']
            chave = 'cidade:' + uf + ':' + cidade
            if chave not in cache:
                cache[chave] = consulta(city=cidade, state=ESTADOS[uf])
            centro = cache[chave]
            achado = consulta(street=p['end'], city=cidade, state=ESTADOS[uf])
            if achado and centro and km(achado, centro) > 40:
                achado = None
            if not achado and p['cep']:
                achado = consulta(postalcode=p['cep'][:5] + '-' + p['cep'][5:], city=cidade)
                if achado and centro and km(achado, centro) > 40:
                    achado = None
            cache[p['id']] = list(achado) if achado else (list(centro) + [0] if centro else None)
            feitos += 1
            if feitos % 20 == 0:
                salvar(cache)
                print(f'{uf}: {feitos} postos novos', flush=True)
        salvar(cache)
        for p in postos:
            if cache.get(p['id']):
                p['g'] = cache[p['id']]
        with open(os.path.join(PASTA, uf + '.json'), 'w', encoding='utf-8') as f:
            json.dump(postos, f, ensure_ascii=False, separators=(',', ':'))
        print(f'{uf} pronto', flush=True)


if __name__ == '__main__':
    main()
