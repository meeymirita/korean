"""Build a new, isolated proof from one UTF-8 source and separate cover, panorama and scene illustrations."""
import argparse
import base64
import json
import re
from pathlib import Path
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('source', type=Path)
parser.add_argument('output', type=Path, help='New proof directory, never an existing release')
options = parser.parse_args()
T = options.source.parent
B = options.output

def panel(i, title, s):
    return '<div class="panel">' + img(i) + '<div><b>' + title + '</b><br><br>' + s.replace('|', '<br>') + '</div></div>'

def card(s, c='night'):
    return f'<div class="{c}">' + s.replace('|', '<br>') + '</div>'

def chat(*rows):
    return '<div class="chat">' + ''.join(('<p><b>' + s.replace('|', '</b>', 1) + '</p>' for s in rows)) + '</div>'

def table(*rows):
    return '<table>' + ''.join(('<tr><td>' + s.replace('|', '</td><td>') + '</td></tr>' for s in rows)) + '</table>'

def q(n, s, r=1):
    return f'<label class="task"><i>{n:02}</i><span>{s}</span><textarea rows="{r}" style="height:{39 * r}px" aria-label="Ответ {n}" id="q{n}" spellcheck="false"></textarea></label>'

def page(t, sub, body, note):
    n = len(a) + 1
    total = 4 if key else 20
    nav = '' if key else '<a href="#p3">목록\u300003</a>'
    nav += f'<a href="#p{n + 1}">ДАЛЬШЕ\u3000›</a>' if n < total else '끝'
    a.append(f'<section id="p{n}"><header><span>우리말\u3000 /\u3000 D E T E C T I V E</span><i>{num}\u3000 /\u3000{n:02} — {total}</i></header><div class="row"><h1>{t}</h1><b>{sub}</b></div>{body}<aside>{note}</aside><footer>서울의 비밀\u3000 /\u3000 {ko} {nav}</footer></section>')
script = "<script>\nlet fields=[...document.querySelectorAll('textarea')],msg=document.querySelector('#state'),key='urimal.case01.v2.';\nfor(let f of fields){try{f.value=localStorage.getItem(key+f.id)||''}catch{}f.oninput=()=>{try{localStorage.setItem(key+f.id,f.value);msg.textContent='В этом браузере ✓'}catch{msg.textContent='Без сохранения'}}}\nfunction save(){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([fields.map((f,i)=>(i+1)+'. '+f.previousElementSibling.innerText+'\\n'+f.value).join('\\n\\n')],{type:'text/plain;charset=utf-8'}));a.download='Дело NN — мои ответы.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}\n</script>"

