"""Build the font-casting presentation: one self-contained HTML with subset fonts.

Run from the repo root:
    python tools/fonts/casting_deck.py

Fonts are subset to the glyphs the slides use, converted to WOFF2 and inlined as
base64, so the file opens offline and can be sent as-is.
"""

import base64
import io
import os
import subprocess
import sys
import tempfile

def _repo_root() -> str:
    here = os.path.dirname(os.path.abspath(__file__))
    while not os.path.exists(os.path.join(here, "package.json")):
        parent = os.path.dirname(here)
        if parent == here:
            raise SystemExit("repository root not found")
        here = parent
    return here


ROOT = _repo_root()
FONTS = os.path.join(ROOT, "tmp", "font-casting", "fonts")
OUT = os.path.join(ROOT, "docs", "font-casting", "presentation.html")

# family -> source file (variable fonts keep their axes)
SOURCES = {
    "Literata": "Literata[opsz,wght].ttf",
    "PT Serif": "PT_Serif-Web-Regular.ttf",
    "Source Serif 4": "SourceSerif4[opsz,wght].ttf",
    "Alegreya": "Alegreya[wght].ttf",
    "Lora": "Lora[wght].ttf",
    "Bitter": "Bitter[wght].ttf",
    "Vollkorn": "Vollkorn[wght].ttf",
    "Merriweather": "Merriweather[opsz,wdth,wght].ttf",
    "Spectral": "Spectral-Regular.ttf",
    "Noto Serif": "NotoSerif[wdth,wght].ttf",
    "Yeseva One": "YesevaOne-Regular.ttf",
    "Russo One": "RussoOne-Regular.ttf",
    "PT Sans": "PT_Sans-Web-Regular.ttf",
    "Noto Sans": "NotoSans[wdth,wght].ttf",
    "Fira Sans": "FiraSans-Regular.ttf",
    "Literata Bold": "Literata[opsz,wght].ttf",
    "PT Serif Bold": "PT_Serif-Web-Bold.ttf",
}

# Pin variable axes so the embedded files stay small and rendering is stable.
AXIS_PINS = {
    "Literata": ["wght=400", "opsz=14"],
    "Source Serif 4": ["wght=400", "opsz=14"],
    "Merriweather": ["wght=400", "opsz=18", "wdth=100"],
    "Vollkorn": ["wght=400"],
    "Bitter": ["wght=400"],
    "Lora": ["wght=400"],
    "Alegreya": ["wght=400"],
    "Noto Serif": ["wght=400"],
    "Noto Sans": ["wght=400"],
    "Literata Bold": ["wght=700", "opsz=14"],
}

UNICODES = ",".join(
    [
        "U+0020-007E",
        "U+00A0-00FF",
        "U+0100-017F",
        "U+0180-024F",
        "U+0400-045F",
        "U+0301",
        "U+2010-2027",
        "U+2030-205E",
        "U+2100-2122",
        "U+2190-2193",
    ]
)


def subset(family: str, filename: str) -> str:
    source = os.path.join(FONTS, filename)
    if not os.path.exists(source):
        raise SystemExit(f"missing font: {source}")
    with tempfile.TemporaryDirectory() as tmp:
        target = os.path.join(tmp, "out.woff2")
        pinned = os.path.join(tmp, "pinned.ttf")
        subset_source = source
        pins = AXIS_PINS.get(family)
        if pins:
            subprocess.run(
                [sys.executable, "-m", "fontTools.varLib.instancer", source, *pins, f"--output={pinned}"],
                check=True,
                capture_output=True,
            )
            subset_source = pinned
        cmd = [
            sys.executable,
            "-m",
            "fontTools.subset",
            subset_source,
            f"--unicodes={UNICODES}",
            "--layout-features=kern,liga",
            "--flavor=woff2",
            f"--output-file={target}",
        ]
        subprocess.run(cmd, check=True, capture_output=True)
        data = open(target, "rb").read()
    return base64.b64encode(data).decode("ascii")


def data_uri(path: str, mime: str = "image/jpeg") -> str:
    with open(os.path.join(ROOT, path), "rb") as handle:
        payload = base64.b64encode(handle.read()).decode("ascii")
    return f"data:{mime};base64,{payload}"


def faces() -> str:
    chunks = []
    for family, filename in SOURCES.items():
        b64 = subset(family, filename)
        chunks.append(
            "@font-face{font-family:'%s';font-style:normal;font-weight:100 900;"
            "font-display:block;src:url(data:font/woff2;base64,%s) format('woff2');}"
            % (family, b64)
        )
    return "\n".join(chunks)


