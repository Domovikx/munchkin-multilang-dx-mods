# STATIC_AUDIT — статический аудит переводов целевых языков

- **Дата:** 2026-12-14
- **Область:** 11 целевых языков: `ru, be, pl, it, cs, ja, zh-CN, uk, ko, pt, zh-TW` (из `packages/core/src/languages.mts`).
- **Источники:** `po/template.pot` (3069 записей, из них 4 `eula.*`), `po/<lang>.po`, `tests/fixtures/qa-allowlist.txt`, сверено с `dist/languages/<lang>.txt` (на момент прогона таблицы собраны и соответствуют PO; `be` — overlay на `ru`).
- **Метод:** только чтение и статические скрипты в `tmp/` (без запуска игры, без правок переводов). Для `be` счёт пустых ведётся по `po/be.po`: в `dist/languages/be.txt` пустые строки замаскированы русским fallback.
- **Примечания к определениям:**
  - «Пустых» — всего / без `eula.*` (4 строки EULA по тест-плану освобождены; в `dist` они отсутствуют).
  - «Англ. остатки» — `msgstr == msgid` вне allowlist, **без** 55 имён `ai.avatar.*` и чисто символьных значений (`1x`, `({0})`); в скобках указано число совпавших имён AI-аватаров. У `it/pt/ko` часть совпадений — естественные для языка слова/аббревиатуры (`Menu`, `Audio`, `EULA`, `VSync`).
  - «Плейсхолдеры/теги» — число записей, где мультимножество токенов `{...}`, `[...]`, `<...>` (с нормализацией регистра `<br>`/`<BR>`) не совпало с `msgid`.
  - «Инородные символы» — записи с чужим письмом/буквами (для `be` отдельно: 14 греческих гомоглифов и 26 записей с русскими буквами `и/щ/ъ`, 38 уникальных; для `zh-*` отдельно: неверный вариант иероглифов).
  - «Артефакты» — двойное экранирование `\n` (`\\n` вместо `\n`), склейка нумерованных списков карт в одно значение, огромные повторы символов, одинаковые `normal`/`heroic` описания.

## Сводная таблица

| Язык  | Всего | Пустых (без eula) |  Англ. остатки | Плейсхолдеры/теги | Инородные символы                                          | Артефакты                                                       |
| ----- | ----: | ----------------: | -------------: | ----------------: | ---------------------------------------------------------- | --------------------------------------------------------------- |
| ru    |  3069 |             4 (0) |              0 |                 0 | 0                                                          | 0 (2 мелких `\t`)                                               |
| be    |  3069 |           44 (40) | 0 (+1 `({0})`) |                 3 | 14 греч. + 26 рус. букв (38 записей)                       | 63 `\\n`; 7 склеек списков; 4 огромных повтора                  |
| pl    |  3069 |         311 (311) |  12 (+55 имён) |                 4 | 0                                                          | 43 `\\n`; 3 склейки списков; 1 normal=heroic                    |
| it    |  3069 |         584 (584) |  15 (+55 имён) |                 8 | 0 (+1 немецкая строка)                                     | 34 `\\n`; 11 склеек списков; 1 normal=heroic                    |
| cs    |  3069 |         374 (374) |  12 (+55 имён) |                13 | 6 (кириллица в словах)                                     | 51 `\\n`; 1 normal=heroic                                       |
| ja    |  3069 |         319 (319) |  10 (+55 имён) |                13 | 0                                                          | 17 `\\n`; 9 склеек списков; 1 огромный повтор; 3 normal=heroic  |
| zh-CN |  3069 |         199 (199) |   7 (+55 имён) |                 7 | 46 записей с традиционными иероглифами                     | 11 `\\n`; 1 склейка списка; 2 normal=heroic                     |
| uk    |  3069 |         194 (194) |    1 (+0 имён) |                 5 | 0                                                          | 49 `\\n`; 4 склейки списков; 1 огромный повтор; 3 normal=heroic |
| ko    |  3069 |         177 (177) |    4 (+0 имён) |                 8 | 13 (катакана/кириллица/кит. вставки)                       | 50 `\\n`; 1 склейка списка; 1 огромный повтор; 1 normal=heroic  |
| pt    |  3069 |         430 (430) |    4 (+0 имён) |                 8 | 1 (кириллица)                                              | 50 `\\n`; 1 normal=heroic                                       |
| zh-TW |  3069 |         223 (223) |    5 (+0 имён) |                 7 | 18 упрощённых + 4 катаканы + польская/португальская строки | 30 `\\n`; 7 склеек списков; 4 normal=heroic                     |

## Пустые строки по группам ключей (пустых / всего)

