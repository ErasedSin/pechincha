"""Baixa o levantamento semanal de preços de combustíveis da ANP e gera os JSON do app.

    python tools/atualizar_anp.py              (baixa a semana mais recente)
    python tools/atualizar_anp.py arquivo.xlsx (usa um arquivo já baixado)

Saída: data/combustivel/index.json e data/combustivel/<UF>.json
Só usa a biblioteca padrão do Python.
"""
import json
import os
import re
import sys
import tempfile
import unicodedata
import urllib.request
import zipfile
import xml.etree.ElementTree as ET

PAGINA = ('https://www.gov.br/anp/pt-br/assuntos/precos-e-defesa-da-concorrencia/precos/'
          'levantamento-de-precos-de-combustiveis-ultimas-semanas-pesquisadas')
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAIDA = os.path.join(RAIZ, 'data', 'combustivel')
NS = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'

UFS = {
    'ACRE': 'AC', 'ALAGOAS': 'AL', 'AMAPA': 'AP', 'AMAZONAS': 'AM', 'BAHIA': 'BA', 'CEARA': 'CE',
    'DISTRITO FEDERAL': 'DF', 'ESPIRITO SANTO': 'ES', 'GOIAS': 'GO', 'MARANHAO': 'MA',
    'MATO GROSSO': 'MT', 'MATO GROSSO DO SUL': 'MS', 'MINAS GERAIS': 'MG', 'PARA': 'PA',
    'PARAIBA': 'PB', 'PARANA': 'PR', 'PERNAMBUCO': 'PE', 'PIAUI': 'PI', 'RIO DE JANEIRO': 'RJ',
    'RIO GRANDE DO NORTE': 'RN', 'RIO GRANDE DO SUL': 'RS', 'RONDONIA': 'RO', 'RORAIMA': 'RR',
    'SANTA CATARINA': 'SC', 'SAO PAULO': 'SP', 'SERGIPE': 'SE', 'TOCANTINS': 'TO',
}
PRODUTOS = {
    'GASOLINA COMUM': 'gasolina', 'GASOLINA ADITIVADA': 'aditivada', 'ETANOL HIDRATADO': 'etanol', 'ETANOL': 'etanol',
    'DIESEL S10': 'diesel_s10', 'DIESEL S500': 'diesel', 'GNV': 'gnv', 'GLP': 'glp',
}


def sem_acento(texto):
    return ''.join(c for c in unicodedata.normalize('NFD', texto) if unicodedata.category(c) != 'Mn').upper().strip()


def linhas(caminho):
    z = zipfile.ZipFile(caminho)
    textos = []
    if 'xl/sharedStrings.xml' in z.namelist():
        for si in ET.fromstring(z.read('xl/sharedStrings.xml')).iter(NS + 'si'):
            textos.append(''.join(t.text or '' for t in si.iter(NS + 't')))
    planilhas = sorted(n for n in z.namelist() if re.fullmatch(r'xl/worksheets/sheet\d+\.xml', n))
    for row in ET.fromstring(z.read(planilhas[0])).iter(NS + 'row'):
        celulas = {}
        for c in row.iter(NS + 'c'):
            coluna = 0
            for letra in re.match(r'[A-Z]+', c.get('r')).group(0):
                coluna = coluna * 26 + ord(letra) - 64
            v = c.find(NS + 'v')
            if c.get('t') == 's' and v is not None:
                valor = textos[int(v.text)]
            elif c.get('t') == 'inlineStr':
                valor = ''.join(t.text or '' for t in c.iter(NS + 't'))
            else:
                valor = v.text if v is not None else ''
            celulas[coluna - 1] = (valor or '').strip()
        if celulas:
            yield [celulas.get(i, '') for i in range(max(celulas) + 1)]


MINUSCULAS = {'De', 'Da', 'Do', 'Das', 'Dos', 'E', 'Em'}


def nome(texto):
    palavras = texto.strip().title().split()
    return ' '.join(p.lower() if i and p in MINUSCULAS else p for i, p in enumerate(palavras))


def baixar(url, destino):
    pedido = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (atualizar_anp)'})
    with urllib.request.urlopen(pedido, timeout=120) as resposta, open(destino, 'wb') as saida:
        saida.write(resposta.read())


