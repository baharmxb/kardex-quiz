"""Rebuild the quiz JSON and figure assets from the parent kardexorg20.pdf."""

from collections import Counter
from io import BytesIO
import json
from pathlib import Path
import re
import shutil
import sys

PROJECT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT.parent))
from kardex_pdf import SOURCE, fitz, read_questions
import cv2
import numpy as np
from PIL import Image, ImageChops

FIGURES = PROJECT / 'public' / 'figures'
NUMBERS = str.maketrans('۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789')
FA_NUMBERS = str.maketrans('0123456789', '۰۱۲۳۴۵۶۷۸۹')
PUNCT = '-–—ـ().:)'
# The source labels both of the last two choices «۳» in 10-06 and
# places option 4 above option 3 in 15-24.
PRINTED_OPTION_ORDER = {'10-06': [1, 2, 3, 3], '15-24': [1, 2, 4, 3]}
CHOICE_ORDER = {'15-24': [0, 1, 3, 2]}


def cell_chars(traces, clip):
    seen = set()
    chars = []
    for trace in traces:
        for code, _, (x, y), _ in trace['chars']:
            if not (clip.x0 - .6 <= x < clip.x1 + .2 and clip.y0 <= y < clip.y1):
                continue
            char = chr(code).translate(NUMBERS)
            signature = (round(x, 1), round(y, 1), char)
            if signature in seen:
                continue
            seen.add(signature)
            red = bool(trace['color'] and len(trace['color']) == 3
                       and trace['color'][0] > .55 and trace['color'][1] < .3)
            chars.append((x, y, char, red))
    chars.sort(key=lambda c: c[1])
    lines = []
    for char in chars:
        if not lines or char[1] > lines[-1][0][1] + 4.5:
            lines.append([])
        lines[-1].append(char)
    return [sorted(line, key=lambda c: -c[0]) for line in lines if any(c[2].strip() for c in line)]


def raw(line):
    return ''.join(char[2] for char in line)


def clean(value):
    value = value.replace('☑', '').replace('\ufffd', '').replace('ي', 'ی').replace('ك', 'ک')
    value = re.sub(r'\d+(?:(?:[./٫٬،–-])\d+)*', lambda m: m[0][::-1], value)
    value = re.sub(r'\s+([؟،؛.!])', r'\1', value)
    return ' '.join(value.split()).translate(FA_NUMBERS)


def starts(line):
    value = raw(line)
    # A second option on the same baseline starts after the wide gap in the table.
    pattern = rf'(?<!\S)([1-4])\s*([{re.escape(PUNCT)}])|^\s*([1-4])(?=[^\d])'
    for m in re.finditer(pattern, value):
        i = m.start()
        if value[:i].strip() and not re.search(r'\s{2,}$', value[:i]):
            if i == 0 or line[i - 1][0] - line[i][0] < 14:
                continue
        yield i, m.end(), int(m[1] or m[3])


def split_text(lines, pictorial, key):
    stem = [re.sub(r'^\s*\d+\s*[-–—ـ.:()]*\s*', '', raw(lines[0]))]
    choices = [[] for _ in range(4)]
    colors = Counter()
    active = None
    printed_order = PRINTED_OPTION_ORDER.get(key, [1, 2, 3, 4])
    canonical_order = CHOICE_ORDER.get(key, range(4))
    found = 0
    for line in lines[1:]:
        stops = list(starts(line)) if not pictorial else []
        cursor = 0
        for start, end, number in stops:
            if found == 4 or number != printed_order[found]:
                continue
            if active is not None and start > cursor:
                part = line[cursor:start]
                choices[active].append(raw(part))
                colors[active] += sum(c[3] and c[2].strip() != '' for c in part)
            active = canonical_order[found]
            found += 1
            cursor = end
        part = line[cursor:]
        if active is None:
            stem.append(raw(part))
        else:
            choices[active].append(raw(part))
            colors[active] += sum(c[3] and c[2].strip() != '' for c in part)
    return clean(' '.join(stem)), [clean(' '.join(option)) for option in choices], colors


def crop_asset(image, filename):
    image = image.convert('RGBA')
    if image.getextrema()[3][0] < 255:
        content = image.getchannel('A').getbbox()
    else:
        rgb = image.convert('RGB')
        bg = Image.new('RGB', rgb.size, rgb.getpixel((0, 0)))
        content = ImageChops.difference(rgb, bg).convert('L').point(lambda n: 255 if n > 34 else 0).getbbox()
    if content:
        left, top, right, bottom = content
        image = image.crop((max(0, left-5), max(0, top-5),
                            min(image.width, right+5), min(image.height, bottom+5)))
    image.save(FIGURES / filename, lossless=True, method=5)
    return f'figures/{filename}'


def images_for(page, blocks, cell, drawings):
    results = []
    for block in blocks:
        box = fitz.Rect(block['bbox'])
        if (box & cell).get_area() < box.get_area() / 2:
            continue
        bitmap = Image.open(BytesIO(block['image'])).convert('RGBA')
        if block.get('mask'):
            bitmap.putalpha(Image.open(BytesIO(block['mask'])).convert('L'))
        results.append((box, bitmap))
    if results:
        return results

    # Filled or outlined vector figures are also used for shapes and colors.
    for path in sorted(drawings, key=lambda item: -item['rect'].get_area()):
        box = path['rect']
        if not cell.contains(box) or min(box.width, box.height) < 14 or max(box.width, box.height) > 160:
            continue
        fill = path['fill']
        if fill and (.83 < min(fill) < .87 and max(fill) - min(fill) < .01):
            continue  # The repeated diagonal source watermark.
        if not path['color'] and not fill:
            continue
        if fill == (0, 0, 0) and not path['color']:
            continue
        if any((box & kept).get_area() > box.get_area() * .85 for kept, _ in results):
            continue
        raster = page.get_pixmap(matrix=fitz.Matrix(3, 3), clip=box + (-3, -3, 3, 3))
        results.append((box, Image.open(BytesIO(raster.tobytes()))))
    return results


