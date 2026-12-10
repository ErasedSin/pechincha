"""Gera icon-192.png e icon-512.png (o mesmo desenho do icon.svg) só com a biblioteca padrão."""
import math
import os
import struct
import zlib

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FUNDO = (0x13, 0x20, 0x2b)
AMARELO = (0xff, 0xd6, 0x0a)
VERMELHO = (0xc8, 0x10, 0x2e)
TAG = [(14, 22), (40, 22), (52, 32), (40, 42), (14, 42)]
LINHAS = [((19, 28), (33, 28)), ((19, 32), (30, 32)), ((19, 36), (33, 36))]


def gira(x, y):
    a = math.radians(12)
    dx, dy = x - 32, y - 32
    return 32 + dx * math.cos(a) - dy * math.sin(a), 32 + dx * math.sin(a) + dy * math.cos(a)


def dentro(poly, x, y):
    c = False
    for i in range(len(poly)):
        x1, y1 = poly[i]
        x2, y2 = poly[i - 1]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            c = not c
    return c


def dist_seg(px, py, a, b):
    (ax, ay), (bx, by) = a, b
    t = max(0, min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)))
    return math.hypot(px - ax - t * (bx - ax), py - ay - t * (by - ay))


def cor(x, y):
    gx, gy = gira(x, y)
    if dentro(TAG, gx, gy):
        if math.hypot(gx - 42, gy - 32) <= 3:
            return FUNDO
        if any(dist_seg(gx, gy, a, b) <= 1.5 for a, b in LINHAS):
            return VERMELHO
        return AMARELO
    return FUNDO


def png(tamanho, caminho):
    amostras = 3
    linhas = []
    for py in range(tamanho):
        linha = bytearray([0])
        for px in range(tamanho):
            soma = [0, 0, 0]
            for sy in range(amostras):
                for sx in range(amostras):
                    x = (px + (sx + .5) / amostras) * 64 / tamanho
                    y = (py + (sy + .5) / amostras) * 64 / tamanho
                    c = cor(x, y)
                    for i in range(3):
                        soma[i] += c[i]
            linha += bytes(round(s / amostras ** 2) for s in soma)
        linhas.append(bytes(linha))
    bruto = zlib.compress(b''.join(linhas), 9)

    def bloco(tipo, dados):
        return struct.pack('>I', len(dados)) + tipo + dados + struct.pack('>I', zlib.crc32(tipo + dados))

    with open(caminho, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + bloco(b'IHDR', struct.pack('>IIBBBBB', tamanho, tamanho, 8, 2, 0, 0, 0))
                + bloco(b'IDAT', bruto) + bloco(b'IEND', b''))


if __name__ == '__main__':
    for t in (192, 512):
        png(t, os.path.join(RAIZ, f'icon-{t}.png'))
        print(f'icon-{t}.png')