def arquivo_mais_recente():
    pedido = urllib.request.Request(PAGINA, headers={'User-Agent': 'Mozilla/5.0 (atualizar_anp)'})
    with urllib.request.urlopen(pedido, timeout=120) as resposta:
        html = resposta.read().decode('utf-8', 'replace')
    links = re.findall(r'href="(https://www\.gov\.br/anp/[^"]*/revendas_lpc_[^"]+\.xlsx)"', html)
    if not links:
        sys.exit('Não achei o link da planilha semanal na página da ANP.')
    return links[0]


def data_excel(numero):
    import datetime
    try:
        return (datetime.date(1899, 12, 30) + datetime.timedelta(days=int(float(numero)))).isoformat()
    except ValueError:
        return ''


def converter(caminho):
    postos = {}
    periodo = ''
    cabecalho = None
    for linha in linhas(caminho):
        if cabecalho is None:
            if linha and linha[0].startswith('PERÍODO'):
                periodo = linha[0].split(':', 1)[1].strip()
            if linha and linha[0] == 'CNPJ':
                cabecalho = {sem_acento(nome): i for i, nome in enumerate(linha)}
            continue
        campo = lambda nome: linha[cabecalho[nome]] if cabecalho[nome] < len(linha) else ''
        produto = PRODUTOS.get(sem_acento(campo('PRODUTO')))
        uf = UFS.get(sem_acento(campo('ESTADO')))
        if not produto or not uf:
            continue
        try:
            preco = round(float(campo('PRECO DE REVENDA').replace(',', '.')), 2)
        except ValueError:
            continue
        cnpj = re.sub(r'\D', '', campo('CNPJ')).zfill(14)
        posto = postos.setdefault((uf, cnpj), {
            'id': cnpj,
            'nome': nome(campo('FANTASIA') or campo('RAZAO')),
            'end': ' '.join(p for p in (nome(campo('ENDERECO')), campo('NUMERO')) if p),
            'bairro': nome(campo('BAIRRO')),
            'cep': re.sub(r'\D', '', campo('CEP')),
            'cidade': nome(campo('MUNICIPIO')),
            'bandeira': nome(campo('BANDEIRA')),
            'data': data_excel(campo('DATA DA COLETA')),
            'p': {},
        })
        posto['p'][produto] = preco

    geo = {}
    caminho_geo = os.path.join(SAIDA, 'geo.json')
    if os.path.exists(caminho_geo):
        with open(caminho_geo, encoding='utf-8') as f:
            geo = json.load(f)
    por_uf = {}
    for (uf, _), posto in postos.items():
        if geo.get(posto['id']):
            posto['g'] = geo[posto['id']]
        por_uf.setdefault(uf, []).append(posto)
    os.makedirs(SAIDA, exist_ok=True)
    indice = {'periodo': periodo, 'fonte': 'ANP - Levantamento de Preços de Combustíveis', 'ufs': {}, 'centros': {}}
    for uf, lista in sorted(por_uf.items()):
        lista.sort(key=lambda p: (p['cidade'], p['nome']))
        with open(os.path.join(SAIDA, uf + '.json'), 'w', encoding='utf-8') as f:
            json.dump(lista, f, ensure_ascii=False, separators=(',', ':'))
        cidades = {}
        pontos = {}
        for p in lista:
            cidades[p['cidade']] = cidades.get(p['cidade'], 0) + 1
            if p.get('g') and len(p['g']) == 2:
                pontos.setdefault(p['cidade'], []).append(p['g'])
        indice['ufs'][uf] = cidades
        centros = {}
        for cidade in cidades:
            centro = geo.get('cidade:' + uf + ':' + cidade)
            if not centro and pontos.get(cidade):
                lat = sorted(g[0] for g in pontos[cidade])[len(pontos[cidade]) // 2]
                lng = sorted(g[1] for g in pontos[cidade])[len(pontos[cidade]) // 2]
                centro = [lat, lng]
            if centro:
                centros[cidade] = [round(centro[0], 4), round(centro[1], 4)]
        indice.setdefault('centros', {})[uf] = centros
    with open(os.path.join(SAIDA, 'index.json'), 'w', encoding='utf-8') as f:
        json.dump(indice, f, ensure_ascii=False, separators=(',', ':'))
    return periodo, len(postos), len(por_uf)


def main():
    if len(sys.argv) > 1:
        caminho = sys.argv[1]
    else:
        url = arquivo_mais_recente()
        caminho = os.path.join(tempfile.mkdtemp(), 'revendas.xlsx')
        print('Baixando', url)
        baixar(url, caminho)
    periodo, postos, ufs = converter(caminho)
    print(f'{periodo}: {postos} postos em {ufs} estados')


if __name__ == '__main__':
    main()
