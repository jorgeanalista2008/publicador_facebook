"""Genera las imágenes de la primera serie a partir de los borradores locales."""
import json
from pathlib import Path
import sys

from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parent.parent
SERIE = ROOT / 'mentalidad_de_acero' / 'serie_01_borradores.json'
FONDOS = ROOT / 'mentalidad_de_acero' / 'assets_diciembre'
FUENTE = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
FUENTE_REGULAR = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'


def dividir(draw, texto, fuente, max_ancho):
    lineas, linea = [], ''
    for palabra in texto.split():
        candidata = f'{linea} {palabra}'.strip()
        if linea and draw.textlength(candidata, font=fuente) > max_ancho:
            lineas.append(linea)
            linea = palabra
        else:
            linea = candidata
    if linea:
        lineas.append(linea)
    return lineas


def generar(post, fondo, numero):
    base = ImageOps.fit(Image.open(fondo).convert('RGB'), (1080, 1350), method=Image.Resampling.LANCZOS).convert('RGBA')
    base.alpha_composite(Image.new('RGBA', base.size, (7, 11, 17, 190)))
    draw = ImageDraw.Draw(base)
    grande = ImageFont.truetype(FUENTE, 64)
    chico = ImageFont.truetype(FUENTE_REGULAR, 31)
    etiqueta = ImageFont.truetype(FUENTE, 25)
    draw.line((90, 115, 190, 115), fill='#d9b775', width=5)
    draw.text((90, 145), 'MENTALIDAD Y ACCIÓN', font=etiqueta, fill='#d9b775')
    lineas = dividir(draw, post['frase_imagen'], grande, 900)
    y = 400
    for linea in lineas:
        draw.text((90, y), linea, font=grande, fill='#f7f5f0', stroke_width=1)
        y += 92
    draw.line((90, y + 20, 190, y + 20), fill='#d9b775', width=4)
    y += 65
    for linea in dividir(draw, post['subtitulo_imagen'], chico, 850):
        draw.text((90, y), linea, font=chico, fill='#d5d9df')
        y += 48
    draw.line((90, 1195, 990, 1195), fill='#8f7954', width=2)
    draw.text((90, 1220), 'METALIDAD DE ACERO', font=etiqueta, fill='#f1e1bf')
    draw.text((900, 1220), f'{numero:02d} / 06', font=etiqueta, fill='#d9b775')
    destino = ROOT / post['imagen']
    destino.parent.mkdir(parents=True, exist_ok=True)
    base.convert('RGB').save(destino, quality=92, optimize=True)
    print(destino.relative_to(ROOT))


if __name__ == '__main__':
    publicaciones = json.loads(SERIE.read_text(encoding='utf-8'))
    fondos = ['bg_statue_1.jpg', 'bg_mountain_1.jpg', 'bg_stormy_1.jpg',
              'bg_roman_1.jpg', 'bg_mountain_2.jpg', 'bg_warrior_1.jpg']
    if len(publicaciones) != len(fondos):
        sys.exit('La cantidad de borradores no coincide con la de fondos.')
    for numero, (post, fondo) in enumerate(zip(publicaciones, fondos), 1):
        generar(post, FONDOS / fondo, numero)