RU_TEXT = (
    "Каждый ход можешь продать одну шмотку за двойную цену (остальные "
    "шмотки — по обычной). Если провалил первый бросок на смывку, можешь "
    "сбросить карту и попробовать ещё раз."
)
BE_TEXT = (
    "Кожны ход можаш прадаць адну шмотку за падвойную цану (астатнія шмоткі — "
    "па звычайнай). Калі праваліў першы кідок, можаш скінуць карту і "
    "паспрабаваць яшчэ раз."
)
PL_TEXT = "Zażółć gęślą jaźń — Łódź, Škoda, Čeština, Şişli, Ğ, İstanbul, ő, ű."


def card(family: str, title: str, body: str, footer: str, cls: str = "") -> str:
    return f"""
      <figure class="card {cls}" style="font-family:'{family}'">
        <div class="card-kind">Раса</div>
        <figcaption class="card-title">{title}</figcaption>
        <p class="card-text">{body}</p>
        <div class="card-foot">{footer}</div>
        <div class="card-name">{family}</div>
      </figure>"""


def text_spec(family: str, body: str, size: int = 16) -> str:
    return f"""
      <article class="spec">
        <div class="spec-name">{family}</div>
        <p class="spec-text" style="font-family:'{family}';font-size:{size}px">{body}</p>
      </article>"""


def plank(family: str, label: str) -> str:
    return f"""
      <div class="plank-wrap">
        <div class="plank" style="font-family:'{family}'">Локальная игра</div>
        <div class="plank" style="font-family:'{family}'">Сетевая игра</div>
        <div class="plank-name">{label}</div>
      </div>"""