| Язык  | settings | button | prompt | kin     | log    | base.door | base.treasure | rules | DLC cards | tutorial |
| ----- | -------- | ------ | ------ | ------- | ------ | --------- | ------------- | ----- | --------- | -------- |
| ru    | 0/48     | 0/61   | 0/161  | 0/739   | 0/323  | 0/211     | 0/112         | 0/55  | 0/776     | 0/100    |
| be    | 6/48     | 0/61   | 0/161  | 6/739   | 0/323  | 0/211     | 0/112         | 1/55  | 21/776    | 0/100    |
| pl    | 0/48     | 2/61   | 6/161  | 45/739  | 31/323 | 49/211    | 12/112        | 3/55  | 135/776   | 21/100   |
| it    | 0/48     | 7/61   | 7/161  | 154/739 | 71/323 | 63/211    | 14/112        | 17/55 | 235/776   | 7/100    |
| cs    | 0/48     | 4/61   | 4/161  | 62/739  | 16/323 | 36/211    | 16/112        | 20/55 | 171/776   | 20/100   |
| ja    | 0/48     | 1/61   | 2/161  | 39/739  | 47/323 | 50/211    | 2/112         | 24/55 | 152/776   | 0/100    |
| zh-CN | 0/48     | 0/61   | 0/161  | 29/739  | 8/323  | 19/211    | 24/112        | 16/55 | 100/776   | 0/100    |
| uk    | 5/48     | 0/61   | 2/161  | 53/739  | 10/323 | 33/211    | 0/112         | 19/55 | 67/776    | 0/100    |
| ko    | 0/48     | 1/61   | 0/161  | 42/739  | 17/323 | 9/211     | 20/112        | 23/55 | 60/776    | 0/100    |
| pt    | 6/48     | 3/61   | 5/161  | 100/739 | 6/323  | 20/211    | 9/112         | 39/55 | 164/776   | 14/100   |
| zh-TW | 0/48     | 0/61   | 0/161  | 63/739  | 10/323 | 21/211    | 0/112         | 9/55  | 100/776   | 4/100    |

Худшие группы по пустым: `pt` rules 71%, ai-аватары 49/55 (89%), `cs` marketing 19/41 (46%), `it` rules 31%, base.door 30%, `ja` / `ko` rules 44%/42%, `uk` rules 34.5%, `zh-CN` base.treasure 21%, `it` kin 21%, `pt` kin 13.5%.

---

## Находки (приоритет P0 → P1 → P2)

### P0

**F-01. [be] 40 пустых `msgstr` вне EULA превращаются в русский текст (overlay на `ru`).**
Это остаток BUG-0002. В `dist/languages/be.txt` 40 ключей совпадают с `ru`: настройки (`settings.pc.vsync` → «Вертикальная синхронизация»), игровые промпты (`kin.combat.rewards.draft.pick` → «Выбор [pick]: выбери карту»; `kin.prompts.activatecurseonplayer` → «Выбери игрока, на которого сыграешь [card].»; `kin.unnaturalaxe.treasure.siege.button.ride.description` → «-1 к смывке»), 21 название карт DLC (напр. `unnaturalaxe.treasure.7935b590…name` → «ТРОЯНСКИЙ КОНЬ», `pathfinder.door.0e92cebd…name` → «ОТРОДЬЕ ГРЕХА»), 6 строк marketing/store (`marketing.pixelspaper.6` и др.), `rules.characterstats.3` → «Суперманчкин и Полукровка», `kin.tooltip.1` → «Подсказка». Полный перечень и видимость — в разделе «be» ниже.

**F-02. [be] Греческие гомоглифы и русские буквы в названиях/текстах (38 записей).**
14 записей содержат греческие буквы вместо кириллицы: `base.treasure.b493204a…name` = «ЭЛЕКТРЫЧНЫ РАДЫЯКTYВНЫ КИСЛАТЫ НАПΟЙ» (греч. `Ο`), `base.treasure.0c2c5abd…name` = «НАПΟЙ ПΑΛΛΥΜΟΡΦІЇ», `base.door.aa5584c1…name` = «НЕПАРАЗУМЕЛЬНА УЖАСНЫ НЕΑΠΑПІСАЛЬНЫ ЖАХ», `base.treasure.9b45cc0d…name` = «НАПΟЙ ЗБЛУДЗЕННЯ», `base.treasure.a685c4ed…name` = «СΚΟΡΠΑ!» и др. Ещё 26 записей содержат русские буквы `и/щ/ъ`: `clericalerrors.door.91082689…name` = «КЛЕРЫКАЛЬНАЯ ХИБА», `pathfinder.treasure.18c3e638…name` = «ЩИТ АРОДЕНА», `base.treasure.53998110…name` = «ПРИЗВАЦЬ НЕЯСКРАВЫЕ ПРАВИЛА», `pathfinder.door.d9de2263…name` = «ПРИЗЫВАЛЬЦЬ», `settings.feedback.sendscreenshot` = «Адправіць скриншот акна гульні», `tutorial:t1.play.items2` = «…Щыт Свістуна…». Риск: часть букв отсутствует в шрифтовом покрытии (тофу) либо даёт неверную орфографию.

**F-03. [be, ja, uk, ko] Аномальные повторы символов (4+1+1+1 записей, тысячи знаков).**

- `be` `kin.set2.challenge.graveyardshift.normal.description` — 3036 `Э` подряд (длина 3190); `…heroic.description` — 3038 `Э` (3192).
- `be` `unnaturalaxe.treasure.8c1c4136…name` — 1527 `Е` (1632); `unnaturalaxe.treasure.5ec9fc79…name` — 1328 `Э` (1354).
- `ja` `unnaturalaxe.treasure.5ec9fc79…name` — 1481 `ェ` (1483): «聖エェェェ…».
- `uk` `unnaturalaxe.treasure.5ec9fc79…name` — 1538 `Е` (1567): «БЛАГОСЛОВЕННА КУЙОДА СВЯТОГО ЕЕЕ…».
- `ko` `kin.set2.challenge.graveyardshift.normal.description` — 1489 `에` (1524): «성 에에에…».
  Такие значения ломают вёрстку карты/описания и выглядят как мусор.