def finish(name):
    bar = '' if key else '<nav class="bar"><a href="#p3">Улики</a><a href="#p20">Версия</a><button onclick="save()">Скачать мои записи</button><span id="state">Мои записи</span></nav>'
    (D / name).write_text('<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + title + ' · ' + ('Финал' if key else 'Дело ' + num + '') + '</title><style>' + css + '</style><body><main>' + bar + ''.join(a) + '</main>' + ('' if key else script) + '</body></html>')

def img(i, cl=''):
    path = T / ('cover.jpg' if cl == 'hero' else 'wide.jpg' if cl == 'wide' else f'{num}-{i}.jpg')
    data = base64.b64encode(path.read_bytes()).decode()
    return f'<img class="{cl}" alt="Иллюстрация {i + 1}" src="data:image/jpeg;base64,{data}">'

def body(s):
    out = ''
    for block in s.split('~'):
        kind = block[0]
        lines = block[1:].split(';')
        if kind == '@':
            out += panel(int(lines[0]), lines[1], lines[2])
        elif kind == '&':
            out += chat(*lines)
        elif kind == '#':
            out += table(*lines)
        elif kind == '%':
            out += '<div class="grid">' + ''.join(('<figure>' + img(int(k)) + '<p>' + title + '</p></figure>' for k, title in zip(lines[::2], lines[1::2]))) + '</div>'
        elif kind in '+-':
            out += card(block[1:], 'night' if kind == '+' else 'paper')
        else:
            raise ValueError(s)
    return out
file = options.source.name
if __name__ == '__main__':
    meta, *cases = (T / file).read_text().strip().split('\n\n')
    header, intro, desc, cast, plot, chron, visual, alts, *goals = meta.splitlines()
    num, title, ko, slug, date, dark, accent, light, back = header.split('|')
    alts = alts.split('|')
    if (len(goals), len(alts), len(cases)) != (5, 9, 17):
        raise ValueError('Expected 5 goals, 9 images, 16 clues and a finale')
    if any((len(g.split('|')) != 3 for g in goals)):
        raise ValueError('Expected three parts for every goal')
    if not re.fullmatch('[0-9]{2}', num) or not re.fullmatch('[a-z0-9][a-z0-9-]{0,40}', slug) or slug == 'catalog':
        raise ValueError('Invalid number or slug')
    if '/' in title or any((x in (T / file).read_text() for x in '<>')):
        raise ValueError('Use plain text without markup or path separators')
    for color in (dark, accent, light, back):
        if not re.fullmatch('#[a-fA-F0-9]{6}', color):
            raise ValueError(color)
    for j in range(9):
        if not (T / f'{num}-{j}.jpg').is_file():
            raise ValueError(f'Missing image {j}')
    B.mkdir(parents=True, exist_ok=False)
    D = B / (num + ' - ' + title)
    D.mkdir(exist_ok=True)
    a = []
    key = False
    original = (Path(__file__).resolve().parents[1] / 'assets/reader.css').read_text()
    css = original.replace('#14273c', dark).replace('#206965', accent).replace('#e3f2ef', light).replace('#e8f4ef', light).replace('#dfe6eb', back)
    script = script.replace('case01.v2', 'case' + num + '.v1').replace('Дело NN', 'Дело ' + num)
    a.append(f'<section id="p1" class="cover"><header>우리말\u3000 D E T E C T I V E <b>CASE\u3000{num}</b></header><p>서울의 비밀\u3000 /\u3000 Т А Й Н Ы\u3000 С Е У Л А</p>' + img(0, 'hero') + f'<h1>{title}</h1><div class="row"><b>{ko}\u3000 /\u3000 {date}</b><a href="#p2">ОТКРЫТЬ ДЕЛО\u3000 ›</a></div></section>')
    qs = [g.split('|') for g in goals]
    page('С чего всё началось', date, img(1, 'wide') + '<p>' + intro + '</p><h2>Пять вопросов дела</h2><ol>' + ''.join(('<li>' + g[0] + '</li>' for g in qs)) + '</ol>', 'Все события вымышлены. Читай улики по порядку. Пиши по-корейски, сложные выводы можно объяснить по-русски. До страницы 20 оставь файл с ответами закрытым.')
    sections = [c.splitlines() for c in cases[:-1]]
    page('Досье', '목록', panel(0, '서울의 비밀\u3000 /\u3000 ' + num, cast) + '<div class="grid">' + ''.join((f"""<a href="#p{i}"><b>{i:02}</b>{c[0].split('|')[1]}</a>""" for i, c in enumerate(sections, 4))) + '<a href="#p20"><b>20</b>내 답</a></div>', 'Начни с 04. Открывай улики нажатием или по номеру страницы. Внизу каждой страницы 목록 ведёт сюда. Сноски помогают с незнакомыми словами.')
    answers = []
    for i, parts in enumerate(sections, 4):
        if len(parts) != 5:
            raise ValueError(parts)
        head, blocks, x, y, note = parts
        label, tab = head.split('|')
        text = body(blocks)
        for line in (x, y):
            question, answer = line.split('|')
            answers.append(answer)
            text += q(len(answers), question, 2)
        page(label, tab, text, note)
    page('Твоя версия', '내 답', card('어떤 단서가 중요해요?\u3000\u3000_____ 쪽\u3000 +\u3000 _____ 쪽', 'paper') + ''.join((q(33 + i, g[1], 2) for i, g in enumerate(qs))), 'Какие две улики убедили тебя больше всего? Запиши номера страниц, ответь на пять вопросов и открой отдельный файл «Ответы» для самопроверки.')
    finish('index.html')
    html = (D / 'index.html').read_text()
    assert html.count('<textarea') == 37
    item = dict(slug=slug, title=title, ko=ko, series='Тайны Сеула', number=num, pages=20, cover=re.search('src="(data:image/jpeg;[^"]+)"', img(0))[1], questions=[g[0] for g in qs], description=desc)
    (B / (slug + '.json')).write_text(json.dumps({'html': re.sub('<script>.*?</script>|<nav.*?</nav>', '', html, flags=re.S)}, ensure_ascii=False))
    (B / (num + '-meta.json')).write_text(json.dumps(item, ensure_ascii=False))
    a = []
    key = True
    last, scene, epilogue, gloss = cases[-1].splitlines()
    page(last, '결말', body(scene) + card(epilogue, 'paper'), gloss)
    for start, end, t in [(1, 16, 'Первые улики'), (17, 32, 'Проверка версий'), (33, 37, 'Пять выводов')]:
        allans = answers + [g[2] for g in qs]
        page(t, '정답', '<div class="key">' + ''.join((f'<p><b>{k:02}</b>{allans[k - 1]}</p>' for k in range(start, end + 1))) + '</div>' + ('' if start < 33 else card('다시 읽어요\u3000 /\u3000 ' + ko + '|' + visual, 'paper')), 'Возможны другие формулировки. При проверке важны смысл, действующие лица, время и подтверждение из улик.')
    finish('Ответы.html')
    doc = f'# Дело {num} · {title} · {ko}\n\n**Сценарий со спойлерами. Авторская версия 1, на проверке.** [Играть](index.html) · [Печать](Дело.pdf) · [Самопроверка](Ответы.html) · [Печатный ключ](Ответы.pdf)\n\n## Завязка\n\n{intro}\n\n## Что нужно выяснить\n\n' + '\n'.join((f'{i}. {g[0]}' for i, g in enumerate(qs, 1))) + f"\n\n## Действующие лица и визуальные ориентиры\n\n{cast.replace('|', ' · ')}\n\n" + '\n'.join((f'- Кадр {i + 1}. {s}' for i, s in enumerate(alts))) + f'\n\n## Авторская версия и мотивы\n\n{plot}\n\n## Хронология\n\n' + '\n'.join(('- ' + s for s in chron.split('|'))) + f'\n\n## Как доказать разгадку\n\n' + '\n'.join((f'- **{g[0]}** {g[2]}' for g in qs)) + f'\n\n{visual}\n\n## Полный сценарий в порядке чтения\n\nСтр. 1 — обложка, стр. 2 — завязка и пять вопросов, стр. 3 — оглавление. В обозначениях ниже время стоит рядом с говорящим, таблицы читаются по строкам. Иллюстрации встроены в HTML.\n\n'

    def transcript(blocks):
        out = []
        for b in blocks.split('~'):
            rows = b[1:].split(';')
            if b[0] == '@':
                rows = ['*' + alts[int(rows[0])] + '*', *rows[1:]]
            if b[0] == '%':
                rows = [rows[j + 1] + ' — ' + alts[int(rows[j])] for j in range(0, len(rows), 2)]
            out += ['- ' + v.replace('|', ' · ') for v in rows]
        return '\n'.join(out)
    for i, (h, b, x, y, n) in enumerate(sections, 4):
        doc += f"### {i:02} · {h.replace('|', ' · ')}\n\n{transcript(b)}\n\n"
        for j, l in enumerate([x, y], 2 * i - 7):
            z, v = l.split('|')
            doc += f'**{j:02}. {z}**  \n{v}\n\n'
        doc += 'Сноска — ' + n + '\n\n'
    doc += '### 20 · Итоговая версия\n\n' + '\n'.join((f'- {i}. {v} — {r}' for i, (_, v, r) in enumerate(qs, 33))) + f'\n\n## Финал · {last}\n\n{transcript(scene)}\n\n{epilogue}\n\n{gloss}\n\n## Сборка\n\nИмя на полке — {slug}. Номера страниц p1–p20, полей q1–q37. При правке сверить задания с ключом, перепечатать оба HTML в A4 с фоном и проверить переходы. Для сайта использовать только читательскую часть.\n'
    (D / 'Сценарий.md').write_text(doc)
    print(num, title, len(html))