def picture_options(question, images, star):
    if len(images) != 1:
        raise ValueError(f'{question.key} expected a single composite image, got {len(images)}')
    box, bitmap = images[0]
    my = separator(bitmap, 'y')
    options = []
    for y0, y1 in [(0, my), (my, bitmap.height)]:
        row = bitmap.crop((0, y0, bitmap.width, y1))
        mx = separator(row, 'x')
        for x0, x1 in [(mx, row.width), (0, mx)]:
            figure = remove_printed_number(row.crop((x0, 0, x1, row.height)))
            filename = f'{question.key}-option-{len(options)+1}.webp'
            options.append({'image': crop_asset(figure, filename)})
    if star is None:
        # 03-28 uses a square next to the blue swatch, in the lower-left position.
        return options, 3
    center = (star.tl + star.br) / 2
    correct = (2 if center.y > (box.y0 + box.y1) / 2 else 0) + (
        1 if center.x < (box.x0 + box.x1) / 2 else 0
    )
    return options, correct


def separator(image, axis):
    """Find the least occupied seam near the middle of a transparent composite."""
    alpha = image.getchannel('A').point(lambda value: 255 if value > 32 else 0)
    if axis == 'y':
        alpha = alpha.transpose(Image.Transpose.TRANSPOSE)
    width, height = alpha.size
    counts = [alpha.crop((i, 0, i + 1, height)).histogram()[255] for i in range(width)]
    return min(range(int(width * .36), int(width * .64)),
               key=lambda i: (sum(counts[i-1:i+2]), abs(i - width / 2)))


def remove_printed_number(image):
    """Erase the source dash/digit pair when it is separate from the figure."""
    rgba = np.array(image)
    _, labels, stats, _ = cv2.connectedComponentsWithStats(
        (rgba[:, :, 3] > 90).astype(np.uint8), connectivity=8,
    )
    for dash_id, (x, y, width, height, area) in enumerate(stats[1:], 1):
        if not (x > image.width * .42 and 11 <= width <= 30 and height <= 5 and 20 <= area <= 140):
            continue
        if rgba[labels == dash_id, :3].mean() > 65:
            continue
        for digit_id, (dx, dy, dw, dh, da) in enumerate(stats[1:], 1):
            if not (0 <= dx - x - width <= 13 and 7 <= dw <= 36 and 20 <= dh <= 46
                    and dy < y < dy + dh and 95 <= da <= 480):
                continue
            if rgba[labels == digit_id, :3].mean() > 65:
                continue
            mark = np.isin(labels, [dash_id, digit_id]).astype(np.uint8)
            rgba[cv2.dilate(mark, np.ones((5, 5), np.uint8)) > 0, 3] = 0
            return Image.fromarray(rgba)
    return image


def answer_stars(drawings, clip):
    return [path['rect'] for path in drawings if path['type'] == 'fs'
            and len(path['items']) == 10 and path['fill'] and path['color']
            and path['fill'][1] > path['fill'][0] > path['fill'][2]
            and path['rect'].intersects(clip)]


def main():
    FIGURES.mkdir(parents=True, exist_ok=True)
    with fitz.open(SOURCE) as src:
        exams = {str(n): [] for n in range(1, 21)}
        issues = []
        page_cache = {}
        for question in read_questions(src):
            page = src[question.page]
            if question.page not in page_cache:
                page_cache[question.page] = (
                    page.get_texttrace(),
                    [block for block in page.get_text('dict')['blocks'] if block['type'] == 1],
                    page.get_drawings(),
                )
            traces, blocks, drawings = page_cache[question.page]
            lines = cell_chars(traces, question.clip)
            stars = answer_stars(drawings, question.clip)
            images = images_for(page, blocks, question.clip, drawings)
            pictorial = bool(stars) or question.key == '03-28'
            stem, values, colors = split_text(lines, pictorial, question.key)
            if pictorial:
                options, correct = picture_options(question, images, stars[0] if stars else None)
                figures = []
            else:
                correct = colors.most_common(1)[0][0] if colors else None
                if not all(values) or correct is None or sum(bool(v) for v in colors.values()) != 1:
                    issues.append((question.key, stem, values, dict(colors), [raw(line) for line in lines]))
                options = [{'text': value} for value in values]
                figures = [crop_asset(bitmap, f'{question.key}-figure-{i+1}.webp')
                           for i, (_, bitmap) in enumerate(images)]
            exams[str(question.test)].append({
                'number': question.number, 'page': question.page + 1,
                'text': stem, 'figures': figures, 'options': options, 'correct': correct,
            })
    for issue in issues:
        print(json.dumps(issue, ensure_ascii=False))
    assert not issues, f'{len(issues)} extraction issues. Review the source cells before publishing.'
    assert len(exams) == 20 and all(len(questions) == 30 for questions in exams.values())
    print(f'{sum(map(len, exams.values()))} questions with a complete answer key')
    (PROJECT / 'data' / 'exams.json').write_text(json.dumps(exams, ensure_ascii=False, indent=2), encoding='utf-8')
    fonts = PROJECT / 'public' / 'fonts'
    fonts.mkdir(exist_ok=True)
    for name in ('BNazanin.ttf', 'BNaznnBd.ttf'):
        shutil.copyfile(Path('C:/Windows/Fonts') / name, fonts / name)


if __name__ == '__main__':
    main()