**F-04. [be] Склейка нумерованных списков карт в `msgstr` (7 записей).**
`unnaturalaxe.treasure.3951992d…name` (EN «SPIKED CODPIECE») = «ШПІКАВАНЫ КОДПІСЬЦЕ\t2\tЗМЕНІ ЛІСТЫ ПЕРСАНАЖАЎ\t3\tМЯЧОК…\t…\t10\tМАЙ ЦЕ АВТАМАБІЛ ГМ-у»; также `0e8d25eb…name` («SWITCH CHARACTER SHEETS» + список 2–10), `f622019e…name` («SWORD OF SLAYING…» → «МЯЧОК…»), `8c1c4136…name`, `7581863c…name`, `2b023d6d…name`, `79f77e6c…name`. Вместо названия карты игрок увидит длинную простыню из чужих карт.

**F-05. [it] Склейка нумерованных списков (11 записей).**
`unnaturalaxe.treasure.7866f934…name` (EN «VERY HOLY BOOK») = «LIBRO SANTISSIMO\t2\tLAVA LA MACCHINA DEL GM\t3\tLE TUE SCARPE…\t4\t…» (1478 знаков); `unnaturalaxe.treasure.94c608b5…name`, `e5e5f07f…name`, `436786b2…name`; `unnaturalaxe.door.dbe53898…badstuff` (1335 знаков); `unnaturalaxe.treasure.d08bc004…text`; `kin.set2.door.catgirl.roll` = «Rollassimo Cose Cattive\t2\t…»; `kin.set2.door.jabberwock.button.loseallitems`; `kin.unnaturalaxe.treasure.garagesale.sellselect`; `kin.set2.challenge.orcsiege.heroic.description`; `clericalerrors.door.1609c53b…badstuff`.

**F-06. [ja] Склейка нумерованных списков (9 записей).**
`clericalerrors.door.2f7d1ee9…text` = описание + «\n2\t不正行為！\n3\t手持ちのアイテムカードと一緒に…»; `clericalerrors.door.5c8eb0b3…text` (531 знак), `clericalerrors.treasure.895b97a6…text`, `kin.tooltip.ability.Charm`, `unnaturalaxe.treasure.d2b67ef9…name` (328 знаков), а также `clericalerrors.door.4b9581ad…text`, `27463d1c…text`, `d75aebc2…text`, `5542a775…text` с обрывками «3\t観光客の罠», «5\tテキーラ・モッキングバード», «8\t棒人間» и т.п.

**F-07. [zh-TW] Склейка нумерованных списков (7 записей).**
`kin.tooltip.ability.Turning` = «…+3 的加成。<br>2\t<b>背刺：</b>…<br>3\t<b>偷竊：</b>…<br>7\t手牌<br>8\t行動記錄…» (509 знаков вместо 125); `clericalerrors.door.50897944…text` (524); `store.product.unnaturalaxe.description` (456, + список «2\t第二套組…10»); `unnaturalaxe.treasure.e1ce1e65…name` — список английских карт «BABY OIL\t2\tBAG OF CALTROPS\t3_BARBECUE FORK…»; `unnaturalaxe.treasure.702e5651…name`, `e5d804cc…name`, `0e8d25eb…name`.

**F-08. [zh-CN, uk, pl, ko] Склейка нумерованных списков (1+4+3+1 записей).**

- `zh-CN` `base.treasure.4e5de80a…name` (EN «LIMBURGER AND<BR>ANCHOVY SANDWICH») = «林伯根和凤尾鱼三明治<BR>2\t加满的骰子<BR>3\t锋利战锤…» (список до 10).
- `uk` `clericalerrors.door.e242555c…text`, `50f6a9d4…text`, `5c8eb0b3…text`, `4e29b2ee…text` — в конец дописаны фрагменты «3\tДУЖЕ ПРИТІШЕНИЙ» и др.
- `pl` `clericalerrors.door.4b9581ad…text`, `1609c53b…text`, `pathfinder.door.edf234ec…text` — списки «2\tPUŁAPKA DLA TURYSTÓW», «3\t…».
- `ko` `rules.combatoverview.4` — в конец правил дописаны UI-строки «6\t초기 종족 및/или 클래스…<br><br>7\t상대 플레이어들이 캐릭터를 만들고 있습니다…» (1229 знаков вместо 663).

**F-09. [it, zh-TW, pt] Строки целиком на другом языке в UI.**

- `it` `playonline.waitingplayer.label` = «\<color=#858585\>Warten auf Spieler\</color\>» — **немецкий** вместо итальянского.
- `zh-TW` `shop.error` = «Nie można wczytać sklepu. Sprawdź połączenie i spróbuj ponownie później.» — **польский** в ошибке магазина.
- `zh-TW` `prompt.controllersupport.enable` = «Ativar compatibilidade com controle?» — **португальский**.
- `pt` `button.purchase` = «Придбати» — **украинский** на кнопке покупки.

**F-10. [cs, ko, zh-TW] Смешение письменностей внутри слова/фразы.**

