# BUG-0016 — zh-CN: смесь традиционных иероглифов и непереведённые английские строки в таблице

- **Статус:** FIXED (проверено сканом OpenCC: 0 традиционных строк, 0 сырых ключей и английских остатков; релиз `v2026.12.20-1720`)
- **Серьёзность:** major
- **Приоритет:** P1
- **Область:** перевод `po/zh-CN.po` → `dist/languages/zh-CN.txt`
- **Дата:** 2026-12-20
- **Найдено:** саб-агент в роли свежего китайского пользователя (zh-CN) при E2E-прогоне

## Что видно

Китайская таблица в целом живая, но 47 строк содержали традиционные иероглифы
(похоже, добиты из zh-TW) и 9 строк остались на английском или сырым ключом:

- традиционные: `button.block=封鎖`, `button.commit=承諾` (ещё и неверный смысл
  «promise» вместо «提交»), `button.createfriendgame=建立好友遊戲`,
  `button.expand=展開`, `button.hold=長按`, `button.invitefriend=邀請好友`,
  `button.reconnect=重新連線`, `button.reject=拒絕`, `button.resume=繼續`,
  `mainmenu.friendgame=好友遊戲`, `prompt.chooseplayer.header=選擇玩家`,
  `direbytes.link=關聯`, весь `prompt.continuesaved.*.tutorial`, таймеры
  `prompt.dailychallenge.timeremaining.*`, `multiplayer.gameCompleted.2..6` и др.;
- английские остатки: `challenges.startgame=Start Game`, `friends.cancelRequest=Cancel`,
  `friends.game.invite.accept=Accept`, `friends.game.invite.decline=Decline`,
  `header.campaign=Campaign`, `lobby.resign.confirmation=Are you sure...`,
  `player.localperson=You`, сырой ключ `kin.tooltip.1=kin.tooltip.1`,
  `kin.combat.rewards.draft.pick=选择 [pick]: 选一张卡`.

## Почему это плохо

Для игрока из материкового Китая «封鎖/承諾» рядом с «确认/取消» выглядят как
недоделанная локализация; английские строки и сырые ключи ломают погружение.
На геймплей не влияет, но качество перевода страдает.

## Правка

- `po/zh-CN.po` (единственный источник истины, `dist/languages/zh-CN.txt`
  пересобран через `npm run build:lang`):
  - 47 строк переведены из традиционного в упрощённый (OpenCC `tw→cn` как
    черновик + ручная вычитка терминов);
  - точечно исправлены смысл и естественность: `button.commit` → `提交`,
    `multiplayer.matchchat` → `对局聊天`, `prompt.discard.*` → `弃牌/已弃牌`,
    `settings.controllermap` → `控制器映射`, `settings.hotkeys` → `快捷键`,
    `multiplayer.gameCompleted.2..6` выровнены по стилю `.1` («…游戏已经结束。
    要显示最终结果吗？»), `header.campaign` → `战役`,
    `dialogmessages.addfriend.inviteexists` → `邀请已发送给该用户。`,
    `kin.tooltip.1` → `提示`;
  - дописаны 8 английских строк (`Start Game`, `Cancel`, `Accept`, `Decline`,
    `Campaign`, `lobby.resign.confirmation`, `You`) и `kin.combat.rewards.draft.pick`
    приведён к виду `选择 [pick]：选一张牌`.
- `docs/translation-incidents.log` теперь отслеживается (исключение из `*.log`
  в `.gitignore`), чтобы журнал переводов не терялся.

## Проверка

- `conv(v) !== v` (OpenCC `tw→cn`) по `dist/languages/zh-CN.txt` — 0 строк;
- сырые ключи (`key=key`) — 0; английские остатки без CJK — только названия
  «Munchkin» / «Munchkin Pathfinder» в `《…》`;
- `npm run build:lang` — 3070 строк; `npm run test:po` — OK;
  `npm run test:qa` — 38 passed, 3 skipped, 0 failed; `npm run typecheck` — OK.

## Кайдзен

- Класс «неполная локализация после копирования из соседнего locale»: теперь
  для zh-CN/zh-TW есть механический страж — прогон OpenCC `tw→cn` по таблице
  (расхождение = традиционные иероглифы) плюс скан `key=key` и строк без CJK.
  Дешёвый способ ловить такие хвосты до релиза; P0-шрифты — отдельный класс
  (`BUG-0015`), не смешивать.
