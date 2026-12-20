# BUG-0016 — zh-CN: смесь традиционных иероглифов и непереведённые английские строки в таблице

- **Статус:** TRIAGED (нужна вычитка носителем/переводчиком; P0-шрифты уже исправлены в BUG-0015)
- **Серьёзность:** major
- **Приоритет:** P1
- **Область:** перевод `po/zh-CN.po` → `dist/languages/zh-CN.txt`
- **Дата:** 2026-12-20
- **Найдено:** саб-агент в роли свежего китайского пользователя (zh-CN) при E2E-прогоне

## Что видно

Китайская таблица в целом живая, но примерно 84–119 строк содержат традиционные
иероглифы (похоже, добиты из zh-TW) и ~9 строк остались на английском:

- традиционные: `button.block=封鎖`, `button.commit=承諾` (ещё и неверный смысл
  «promise» вместо «подтвердить/提交»), `button.createfriendgame=建立好友遊戲`,
  `button.expand=展開`, `button.hold=長按`, `button.invitefriend=邀請好友`,
  `button.reconnect=重新連線`, `button.reject=拒絕`, `button.resume=繼續`,
  `mainmenu.friendgame=好友遊戲`, `prompt.chooseplayer.header=選擇玩家`,
  `direbytes.link=關聯`, весь `prompt.continuesaved.*.tutorial`;
- английские остатки: `challenges.startgame=Start Game`, `friends.cancelRequest=Cancel`,
  `friends.game.invite.accept=Accept`, `friends.game.invite.decline=Decline`,
  `header.campaign=Campaign`, `lobby.resign.confirmation=Are you sure...`,
  `player.localperson=You`, сырой ключ `kin.tooltip.1=kin.tooltip.1`,
  `kin.combat.rewards.draft.pick=选择 [pick]: 选一张卡` (сырой `[pick]`).

## Почему это плохо

Для игрока из материкового Китая «封鎖/承諾» рядом с «确认/取消» выглядят как
недоделанная локализация; английские строки и сырые ключи ломают погружение.
На геймплей не влияет, но качество перевода страдает.

## Что сделать

1. Вычитать `po/zh-CN.po` (единственный источник истины) по списку строк выше:
   заменить традиционные на упрощённые, перевести английские остатки, убрать сырые
   плейсхолдеры/ключи.
2. Пересобрать `dist/languages/zh-CN.txt` (`npm run build:lang`), прогнать
   `npm run test:po` / `test:qa`.
3. Проверить `auto.update.body` и подобные строки на естественность; визуально
   проверить китайское меню после установки (P0-шрифты уже проверены).

## Кайдзен

- Это класс «неполная локализация после копирования из соседнего locale»; в
  отличие от P0-шрифтов, не блокирует игру — вынесено отдельной карточкой, чтобы
  не смешивать с релизом фикса шрифтов.