- `cs` (6): `base.door.25b06508…text` «Odhodьте svou kartu Třídy…», `base.door.d5183d93…text` «Odhodьте všechny Rasy…», `log.sword.no.squid.flee` «Mечо [name]…», `clericalerrors.treasure.b4e2b48e…text` «…v rukou gнома…», `clericalerrors.treasure.6d73464f…text` (кириллические «е», «ш»), `terms:tooltip.challengeinfo` «Pравила výzev».
- `ko` (13): `base.door.cd3f3f05…name` «ワイト 형제들» (катакана), `log.summoner.eidolon.monster.playerside` «…эйдolon으로…» (кириллица+латиница), `pathfinder.door.16c44dcc…name` «ГЕБ», `pathfinder.door.c2428384…name` «퍼그와мп이», `prompt.replacefaction.header` «파クション을 교체하세요.», `kin.challenge.superduper.normal.description` «…하프브リード…», `ai.avatar.earlyuppiedink` «얼 유피디нк» и др.
- `zh-TW` (4): `unnaturalaxe.door.d6a72a05…text` и `clericalerrors.door.63942123…text` — японское «代わりに» («…代わりに失去一級…»), `clericalerrors.door.5eb82b5b…name` = «軟糖ゴーレム», `rules.overview.9` — в середине японское «プレイヤー» («…給等級最低的プレイヤー（們）…»).

### P1

**F-11. [zh-CN / zh-TW] Неверный вариант иероглифов.**

- `zh-CN` — **46 записей с традиционными иероглифами**: кнопки `button.block` «封鎖», `button.expand` «展開», `button.hold` «長按», `button.invitefriend` «邀請好友», `button.resume` «繼續», `mainmenu.friendgame` «好友遊戲», `settings.controllermap` «控制器對應», `multiplayer.gameCompleted.*` «…遊戲已完成。要檢視結果嗎？», `prompt.chooseplayer.header` «選擇玩家», `terms:name.ai.easy` «AI（簡單）» и др.
- `zh-TW` — **18 записей с упрощёнными иероглифами**: `multiplayer.matchCreated.2..4` «您与 {0} 的比賽…去参加…», `multiplayer.reconnect.2..4` «…連接到服务器…繼續与…», `multiplayer.yourTurn.1..4` «已经轮到了你的回合…», `base.door.db29801c…text` «它就会讓你離開», `base.door.b9d66767…badstuff` «他們会咬人», `base.door.25586aec…badstuff` «丢棄护甲», `kin.set3.duck.draw.opponent` «要从哪個…», `kin.tooltip.FastPlay` «他們会從…», `tutorial:t2.turn1.enemy.7` «…已经…已经是…».

**F-12. [it] Потерян плейсхолдер `{1}` в `multiplayer.gameCompleted.5`.**
EN: «…with {0}, {1}, {2}, {3} and {4}…» → IT: «La vostra partita con {0}, {2}, {3} e {4} è terminata…» — пропадает имя одного из игроков.

**F-13. [it] Потерян плейсхолдер `{1}` в `prompt.observers.opponent`.**
EN: «({0}) Players Observing {1}» → IT: «({0}) Spettatori che stanno osservando» — не подставляется, за кем наблюдают.

**F-14. [pt] Сломанные плейсхолдеры таймера ежедневного челленджа.**
`prompt.dailychallenge.timeremaining.long`: EN «Time Remaining: {0:%d}d, {0:%h}h, {0:%m}m» → PT «Tempo restante: {0} d, {1} h e {2} min»; `.short`: EN «{0:%s}s» → «{0} s». Ожидаемые `{0:%d}`, `{0:%h}`, `{0:%m}`, `{0:%s}` потеряны — форматирование времени не сработает.

**F-15. [uk, ko, pt, zh-TW] `multiplayer.yourTurn.2` переведён не той строкой и содержит лишний `{0}`.**
EN: «It's your turn to play!» (без аргументов). Переводы: `uk` «Схоже, тепер ваш хід у грі з: {0}. Вступити в гру зараз?», `ko` «{0} 님과의 매치에서 내 턴이 되었습니다. 해당 매치로 이동할까요?», `pt` «É a sua vez numa partida com {0}. Abrir agora?», `zh-TW` «在与{0}的游戲中已经轮到了你的回合…». В UI уведомления `{0}` останется буквально (или подставится чужое значение).

