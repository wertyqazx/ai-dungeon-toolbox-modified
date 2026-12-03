# Toolbox Modified + Simple Calendar

Сборка объединяет Toolbox Modified `3.34-modified.2` на базе Toolbox v3.34 от **FaraC** и Simple Calendar от **wertyqazx (Jubami)**. Оба скрипта распространяются по MIT. [Toolbox v3.34](https://github.com/FaraC-scripts/Toolbox/tree/b75a455261b234e4958f1f33999a9a6518aec115) · [Simple Calendar](https://github.com/wertyqazx/ai-dungeon-simple-calendar/tree/0ee8c2dc965a23d238b25c8cbf66c393ead0c125) · [Лицензия Toolbox](LICENSE) · [Лицензия Calendar](LICENSE-World-Calendar.txt)

## Установка

Включите скрипты и откройте Scripting Editor сценария. Вставьте содержимое файлов из [`scripts/`](scripts/) во вкладки `Library`, `Input`, `Context` и `Output`, затем сохраните. Если в сценарии уже установлен оригинальный Toolbox, замените его комплектом модификации и оставьте включённым один комплект. [Редактор скриптов AI Dungeon](https://help.aidungeon.com/scripting)

При обновлении существующего приключения замените **все четыре вкладки**. Сохранённые настройки Toolbox и существующая карточка World Calendar продолжают действовать. Для оригинального Toolbox настройка CYOA Choice Size переименовывается в Ideas Choice Size с сохранением значения. После первого хода новый календарь появится среди Story Cards выключенным. В его **Description** измените `Enabled: false` на `Enabled: true`, чтобы включить календарь.

## Команды

Введите команду в режиме **Do** или **Say**. Команды начинаются с `:`. Регистр букв в имени команды и типе шаблона свободный.

| Команда | Псевдоним | Что делает |
| --- | --- | --- |
| `:ideas` | `:a` | Предлагает четыре варианта развития. Выберите вариант командой `:1`, `:2`, `:3` или `:4`. |
| `:snapshot` | `:s` | Визуальное описание. Пример `:s the docks`. |
| `:mindview` | `:m` | Внутренний монолог. Пример `:m Mara`. |
| `:map` | `:w` | План места, связи и ориентиры. Пример `:w Red Willow Tavern`. |
| `:fastforward` | `:f` | Кратко пересказывает события до заданного момента. Пример `:f the next morning`. |
| `:protagonist` | `:p` | Меняет персонажа, за которого вы играете. Пример `:p Mara`. |
| `:direct` | `:d` | Задаёт направление сцены. Пример `:d Mara waits for the bell`. |
| `:card` | `:c` | Создаёт Prompt Card или Story Card. |
| `:update` | `:u` | Обновляет карточку. Пример `:u Mara; include her new role`. |
| `:motive` | `:v` | Записывает текущий мотив персонажа. Пример `:v Mara`. |
| `:reflect` | `:x` | Записывает мысли персонажа. Пример `:x Mara`. |
| `:relationships` | `:r` | Показывает связи, записанные в карточках. |
| `:speed` | `:z` | Меняет темп повествования. Примеры `:z 0.25` и `:z reset`. |
| `:help` | `:h` | Показывает справку Toolbox, затем Simple Calendar. |
| `:list` | `:l` | Показывает список инструментов. |

У Fast Forward заголовок выглядит как `⏩ Fast Forward: Events leading up to the next morning`. В инструментах с переключателем видимости за `Visible to AI? (Y/N)` сразу идёт результат. Поменяйте `N` на `Y` в тексте результата, чтобы добавить его в контекст как отступление, или `Y` на `N`, чтобы скрыть его от модели.

Для расписания добавьте `-s` с числом, например `:snapshot -s20 the docks` или `:card -s20 -s -t=event a turning point`. Команда выполнится сразу и затем будет повторяться с заданным интервалом на подходящих ходах. Записи доступны в **Tool Schedule**. У других инструментов отдельно написанный `-s` задаёт исходный интервал в 10 ходов.

## Simple Calendar

Вводите команды календаря в режиме **Story**. Календарь хранит дату и сезон в карточке **World Calendar**. Обычные ходы и Toolbox Fast Forward оставляют дату карточки прежней. Дату продвигает `:skip`.

| Команда | Результат |
| --- | --- |
| `:date`, `:calendar`, `:time` | Текущая дата и сезон. |
| `:skip night` | Переход к следующему утру с короткой ночной сценой. |
| `:skip 5 days`, `:skip 2 weeks`, `:skip 3 months`, `:skip 1 year` | Пропуск заданного времени и начало новой сцены. |
| `:skip 1 year 2 months 3 days` | Пропуск с несколькими единицами времени. |
| `:yes`, `:no` | Подтверждение или отмена ожидающего пропуска. |
| `:undo` | Откат последнего пропуска в исходном окне из трёх действий. |
| `:time help` | Справка только календаря. |
| `:help`, `:h` | Объединённая справка, доступная при выключенном календаре. |

По умолчанию пропуски до семи дней включительно выполняются сразу. Более длинные требуют подтверждения. В **Description** карточки можно изменить `Auto-Skip Limit`. Для ручной правки даты и эры измените строку `Date:` в **Entry**, например на `Date: 29 February 2024 Age of Stars`. У короткой даты `2024-02-29` сохраняется текущая эра. Сезон пересчитывается по календарю Северного полушария.

Исходные параметры для нового приключения находятся в `WorldCalendarSettings` в начале [`scripts/library.js`](scripts/library.js). Начальная дата — 1 января 2000 AD, предел одного пропуска — примерно 1 000 лет. Включение и выключение выполняются через карточку World Calendar.

## Карточки

| Ввод | Результат |
| --- | --- |
| `:card Deepwater Station` | Свободная генерация с форматом из **Tool Settings → Default to Prompt Cards**. |
| `:card -p -t=character Mara` | Prompt Card по шаблону Character. |
| `:card -s -t=location Deepwater Station; include the old elevator` | Story Card по шаблону Location с дополнительной инструкцией после точки с запятой. |
| `:card -s -t="Trade Route" Amber Road` | Story Card типа Trade Route. Если есть одноимённый шаблон, команда использует его, иначе применяет свободную генерацию. |

`-p` явно выбирает Prompt Card. `-s` явно выбирает Story Card. При вводе обоих флагов действует последний. `-t=` выбирает тип и, при наличии, соответствующий шаблон. Имена из нескольких слов заключайте в кавычки.

Prompt Cards включаются в контекст через **Prompt Load Order**. У Story Cards триггеры вычисляются по названию согласно **Full-Title Triggers**. В результате генерации можно отредактировать поля или переключить `S/P`. Для изменения триггеров Story Card отредактируйте строку `🎴 Card Triggers:` перед переключателем видимости. Правки применятся на следующем действии. Undo сохраняет карточку. Retry для того же результата заменяет карточку после успешной генерации.

В шаблоне **Character** значение `Role` становится подтипом в названии обеих разновидностей карточек. Например, `Role: Protagonist` даёт `Mara - Character (Protagonist)`, а `Role: Keeper of the Lighthouse` даёт `Mara - Character (Keeper of the Lighthouse)`. Роль хранится в названии, без отдельного поля в Entry. Её можно изменить в исходном ответе команды `:card`. Toolbox распознаёт подтип `Protagonist` при определении текущего героя. Команда `:protagonist` назначает этот подтип выбранному персонажу.

При обычной генерации Toolbox добавляет в **Core Instructions** строку вида `The story is told from Mara Elara Vale's perspective.` Полное имя берётся из названия карточки `Mara Elara Vale - Character (Protagonist)`. Правило действует при отключённых Default Instructions и Basic Personification. На ходе смены героя `:protagonist` модель получает разовое указание ясно показать его перспективу в первом предложении и продолжить с последнего события. Грамматическое лицо и время берутся из прежних настроек **Style**. Правило применяется к повествовательному контексту.

### Редактирование и создание шаблонов

При первом запуске в **Story Cards** появляются 14 шаблонов. Для изменения существующего откройте его карточку и отредактируйте Entry. Для нового создайте карточку с именем типа, например `🛶 Trade Route`, и выберите **Custom Type**. Укажите `Component - Character`, `Component - World` или `Component - Story`. Эта группа используется для типа итоговой Prompt Card. Оставьте **Triggers** пустым. Название шаблона сопоставляется с `-t=` без учёта регистра и ведущего эмодзи.

Пример Entry для Trade Route

```text
> Name: Give the official name of the route.
> Endpoints: Name the settlements or landmarks it connects. Size: 18
> !{Waypoint Name}: Describe an important stop along the route. Size: 20

> Special Instructions: Include trade constraints from established lore.
```

Каждая строка `> Поле: инструкция` задаёт поле результата. `Size: N` в конце строки указывает ориентир в словах для этого поля. `Special Instructions` задаёт общую инструкцию модели. В динамическом поле `!{Waypoint Name}` модель подставляет конкретное название и может создать несколько строк с разными названиями. `Title` задаёт заголовок карточки. Поле шаблона `Triggers` хранится в Entry как обычное поле. Строка `🎴 Card Triggers:` отдельно управляет триггерами Story Card.

| Группа шаблона | Стандартные шаблоны |
| --- | --- |
| Character | Character, Relationship |
| World | Class, Profession, Region, Location, Faction, Species, Magic, Technology, Lore, Item, Event, Quest |

## Настройки и контекст

| Настройка | Значение по умолчанию |
| --- | --- |
| Improved Story Summarization | `true` |
| AI Card Management | `false` |
| Prompt Load/Unload Notifications | `false` |
| Reminder Text | `false` |

Smart Summary проверяет переполнение на **Continue** до добавления накопленных сводок. Если набрался достаточный объём несжатой истории, Toolbox сначала суммирует её. При меньшем объёме **Summary Summarization** может объединить обычные **Story Summary**, достигшие порога вторичной компрессии. Карточки **Compressed Story Summary** используются как справка и исключены из повторного сжатия. Если вторичная компрессия не подходит, Toolbox проверяет запасной запуск первичной по правилам v3.34, включая интервал в пять действий **Continue** для коротких фрагментов.

Если накопленные сводки занимают слишком много места, Toolbox добавляет помещающиеся карточки и отдаёт приоритет несуммированному повествованию. Отключите встроенный Auto Summarization AI Dungeon при использовании Smart Summary. При включении AI Card Management модель может управлять загрузкой Prompt Cards через **Prompt Load Order**. [Настройки оригинального Toolbox](https://github.com/FaraC-scripts/Toolbox/blob/b75a455261b234e4958f1f33999a9a6518aec115/README.md#smart-context)

### Prompt Load Order

Откройте **Prompt Load Order** в Story Cards. Чтобы изменить статус, замените букву в начале строки, например `L - 🏡 Inn - Location`. Перемещайте строки целиком, чтобы менять порядок загруженных карточек.

| Статус | Видимость | Действие AI Card Management |
| --- | --- | --- |
| `Y` | Загружена | Модель может выгрузить её. |
| `N` | Скрыта | Модель может загрузить её. |
| `L` (Locked) | Загружена | Статус меняет только игрок. |
| `B` (Blocked) | Скрыта | Статус меняет только игрок. |

Ручные статусы действуют и при выключенном AI Card Management. Toolbox сохраняет `L` и `B` при обновлении списка, перестановке строк и переименовании карточек. Новые карточки получают `Y`.

**Optimized Context.** При `info.useCacheEfficient === true` команды `:help`, `:list` и `:relationships` работают вместе с псевдонимами. `:1`–`:4` выбирают вариант из предыдущего ответа. Если Simple Calendar включён, доступны просмотр даты (`:date`, `:calendar`, `:time`), справка (`:time help`, `/help`), отмена (`:no`) и откат (`:undo`). Просмотр даты и справки сохраняет ожидающее подтверждение пропуска. Чтобы включить календарь в новом приключении, сначала запустите обычный ход с выключенным Optimized Context и включите карточку World Calendar.

Перестройка контекста, модельные инструменты, расписание и календарные пропуски (`:skip`, `:yes`) возобновляются при `false`. Настройки, карточки и накопленные данные сохраняются. Хук без поля использует последнее известное значение. Если новое значение впервые приходит в Context, Input на этом ходу ещё использует предыдущее. Результат справки, списка и других команд чтения формирует скрипт в Output. AI Dungeon может запустить обычную генерацию до вызова этого хука. [Обновление Scripting API](https://play.aidungeon.com/whats-new/patch/patch:100000819)

Импорт Universal Generator поддерживает `Placeholder - Main`, `Placeholder - Protagonist` и `Placeholder - Background`. Dynamic Opening включается в **Hidden → Dynamic Opening** в начале [`scripts/library.js`](scripts/library.js). Он использует компоненты Narrative, Scenario, Backstory и Style при запуске приключения. [Universal Generator и Dynamic Opening](https://github.com/FaraC-scripts/Universal-Generator-Scenario-Publishing#dynamic-openings)