def build() -> str:
    ru_menu = data_uri("tmp/e2e/shots/pres-ru.jpg")
    be_menu = data_uri("tmp/e2e/shots/pres-be.jpg")

    cards_ru = "".join(
        card(
            family,
            "Хафлинг",
            RU_TEXT,
            "Только для эльфов · 400 золота",
        )
        for family in ["Literata", "PT Serif", "Source Serif 4", "Alegreya"]
    )
    cards_ru_b = "".join(
        card(family, "Хафлинг", RU_TEXT, "Только для эльфов · 400 золота")
        for family in ["Lora", "Merriweather", "Spectral", "Noto Serif"]
    )
    cards_be = "".join(
        card(family, "Хафлінг", BE_TEXT, "Толькі для эльфаў · 400 золата")
        for family in ["Literata", "Source Serif 4", "Vollkorn", "Bitter"]
    )
    titles = "".join(
        plank(family, label)
        for family, label in [
            ("Yeseva One", "Yeseva One — рекомендуемый"),
            ("Russo One", "Russo One — плакатный"),
            ("Literata Bold", "Literata Bold — если один шрифт на всё"),
            ("PT Serif Bold", "PT Serif Bold — нейтральный"),
        ]
    )
    ui = "".join(
        f"""
      <div class="plank-wrap">
        <div class="plank" style="font-family:'{family}';font-size:18px">Создать игру</div>
        <div class="plank" style="font-family:'{family}';font-size:15px">Сложность ИИ: Средне · Настройки таймера · Сегодня</div>
        <div class="plank-name">{family}</div>
      </div>"""
        for family in ["PT Sans", "Noto Sans", "Fira Sans"]
    )

    return f"""<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Кастинг шрифтов — Munchkin Multilang</title>
<style>
{faces()}
*{{box-sizing:border-box}}
html,body{{margin:0;height:100%;background:#141109;color:#efe6d2;
  font-family:'PT Sans','Segoe UI',sans-serif;overflow:hidden}}
#deck{{position:fixed;inset:0;display:flex;transition:transform .45s cubic-bezier(.4,0,.2,1)}}
.slide{{min-width:100vw;height:100vh;padding:4vh 5vw;overflow:auto;
  display:flex;flex-direction:column;justify-content:center;gap:18px}}
.slide.center{{justify-content:center}}
h1{{font-size:clamp(28px,4vw,58px);margin:0;color:#f3b34a;font-weight:400;
  font-family:'Yeseva One',serif;line-height:1.05}}
h2{{font-size:clamp(20px,2.2vw,30px);margin:0 0 4px;color:#f3b34a;
  font-family:'Yeseva One',serif;font-weight:400}}
p.lead{{max-width:1100px;color:#cfc4b1;font-size:clamp(14px,1.25vw,18px);margin:0}}
.note{{max-width:1100px;background:#221e17;border-left:4px solid #f3b34a;
  padding:10px 14px;color:#d9cfbc;font-size:clamp(13px,1.1vw,16px)}}
.grid4{{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;
  align-content:start}}
.cards{{display:flex;gap:16px;flex-wrap:wrap}}
 .card{{width:340px;margin:0;background:#f4ecd8;color:#1b1a18;
  border:6px solid #b99a5f;border-radius:10px;padding:12px 14px 10px;
  box-shadow:0 10px 26px rgba(0,0,0,.5);position:relative}}
.card-kind{{font-size:11px;letter-spacing:.08em;text-transform:uppercase;
  color:#7a6a4a}}
.card-title{{font-size:24px;line-height:1.1;margin:2px 0 8px;
  font-family:'Yeseva One',serif}}
.card-text{{font-size:15px;line-height:1.42;margin:0;color:#2a2723;
  white-space:pre-line}}
.card-foot{{margin-top:8px;font-size:11.5px;color:#6b5d43;
  border-top:1px solid #d3c3a0;padding-top:6px}}
.card-name{{margin-top:6px;font-family:'PT Sans',sans-serif;font-size:11px;
  letter-spacing:.06em;text-transform:uppercase;color:#8a7a58}}
.spec{{background:#221e17;border:1px solid #3a322a;border-radius:8px;
  padding:12px 14px}}
.spec-name{{font-size:11px;letter-spacing:.06em;text-transform:uppercase;
  color:#a89a83;margin-bottom:6px}}
.spec-text{{margin:0;color:#e6dcc7;line-height:1.45}}
table.coverage{{border-collapse:collapse;font-size:clamp(12px,1vw,15px);
  background:#221e17;align-self:start}}
table.coverage th,table.coverage td{{border:1px solid #3a322a;padding:5px 12px;
  text-align:left}}
table.coverage th{{background:#2c261d;color:#f3b34a;font-weight:400}}
.ok{{color:#8fd18f}} .no{{color:#e07070}}
.menus{{display:flex;gap:18px;flex-wrap:wrap}}
.plank-wrap{{background:linear-gradient(#4a2f1d,#2b1a10);border:2px solid #6b4426;
  border-radius:10px;padding:14px 16px;min-width:340px}}
.plank{{background:linear-gradient(#c8945a,#a8743c);border:2px solid #6b4426;
  border-radius:4px;padding:7px 14px;margin:8px 0;color:#2b1a10;font-size:22px;
  font-family:'Yeseva One',serif}}
.plank-name{{font-family:'PT Sans',sans-serif;font-size:12px;color:#a89a83;
  letter-spacing:.05em;text-transform:uppercase}}
.shots{{display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:start}}
.shots figure{{margin:0;min-width:0}}
.shots img{{width:100%;height:auto;max-height:56vh;object-fit:contain;
  border-radius:8px;border:1px solid #3a322a;display:block}}
.shots figcaption{{font-size:12px;color:#a89a83;margin-top:6px}}
.picks{{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}}
.pick{{background:#221e17;border:1px solid #3a322a;border-radius:10px;padding:16px}}
.pick .role{{font-size:11px;text-transform:uppercase;letter-spacing:.08em;
  color:#a89a83}}
.pick .choice{{font-size:clamp(22px,2.4vw,34px);color:#f3b34a;margin:4px 0 8px;
  font-family:'Yeseva One',serif}}
.pick p{{margin:0;font-size:14px;color:#cfc4b1;line-height:1.45}}
.bad{{color:#e07070;font-weight:700}}
.kbd{{position:fixed;right:14px;bottom:12px;font-size:12px;color:#6f6555;
  font-family:'PT Sans',sans-serif}}
.dots{{position:fixed;left:50%;bottom:14px;transform:translateX(-50%);
  display:flex;gap:7px;z-index:9}}
.dots button{{width:9px;height:9px;border-radius:50%;border:0;padding:0;
  background:#4a4134;cursor:pointer}}
.dots button.active{{background:#f3b34a}}
.nav{{position:fixed;top:50%;transform:translateY(-50%);z-index:9;border:0;
  background:#2a2419;color:#f3b34a;width:44px;height:64px;font-size:22px;
  cursor:pointer;border-radius:8px;opacity:.75}}
.nav:hover{{opacity:1}}
.nav.prev{{left:10px}} .nav.next{{right:10px}}
.small{{font-size:12px;color:#7e7360}}
</style>
</head>
<body>
<div id="deck">

<section class="slide center">
  <h1>Кастинг шрифтов</h1>
  <p class="lead" style="font-size:clamp(16px,1.6vw,22px);max-width:900px">
    Munchkin Multilang — выбор шрифтов для русского, белорусского и языков
    с латинской диакритикой. Все кандидаты — SIL OFL, игровые шрифты не
    используются.
  </p>
  <p class="lead">
    Листать: <b>←</b> / <b>→</b> или кнопки по краям. Шрифты встроены в файл —
    интернет не нужен.
  </p>
  <p class="small">2026-12-14 · build 22202510 · шрифты проверены fontTools</p>
</section>

<section class="slide">
  <h2>Зачем кастинг</h2>
  <div class="grid4">
    <article class="spec"><div class="spec-name">Русский — работает</div>
      <p class="spec-text" style="font-family:'Literata'">Меню, лобби, карты и длинные описания рендерятся без «тофу». Это подтверждено живьём.</p></article>
    <article class="spec"><div class="spec-name">Белорусский — две дырки</div>
      <p class="spec-text" style="font-family:'Literata'">Выйсц<span class="bad">□</span> · Увайшл<span class="bad">□</span> як — нет U+0456 (і) и U+045E (ў) в штатной цепочке.</p></article>
    <article class="spec"><div class="spec-name">PL / CS / TR — диакритика</div>
      <p class="spec-text" style="font-family:'Literata'">{PL_TEXT}</p></article>
    <article class="spec"><div class="spec-name">CJK — отдельный слой</div>
      <p class="spec-text" style="font-family:'Noto Serif'">日本語 · 中文 · 한국어 — ни один «универсальный» кандидат не покрывает, нужен Noto JP/SC/KR.</p></article>
  </div>
  <p class="note">Вывод: один шрифт для текста должен закрывать ru + be + pl/cs/tr. Заголовки можно взять отдельным display-шрифтом.</p>
</section>

<section class="slide">
  <h2>Покрытие (проверено cmap)</h2>
  <table class="coverage">
    <thead><tr><th>Шрифт</th><th>Кириллица</th><th>Бел. Ў ў І і</th><th>Лат. диакритика</th><th>— « » … №</th></tr></thead>
    <tbody>
      <tr><td>Literata</td><td class="ok">66/66</td><td class="ok">4/4</td><td class="ok">14/14</td><td class="ok">5/5</td></tr>
      <tr><td>Source Serif 4</td><td class="ok">66/66</td><td class="ok">4/4</td><td class="ok">14/14</td><td class="ok">5/5</td></tr>
      <tr><td>Bitter</td><td class="ok">66/66</td><td class="ok">4/4</td><td class="ok">14/14</td><td class="ok">5/5</td></tr>
      <tr><td>Vollkorn</td><td class="ok">66/66</td><td class="ok">4/4</td><td class="ok">14/14</td><td class="ok">5/5</td></tr>
      <tr><td>Merriweather</td><td class="ok">66/66</td><td class="ok">4/4</td><td class="ok">14/14</td><td class="ok">5/5</td></tr>
      <tr><td>PT Serif</td><td class="ok">66/66</td><td class="ok">4/4</td><td class="ok">14/14</td><td class="ok">5/5</td></tr>
      <tr><td>Alegreya</td><td class="ok">66/66</td><td class="ok">4/4</td><td class="ok">14/14</td><td class="ok">5/5</td></tr>
      <tr><td>Lora</td><td class="ok">66/66</td><td class="ok">4/4</td><td class="ok">14/14</td><td class="ok">5/5</td></tr>
      <tr><td>Spectral</td><td class="ok">66/66</td><td class="ok">4/4</td><td class="ok">14/14</td><td class="ok">5/5</td></tr>
      <tr><td>Noto Serif</td><td class="ok">66/66</td><td class="ok">4/4</td><td class="ok">14/14</td><td class="ok">5/5</td></tr>
      <tr><td>PT Sans / Noto Sans / Fira Sans</td><td class="ok">66/66</td><td class="ok">4/4</td><td class="ok">14/14</td><td class="ok">5/5</td></tr>
      <tr><td>Yeseva One / Russo One</td><td class="ok">66/66</td><td class="ok">4/4</td><td class="ok">14/14</td><td class="ok">5/5</td></tr>
      <tr><td>Philosopher</td><td class="ok">66/66</td><td class="ok">4/4</td><td class="no">4/14</td><td class="ok">5/5</td></tr>
      <tr><td>Prata</td><td class="ok">66/66</td><td class="ok">4/4</td><td class="no">0/14</td><td class="no">3/5</td></tr>
    </tbody>
  </table>
</section>

<section class="slide">
  <h2>Текст карты — русский</h2>
  <div class="cards">{cards_ru}</div>
</section>

<section class="slide">
  <h2>Текст карты — русский (продолжение)</h2>
  <div class="cards">{cards_ru_b}</div>
</section>

<section class="slide">
  <h2>Текст карты — белорусский</h2>
  <p class="lead">Здесь важны <b>і</b> и <b>ў</b>: если шрифт их не содержит, в игре будет «тофу». Все четыре варианта ниже их покрывают.</p>
  <div class="cards">{cards_be}</div>
</section>

<section class="slide">
  <h2>Заголовки и меню</h2>
  <div class="menus">{titles}</div>
</section>

<section class="slide">
  <h2>Мелкий UI (16 px)</h2>
  <div class="menus">{ui}</div>
</section>

<section class="slide">
  <h2>Как это выглядит в игре</h2>
  <div class="shots">
    <figure><img src="{ru_menu}" alt="Русское меню в игре" />
      <figcaption>RU: цепочка игры полностью покрывает кириллицу</figcaption></figure>
    <figure><img src="{be_menu}" alt="Белорусское меню с тофу" />
      <figcaption>BE: «Выйсц<span class="bad">□</span>» и «Увайшл<span class="bad">□</span> як» — не хватает і/ў</figcaption></figure>
  </div>
</section>

<section class="slide">
  <h2>Рекомендация</h2>
  <div class="picks">
    <div class="pick"><div class="role">Заголовки</div>
      <div class="choice">Yeseva One</div>
      <p>Тяжёлая книжная антиква, ближе всего к рисованному стилю игры.</p></div>
    <div class="pick"><div class="role">Текст карт</div>
      <div class="choice">Literata</div>
      <p>Крупный x-height, читается в 14–16 px, полный ru/be/pl/cs.</p></div>
    <div class="pick"><div class="role">Мелкий UI</div>
      <div class="choice">PT Sans</div>
      <p>Компактный и разборчивый в кнопках, списках и подписях.</p></div>
  </div>
  <p class="note">Дальше: подтвердить пару — и подключить шрифтовой слой. Два пути:
  загрузить игровой Liberation через Addressables (ключ в каталоге есть) или
  собрать TMP-ассет из Literata офлайн и возить с модом (OFL).</p>
</section>

<section class="slide center">
  <h1>Решение за тобой</h1>
  <p class="lead">Скажи, какой вариант текста нравится (Literata / PT Serif / Source Serif 4 /
  Alegreya) и что ставим в заголовки. Если хочешь — сделаю такие же макеты
  с другим разрешением или на реальных длинных описаниях монстров.</p>
  <p class="small">Все шрифты — SIL Open Font License 1.1 (Google Fonts).
  В релиз едут только выбранные TTF + текст лицензии.</p>
</section>

</div>

<button class="nav prev" id="prev" aria-label="Назад">‹</button>
<button class="nav next" id="next" aria-label="Вперёд">›</button>
<div class="dots" id="dots"></div>
<div class="kbd">← → · F — во весь экран</div>

<script>
const deck = document.getElementById('deck');
const slides = [...deck.children];
const dots = document.getElementById('dots');
let index = 0;
slides.forEach((_, i) => {{
  const b = document.createElement('button');
  b.addEventListener('click', () => go(i));
  dots.appendChild(b);
}});
function go(next) {{
  index = Math.max(0, Math.min(slides.length - 1, next));
  deck.style.transform = `translateX(${{-index * 100}}vw)`;
  [...dots.children].forEach((dot, i) => dot.classList.toggle('active', i === index));
  location.hash = String(index + 1);
}}
document.getElementById('prev').addEventListener('click', () => go(index - 1));
document.getElementById('next').addEventListener('click', () => go(index + 1));
addEventListener('keydown', (event) => {{
  if (event.key === 'ArrowRight' || event.key === 'PageDown' || event.key === ' ') {{ event.preventDefault(); go(index + 1); }}
  if (event.key === 'ArrowLeft' || event.key === 'PageUp') {{ event.preventDefault(); go(index - 1); }}
  if (event.key === 'Home') go(0);
  if (event.key === 'End') go(slides.length - 1);
  if (event.key.toLowerCase() === 'f') {{
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.();
  }}
}});
const fromHash = Number(location.hash.replace('#', ''));
go(Number.isFinite(fromHash) && fromHash > 0 ? fromHash - 1 : 0);
</script>
</body>
</html>
"""


if __name__ == "__main__":
    html = build()
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8", newline="\n") as handle:
        handle.write(html)
    print(f"wrote {OUT} ({os.path.getsize(OUT) / 1024 / 1024:.2f} MB)")