**F-16. [pt] Битые теги `[b>` в `marketing.clericalerrors.2`.**
EN: «…[b]Chainmail Bikini[/b]…[b]Tequila Mockingbird[/b]…» → PT: «…Vista o seu [b>Biquíni de Cota de Malha[/b> e lute contra a terrível [b>Pássaro Zombeteiro da Tequila[/b>!…» — теги не парсятся, в описании будут видны символы разметки.

**F-17. [ja, ko] Дублирование плейсхолдера `[name]` / потеря тега.**
`ja` `log.crawlinghand.gift`: EN «[name] gives their Wishing Ring…» → «[name]は…それが[name]の小さな友達になります。» (лишний `[name]`); `ko` `pathfinder.door.75c8226c…badstuff`: «…[name]은 당신에게서 …» при одном `[name]` в EN; `ko` `log.badstuff.lamashtu` — то же (два `[name]`).

**F-18. [ja] Потеря разметки в `playonline.async.description`.**
EN: «\<size=125%\>\<b\>Async\</b\>\</size\>\<br\>…» → JA: «非同期ゲームでは…» — целиком потеряны `<size=125%>`, `<b>…</b>`, `<br>`, и текст не соответствует EN (описание другое, про 1 день вместо 3 дней). Также потеряны `<i>…</i>` в `unnaturalaxe.door.d5f665d8…text` и ряде карт.

**F-19. [pl] Переведена не та строка / дубль.**

- `unnaturalaxe.door.ee09327a…text` (EN «+1 to Run Away.\nYou go up one level…») → PL «Tracisz trzy poziomy. Możesz odzyskać jeden poziom za każdą kartę Poku…» — это текст Bad Stuff другой карты.
- `rules.monsters.4` (EN «Certain cards, called monster enhancers…») → PL — копия перевода `rules.monsters.2` («Jeśli zostanie wylosowany odkryty, w fazie Otwarcia Drzwi potwór natychmiast atakuje…»).

**F-20. [pt] `waitingforplayers.aidifficulty.label` подписан как лимит времени.**
EN: «AI Difficulty: {0}» → PT: «Limite de tempo de turno: {0}» (это строка таймера хода, а не сложности ИИ). Плюс `waitingforplayers.timer.label` переводится так же — дубль в лобби.

**F-21. [cs, uk] Перепутаны ограничения предметов.**

- `cs` `kin.item.requirements.race.gnome`: EN «Usable by Gnome Only» → «Použitelné pouze trpaslíkem» (гном → дварф).
- `uk` `kin.item.requirements.class.bard`: EN «Usable by Bard Only» → «Не можна використати Барду» (противоположный смысл: «нельзя барду»).

**F-22. [be] Переведены не те строки (семантика).**

- `pathfinder.door.3eefae8a…text`: EN «+3 against Eagle Knights, but -4 against Alchemists (they have bee repellant).» → BE «Гэта каляўе вас. Вы мёртвыя.» (текст Bad Stuff).
- `t2.turn1.triggered.2`: EN «Hey, second isn't so bad…» → BE «Эй, трэцяе месца — …» (второе место переведено как третье).
- `kin.runaway.activateability.postroll`: EN «Activate any run away abilities?» → BE «Актываваць любыя здольнасці кубіка да кідка?» (способности кубика _до_ броска вместо способностей побега _после_).
- `kin.set2.challenge.graveyardshift.normal.description`: нормальный уровень (8-й ур., у всех молоток) переведён как heroic (10-й ур., ты Клерик).

**F-23. [it] Переведена не та строка в туториале и неверный уровень сложности.**

- `t1.end.char.creation` (EN «When you're done playing cards, click Continue…») → IT текст от `t1.turn1` («Siete voi i primi! All’inizio del vostro turno…»).
- `kin.set3.challenge.lootgoblin.normal.description` (EN 3,000 gold) → IT «…5.000 pezzi d'oro…» (текст heroic).
- `kin.tooltip.ability.Turning` → «Rotazione» вместо «Scacciare non morti» (не тот термин).

**F-24. [all, кроме ru/be] Одинаковые переводы normal/heroic описаний челленджей.**
Совпадают при разных EN: `pl` 1 (`kin.challenge.curses`), `it` 1 (`lootgoblin`), `cs` 1 (`lootgoblin`), `ja` 3 (`pantslessjuggler`, `illusionofchoice`, `Gobstoppable`), `zh-CN` 2 (`loner`, `pantslessjuggler`), `uk` 3 (`generalfriendliness`, `charactersheetconfusion`, `bardicinspiration`), `ko` 1 (`pinataparty`), `pt` 1 (`ChangingAllegiances`), `zh-TW` 4 (`charactersheetconfusion`, `pantslessjuggler`, `bardicinspiration`, `PotionMaster`). В результате один из режимов показывает неверные правила.

**F-25. [все, кроме ru] Двойное экранирование `\n`: в таблицу попадает `\\n` вместо `\n`.**
Число записей: `be` 63, `pl` 43, `it` 34, `cs` 51, `ja` 17, `zh-CN` 11, `uk` 49, `ko` 50, `pt` 50, `zh-TW` 30 (у `ru` 0). Примеры: `be` `prompt.observers.confirmkick` «Выдаліць усіх гульцоў…?\\n{0}»; `be` `unnaturalaxe.door.d5f665d8…text` «…<b>Дзіцем</b>.\\nЗ’явіцца…»; `uk` `clericalerrors.door.e242555c…text`; `ko`/`zh-TW` карты `unnaturalaxe.door.*`. С новыми строками в карточных текстах (64+ карт) ломаются переносы/появляется литеральное `\n`.

**F-26. [pl, it, cs, ja, zh-CN] Английские остатки в общих UI-ключах.**
В 5 языках одновременно не переведены: `challenges.startgame` «Start Game», `friends.cancelRequest` «Cancel», `friends.game.invite.accept` «Accept», `friends.game.invite.decline` «Decline», `header.campaign` «Campaign», `lobby.resign.confirmation` «Are you sure you want to resign from this match?», `player.localperson` «You». Дополнительно: `pl` `button.menu` «Menu», `button.restart` «Restart», `friends.category.offline/online`; `it` `login.password`, `settings.video.title`, `settings.audio.title` и др. (часть — естественные для итальянского слова, но длинная английская фраза `lobby.resign.confirmation` — точно баг); `it` `multiplayer.yourTurn.2` переведён, а `lobby.resign.confirmation` — нет.

**F-27. [it, pt, cs, ja, pl и др.] Большие дыры покрытия = English fallback в игре.**
Пустых: `it` 584, `pt` 430, `cs` 374, `ja` 319, `pl` 311, `zh-TW` 223, `zh-CN` 199, `uk` 194, `ko` 177. В AI-матче/лобби это видные группы: `pt` все 49/55 AI-имён аватаров и 39/55 правил; `it` 235/776 карт DLC, 154/739 kin, 71/323 log, 63/211 base.door; `cs` 171/776 DLC, 62/739 kin, 20/55 rules; `ja` 152/776 DLC, 50/211 base.door; `pl` 135/776 DLC, 49/211 base.door; `zh-CN` 100/776 DLC, 24/112 base.treasure; `ko` 23/55 rules, 20/112 base.treasure.

**F-28. [it, uk, cs, pt, zh-TW, ko, ja] Плейсхолдеры/цветовые теги в `playonline.waitingplayer.label`.**
EN: «\<color=#858585\>Waiting for player\</color\>»; в `uk`, `ko`, `pt`, `zh-TW` цветовой тег потерян («Очікуємо гравця», «플레이어를 기다리는 중», «Aguardando jogador», «等待玩家»), цвет серый не применится (косметика/стиль).

**F-29. [be, ja] Мусорные хвосты и лишние escape-последовательности.**
`ja` `unnaturalaxe.door.bff778f8…name` и `6a784535…name` = «鼻水エレメンタル\t t», «テディベア\t t» (странный `\t t` в названии); `ja` 10 `base.door.*` имён в формате `ENGLISH\t日本語` (напр. `base.door.4e25e9b2…name` = «HALF-BREED\tハーフブリード»). У `be`/др. многочисленные trailing-tab заменены литеральным `\t` (напр. `be` `unnaturalaxe.door.6556649d…name` = «МАРАЗНЫ ГІГАНТ\t», `pl`, `it`, `cs`, `ja`, `zh-CN`, `uk`, `ko`, `pt`, `zh-TW`: от 10 до 58 записей).

### P2

**F-30. [pl/it/cs/ja/zh-CN] «Естественные» совпадения с английским считать отдельно.**
В `it` `button.menu`/`button.no`/`button.ok`/`settings.audio.title`/`settings.video.title`/`login.email`/`login.password` — это валидные итальянские слова, а не пропуски; в `pt` `button.tutorial`, `singleplayer.difficulty.easy` «Normal», `direbytes.link`, `settings.eula` — тоже. В `ko` `playonline.cpuplayer.label` «AI», `EULA`, `FAQ`, `VSync` — аббревиатуры. Рекомендую не засчитывать как баг без ручной проверки.

**F-31. [cs] Лишние закрывающие `</b>` в тултипах способностей.**
`kin.tooltip.ability.Halfling`, `Resurrection`, `Turning`, `Backstabbing`, `Theft`, `Berserking`, `Flight`, `Charm` и др. (13 token-mismatch): в конце стоит `</b>` без открывающего тега; заодно `Halfling` переведён как «Trpaslík» (дварф) вместо полурослика. У `be` `base.door.3427143b…text` наоборот не хватает `</b>`.

**F-32. [be] `eula.*` (4 строки) пустые, но освобождены и в `dist` вообще отсутствуют.**
`eula.title`, `eula.body`, `eula.acceptTerms`, `eula.requestUpdates` — пустые в `po/be.po`, но в `dist/languages/be.txt` их нет (как и в `ru`), поэтому русский fallback для EULA игроку не показывается. Формально в «40 fallback» они не входят.

**F-33. [be] Опечатки/русизмы и латиница в переводе.**
`unnaturalaxe.door.4a563b3d…name` = «Страшныя klauny» (латиница/польское слово), `settings.audio.mute` = «Выключыць звук» (русизм «звук» вместо «гук»), `settings.pc.confirmation.body` = «Возвядзенне да папярэдніх налад…» (неестественная калька), `settings.feedback.sendscreenshot` «скриншот». Встречаются русские окончания в белорусских словах.

**F-34. [ja] Английские названия карт в логах.**
`log.amulet.lost`/`deflect`/`level` оставляют «Occasionally Reliable Amulet» в английском внутри японской строки лога — игрок увидит английское название.

**F-35. [ja, cs, pl, zh-CN, zh-TW, uk, ko, pt] Расхождения `<br>`/`<i>`/`<b>` в карточных текстах.**
Помимо F-15..F-18: `ja` `rules.monsters.2` (лишние ~28 `<br>`), `rules.askingforhelp.2` (30 `<br>`), `cs` `rules.monsters.2` (не хватает 3 `<br>`), `pl` `rules.monsters.2` (не хватает 3 `<br>`), `zh-CN` `rules.treasures.8`/`combatoverview.4` (лишние `<br>`), `zh-TW` `rules.overview.9` (лишние ~44 `<br>` и дописанный текст), `pt` `rules.monsters.4`/`overview.7`, `uk` `rules.overview.9` (лишние ~44 `<br>`), `ko` `rules.combatoverview.4` (дописанный список UI-строк). Это верстка/дубли текста, не потеря смысла в исходной части.

**F-36. [be] `kin.tooltip.1` — дефект шаблона, не только перевода.**
В `po/template.pot` `msgid` = `"kin.tooltip.1"` (сам ключ вместо английского текста). `ru` переводит как «Подсказка», `pt` — «Tooltip do kin: 1» (мусор), остальные языки пустые; у `be` в fallback «Подсказка». Нужно чинить источник/ключ, а не только `be`.

**F-37. [zh-TW] Английский `eula.body` и лишнее слово `kini`.**
`eula.body` в `zh-TW` совпадает с английским (EULA освобождён тест-планом, но в отличие от других языков не переведён); `marketing.2` содержит вставку «kini» («…Munchkin》 kini 將它的血腥惡作劇…»).

**F-38. [it, pt, ko] Пограничные `msgstr == msgid` в UI.**
`it` `login.email`/`password` и `settings.audio.title`/`video.title` — слова совпадают с EN, но итальянские; `ko` `settings.faq`/`eula`/`pc.vsync` — аббревиатуры; `pt` `settings.eula` — аббревиатура. Не считать P1 автоматически, но в ручной вычитке проверить, что это осознанно.

**F-39. [be] 6 пустых `settings/*` включают 5 числовых `animationspeed.*`.**
`settings.gameplay.animationspeed.0..4` пустые, в `ru` подставляются «0,75×», «1×», «2×», «3×», «4×» — не русский текст, но меняется десятичный разделитель (`,` вместо `.`), что для `be` может быть приемлемо; реально заметная русская строка одна — `settings.pc.vsync`.

**F-40. [cs/uk/it/be] Ложные повторы в исходнике vs артефакты.**
`unnaturalaxe.treasure.5ec9fc79…name` в источнике намеренно содержит «ST. EEEEEEUUUUUUUUW»; умеренные повторы в `pl`/`it`/`cs`/`ru` («EEE…»/«Rrrrrr…») — не артефакт, в отличие от многотысячных повторов из F-03 и склеек F-04..F-08.

---

## Отдельно: белорусский (`be`)

### Сводка по пустым `msgstr` в `po/be.po` (44 всего; 40 без EULA)

| Категория  | Всего пустых | В т.ч. EULA | Видно игроку                                                                                                                                                                                                                                                 |
| ---------- | -----------: | ----------: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `eula`     |            4 |           4 | Нет: в `dist/be.txt` отсутствуют, русский fallback не подставляется (EULA освобождён)                                                                                                                                                                        |
| `ui`       |           12 |           0 | Да: `settings.pc.vsync` (рус. «Вертикальная синхронизация» в настройках видео), 6 marketing-строк в магазине/описаниях DLC (входят в эти 12); 5 `animationspeed.*` — числовые («0,75×»…), не русский текст                                                   |
| `messages` |            6 |           0 | Да: `kin.combat.rewards.draft.pick`, `kin.prompts.activatecurseonplayer`, `kin.unnaturalaxe…ride.description`, `kin.tooltip.1` (рус.); `kin.pathfinder.header` = «Pathfinder <sprite…>» (совпадает с EN), `kin.path.challenge.PVP.name` = «PvP» (нейтрально) |
| `cards`    |           21 |           0 | Да, при игре/DLC-колоде/просмотре карт: 6 treasure Unnatural Axe, 10 door Pathfinder, 3 treasure Pathfinder, 2 Pixels & Paper Promos                                                                                                                         |
| `rules`    |            1 |           0 | Да в разделе правил: `rules.characterstats.3` («Суперманчкин и Полукровка»)                                                                                                                                                                                  |
| **Итого**  |       **44** |       **4** | **40 не-EULA fallback в `dist/be.txt`**                                                                                                                                                                                                                      |

### Полный список не-EULA пустых (40 ключей) и что увидит игрок

- **settings (6):**
  - `settings.pc.vsync` (EN «VSync») → RU «Вертикальная синхронизация» — **видно в настройках видео**, P0.
  - `settings.gameplay.animationspeed.0..4` (EN `0.75x`, `1x`..`4x`) → RU `0,75×`, `1×`..`4×` — видно в настройках, но это числа/символы (не русский текст), P2.
- **messages (6):**
  - `kin.combat.rewards.draft.pick`: EN «Pick [pick]: Select a Card» → RU «Выбор [pick]: выбери карту» — **промпт выбора карты в бою**, P0.
  - `kin.prompts.activatecurseonplayer`: EN «Choose a player to curse with [card].» → RU «Выбери игрока, на которого сыграешь [card].» — **промпт в игре**, P0.
  - `kin.unnaturalaxe.treasure.siege.button.ride.description`: EN «(+4 <sprite name="Strength">, -1 to Run Away)» → RU «…-1 к смывке» — **описание кнопки/карты**, P1.
  - `kin.tooltip.1`: EN «kin.tooltip.1» (дефект шаблона) → RU «Подсказка» — тултип, P2.
  - `kin.pathfinder.header`: EN «Pathfinder <sprite name="Pathfinder">» → RU то же самое — нейтрально.
  - `kin.path.challenge.PVP.name`: EN «PVP» → RU «PvP» — нейтрально.
- **rules (1):**
  - `rules.characterstats.3`: EN «Super Munchkin and Half-Breed» → RU «Суперманчкин и Полукровка» — **раздел правил**, P1.
- **cards (21, все имена карт; видны в руке/на столе/в коллекции):**
  - Unnatural Axe (6): `unnaturalaxe.treasure.9cf473f7…name` «TINFOIL HAT» → «ШАПОЧКА ИЗ ФОЛЬГИ»; `7935b590…name` «TROJAN HORSE» → «ТРОЯНСКИЙ КОНЬ»; `c4653037…name` «TWEEZERS OF TERROR» → «ПИНЦЕТ УЖАСА»; `632750c1…name` «UNNECESSARY ROUGHNESS» → «НЕОПРАВДАННАЯ ГРУБОСТЬ»; `7866f934…name` «VERY HOLY BOOK» → «ОЧЕНЬ СВЯТАЯ КНИГА»; `38d9780d…name` «WASH THE GM’S CAR» → «ПОМОЙ МАШИНУ ВЕДУЩЕГО».
  - Pathfinder door (10): `pathfinder.door.0e92cebd…name` «SINSPAWN» → «ОТРОДЬЕ ГРЕХА»; `10f180f5…name` «TENGU» → «ТЭНГУ»; `12c4d3ad…name` «GOBLIN SNAKE» → «ГОБЛИНСКАЯ ЗМЕЯ»; `257e4e22…name` «LINNORM» → «ЛИННОРМ»; `35502536…name` «MOBOGO» → «МОБОГО»; `36c205a5…name` «SLOB GOBLIN» → «НЕРЯШЛИВЫЙ ГОБЛИН»; `370a6c0e…name` «GHOUL FRIDAY» → «ВУРДАЛАК НА ВСЕ РУКИ»; `38042c80…name` «NORNS» → «НОРНЫ»; `60a600db…name` «HEMOGOBLIN» → «ГЕМОГОБЛИН»; `6593073c…name` «LAMASHTU» → «ЛАМАШТУ».
  - Pathfinder treasure (3): `pathfinder.treasure.0883a660…name` «FIDDLEBACK VENOM» → «ЯД ПАУКА-СКРИПАЧА»; `da9e8953…name` «SCEPTER OF AGES» → «СКИПЕТР ВЕКОВ»; `dcef6912…name` «SHREDSKIN» → «ШКУРОДЁР».
  - Pixels & Paper Promos (2): `pixelsandpaperpromos.treasure.f81e0f54…name` «REDI-FLOW» → «РЕДИ-ФЛОУ»; `6506cd56…name` «STEAM CODE» → «КОД STEAM».
- **ui / marketing (6):**
  - `marketing.clericalerrors.2`, `marketing.pixelspaper.1`, `.6`, `.7`, `.8`, `marketing.pathfinder.1` — **видны в магазине/страницах DLC**, русский текст (пример: `marketing.pixelspaper.6` → «Эксклюзив: останется только один. (Мама всегда говорила, что ты особенный!)»).

Итого реально русский текст в матче/меню/настройках/картах: **`settings.pc.vsync` (1) + messages 4 + rules 1 + cards 21 + marketing 6 = 33 записи**, плюс 5 числовых `animationspeed.*` (нейтральные значения) и 2 нейтральных (`pathfinder.header`, `PVP`), плюс 4 пустых EULA (вне `dist`).

### Прочие проблемы `be` (кроме пустых)

- **38 записей** с инородными буквами (14 греческих гомоглифов + 26 с русскими `и/щ/ъ`, пересечение — 2 записи): см. F-02.
- **4 огромных повтора** в картах/челленджах: см. F-03.
- **7 склеек списков карт** в `unnaturalaxe.treasure.*.name`: см. F-04.
- **63 записи с двойным `\n`** (`\\n`): см. F-25.
- **3 несовпадения тегов/токенов:** `base.door.3427143b…text` (нет `</b>`), `rules.characterstats.2` (лишние `<br>` ×12), `rules.treasures.4` (не хватает `<br>` ×8).
- **Не та строка:** `pathfinder.door.3eefae8a…text`, `t2.turn1.triggered.2`, `kin.runaway.activateability.postroll`, `kin.set2.challenge.graveyardshift.normal.description` (см. F-22).
- **Нормализация/опечатки:** «Страшныя klauny» (латиница), «Выключыць звук» (русизм), «Возвядзенне…», «скриншот» (см. F-33).
- **Плюсы:** `be` не имеет пустых/английских остатков в `button.*`, `mainmenu.*`, `prompt.*`, `kin.*` (кроме 6), `log.*`, `base.door.*`, `base.treasure.*`, `tutorial.*`, `terms.*`; всё меню (меню, кнопки, настройки, кроме VSync, тултипы/логи/базовые карты) переведено.

---

## Мини-выводы по приоритетам

1. **Блокеры для показа игрокам:** `be` fallback на русский (F-01), огромные повторы (F-03), склейки карточных списков (F-04–F-08), чужие языки в UI (F-09).
2. **Массовые системные баги перевода:** двойное `\n` у 10 языков кроме `ru` (F-25) и перепутанные `normal/heroic` описания (F-24).
3. **Чинить точечно до E2E:** `multiplayer.yourTurn.2` (4 языка), `it` потерянные `{1}`, `pt` таймер и `[b>`, `zh-CN/zh-TW` вариант иероглифов, `normal/heroic` и перепутанные строки в `pl/it/cs/uk/be/pt`.
4. **`ru`** статически чист: 0 пустых вне EULA, 0 англ. остатков, 0 проблем с тегами/плейсхолдерами, 0 инородных символов; 4 `eula.*` пустые (освобождены), 2 мелких trailing-`\t` совпадения со списком allowlist.
5. **Ограничение аудита:** смысловая выборочная проверка только по UI/частым картам; полный семантический аудит всех 3069×11 строк не выполнялся. Скрипты/выгрузки — в `tmp/` (`tmp/static_audit_parse.mjs`, `tmp/audit.mjs`, `tmp/zh_clean.mjs`, `tmp/contam2.mjs` и др.); игра и переводы не изменялись.
