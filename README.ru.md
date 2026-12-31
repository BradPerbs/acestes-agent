<p align="center">
  <img src="acestes.png" alt="Acestes Agent" width="1024">
</p>

<h1 align="center">Acestes Agent</h1>

<p align="center">
  <strong>Каждый сервер. Каждый экран. Один агент на страже.</strong><br>
  Десктопное рабочее пространство с ИИ-агентами для кода, серверов, командной работы ботов, управления экраном и ИТ-операций.
</p>

<p align="center">
  <a href="README.md">English</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <strong>Русский</strong> ·
  <a href="README.pt.md">Português</a>
</p>

<p align="center">
  <a href="https://github.com/BradPerbs/acestes-agent/releases/latest"><img src="https://img.shields.io/github/v/release/BradPerbs/acestes-agent?style=for-the-badge&label=release&labelColor=0a0a0a&color=7C3AED&logo=github" alt="Последний релиз"></a>
  <a href="https://github.com/BradPerbs/acestes-agent/stargazers"><img src="https://img.shields.io/github/stars/BradPerbs/acestes-agent?style=for-the-badge&labelColor=0a0a0a&color=27272a&logo=github" alt="Звезды GitHub"></a>
  <a href="https://github.com/BradPerbs/acestes-agent/releases"><img src="https://img.shields.io/github/downloads/BradPerbs/acestes-agent/total?style=for-the-badge&labelColor=0a0a0a&color=27272a" alt="Всего загрузок"></a>
  <a href="#download"><img src="https://img.shields.io/badge/Windows%20%7C%20macOS%20%7C%20Linux-Desktop-27272a?style=for-the-badge&labelColor=0a0a0a" alt="Windows, macOS и Linux"></a>
  <a href="https://tryacestes.com"><img src="https://img.shields.io/badge/Website-tryacestes.com-7C3AED?style=for-the-badge&labelColor=0a0a0a" alt="tryacestes.com"></a>
  <a href="https://cloud.tryacestes.com"><img src="https://img.shields.io/badge/Cloud-cloud.tryacestes.com-27272a?style=for-the-badge&labelColor=0a0a0a" alt="Acestes Cloud"></a>
</p>

<p align="center">
  <a href="https://tryacestes.com">Сайт</a> ·
  <a href="https://cloud.tryacestes.com">Acestes Cloud</a> ·
  <a href="https://github.com/BradPerbs/acestes-agent/releases/latest"><strong>Скачать последний релиз</strong></a> ·
  <a href="#supported-runtimes">Рантаймы</a> ·
  <a href="#build-from-source">Сборка из исходников</a>
</p>

<p align="center">
  <img src="docs/preview.png" alt="Обновленный матовый интерфейс Acestes Agent 3.5: встроенный diff, вызовы инструментов, карточка измененного файла, скорость, кэш и индикатор 5-часового лимита" width="960">
</p>

---

## Desktop и Cloud

- **Acestes Desktop (бесплатно, fair-code):** Работает локально на Windows, macOS и Linux с вашими подписками ИИ, API-ключами или локальными моделями, с полным доступом к локальным файлам, терминалам, настольным приложениям и парку машин.
- **Acestes Cloud ([cloud.tryacestes.com](https://cloud.tryacestes.com)):** То же рабочее пространство прямо в браузере с постоянными облачными рабочими столами Spaceyard, встроенными передовыми моделями и ботами 24/7. Вход из Desktop синхронизирует модели, пользовательские API и лимиты.

---

## Возможности

- **Групповые чаты с несколькими ботами:** Соберите специализированных агентов в одной комнате, упоминайте через `@agent` или `@everyone`, отвечайте на конкретные сообщения и передавайте задачи по цепочке, пока ненужные боты молчат.
- **Общая доска задач (Tasks board) и планы:** Отслеживайте фоновую работу по колонкам `Queued`, `Running`, `Needs you` и `Done`. Связывайте шаги зависимостями (`create_plan`), чтобы следующие задачи запускались автоматически, планируйте отложенные запуски и одобряйте запросы в один клик.
- **Режим осьминога и параллельные вкладки:** Отправляйте запросы разным агентам прямо с главного экрана в фоновые вкладки, ветвите диалоги, делегируйте задачи и запускайте массовые проверки `fan_out` по всему парку серверов.
- **Код, живые превью приложений и боковая панель проекта:** Встроенные diff с откатом и чекпоинтами в один клик, встроенный или закрепленный рядом предпросмотр локальных серверов (`localhost`, `*.local` и порты Spaceyard), а также панель проекта с изменениями Git и списком задач.
- **Настоящие терминалы и полный инвентарь инфраструктуры:** На базе [CloudTerm](https://github.com/BradPerbs/cloudterm): SSH, SFTP, Telnet и serial-сессии, jump-хосты, проброс портов, прокси, импорт из PuTTY и MobaXterm, зашифрованные хранилища, блокировка Windows Hello, переиспользуемые спецификации/плейбуки и файловое хранилище агента (`{{file:name}}`).
- **Долговременная память и процедурные графы:** Локальная векторная память (MiniLM через ONNX), полнотекстовый поиск по истории диалогов и самообучающиеся карты интерфейсов приложений и сайтов.
- **Нативное управление рабочим столом и браузером:** Управляет реальными приложениями через Windows UI Automation, macOS Accessibility и пронумерованные оверлеи, дополненное автоматизацией браузера Playwright и решением капч на экране.
- **Голос Buddy и живые пометки на экране:** Удерживайте `Ctrl+Alt` (Windows) или `Ctrl+S` из любого места, чтобы говорить с агентом: живой верхний виджет (notch), метка у курсора, локальное распознавание и полнодуплексная речь (Whisper, Parakeet, PersonaPlex), голосовые отчеты и визуальные указатели, круги, выделения и стрелки прямо на экране.
- **188+ готовых коннекторов и официальный реестр MCP:** Подключение в один клик к Gmail, Slack, Notion, Linear, GitHub, Stripe, Supabase, Cloudflare, Grafana, Postgres, Docker и другим сервисам плюс живой поиск по официальному реестру MCP с очищенным окружением.
- **Встроенные графики и потоковые метрики:** Отрисовка 10 типов графиков (`bar`, `line`, `area`, `meter`, `stats`, `donut`, `treemap`, `heatmap`, `uptime`, `timeline`) прямо в чате и живой мониторинг метрик (`watch_metric`) для пинга, нагрузки, очередей и логов.
- **Парк устройств (`run_on_device`):** Объедините свои ПК и Windows-серверы через Tailscale или локальную сеть, передавайте им задачи (с возможностью одолжить модель, если на удаленной машине ее нет) и наблюдайте работу в зеркальной вкладке.
- **Расписания, каналы, хуки и аварийное восстановление:** Задачи по cron, интервалу, вебхуку или падению хоста, управление и подтверждения из Telegram, Discord, Slack и Matrix, пользовательские хуки до/после инструментов и фоновый watchdog для перезапуска при сбоях или зависаниях с безопасным продолжением прерванных ходов.
- **Любой привычный рантайм:** Claude Code, Claude Desktop, Codex, Cursor, Antigravity, Muse Code, Grok, Kimi, Mistral Vibe, Qwen Code, OpenCode, Pi, ACP-агенты, локальные модели, OpenRouter или Acestes Cloud.

<table>
<tr>
<td width="50%" valign="top">

### Групповые чаты с несколькими ботами

Соберите специализированных агентов в одной комнате. Тегайте `@agent` или `@everyone`, отвечайте на сообщения и позволяйте ботам передавать диагностику, исправление и проверку друг другу.

<img src="./docs/screenshots/group-chats.png" alt="Групповой чат Acestes, в котором агенты Release squad взаимодействуют через @упоминания, ответы и передачу задач" width="100%">

</td>
<td width="50%" valign="top">

### Общая доска задач и планы

Ставьте фоновые задачи в очередь, связывайте зависимые шаги, настраивайте отложенные и регулярные запуски и подключайтесь в один клик только когда нужно ваше одобрение.

<img src="./docs/screenshots/tasks-board.png" alt="Доска задач Acestes с колонками Queued, Running, Needs you и Done и панелью быстрого подтверждения" width="100%">

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Режим осьминога и главный экран

Отправляйте запросы специализированным агентам с главного экрана или новой вкладки. Каждая задача идет в своей фоновой вкладке по SSH, Remote Desktop или по всему парку машин.

<img src="./docs/screenshots/octopus.png" alt="Главный экран Acestes в режиме осьминога с параллельными задачами SSH, Remote Desktop и аудита парка" width="100%">

</td>
<td width="50%" valign="top">

### 188+ коннекторов и реестр MCP

Подключайте Gmail, Slack, Notion, Linear, GitHub, Cloudflare, Grafana, Supabase и сотни других сервисов за секунды или ищите серверы напрямую в официальном реестре MCP.

<img src="./docs/screenshots/connectors.png" alt="Каталог коннекторов Acestes с интеграциями MCP в один клик" width="100%">

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Нативное управление рабочим столом

Читает реальные настольные приложения через UI Automation и пронумерованные оверлеи, кликая и вводя текст в Просмотре событий, консолях администрирования и утилитах Windows.

<img src="./docs/screenshots/computer-use.png" alt="Acestes управляет Просмотром событий Windows с пронумерованными оверлеями UI Automation" width="100%">

</td>
<td width="50%" valign="top">

### Голос Buddy и верхний виджет

Удерживайте клавишу, чтобы говорить с любого экрана. Живой виджет сверху отслеживает ход работы, спрашивает разрешение, рисует пометки на экране и озвучивает итог.

<img src="./docs/screenshots/voice.png" alt="Верхний виджет Acestes запрашивает подтверждение при управлении службами Windows" width="100%">

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Парк устройств (Fleet & Devices)

Подключите другие ПК и Windows-серверы через Tailscale или LAN. Передавайте задачи через `run_on_device` и наблюдайте работу удаленного агента в зеркальной вкладке.

<img src="./docs/screenshots/devices.png" alt="Раздел настроек Devices в Acestes 3.5.7 со списком подключенных машин Tailscale" width="100%">

</td>
<td width="50%" valign="top">

### Связь из любого мессенджера

Пишите своим агентам из Telegram, Discord, Slack или Matrix (а в Cloud также Teams, WhatsApp, Google Chat и Webhooks). Подтверждайте команды и проверяйте статус со смартфона.

<img src="./docs/screenshots/channels.png" alt="Панель каналов Acestes с Telegram, Slack, Discord, Matrix и одобрением команд в одно касание" width="100%">

</td>
</tr>
</table>

---

## Поддерживаемые песочницы и выполнение кода

Помимо встроенной **усиленной локальной Docker-песочницы** (корневая ФС только для чтения, сброшенные Linux capabilities, опциональная сетевая изоляция и монтирование разрешенных папок), Acestes включает нативные интеграции с четырьмя провайдерами:

<table>
<tr>
<td width="50%" align="center" valign="top">
  <a href="https://spaceyard.dev/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/brand/spaceyard-dark.svg">
      <img src="docs/brand/spaceyard-light.svg" alt="Spaceyard" height="32">
    </picture>
  </a>
  <br><br>
  <strong><a href="https://spaceyard.dev/">Spaceyard</a></strong><br>
  Облачные рабочие столы Linux и Windows с выдвижным живым экраном, нативными инструментами файлов и HTTPS-превью портов.<br>
  <a href="https://spaceyard.dev/">spaceyard.dev</a>
</td>
<td width="50%" align="center" valign="top">
  <a href="https://microsandbox.dev">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/brand/microsandbox-dark.svg">
      <img src="docs/brand/microsandbox-light.svg" alt="Microsandbox" height="30">
    </picture>
  </a>
  <br><br>
  <strong><a href="https://microsandbox.dev">Microsandbox</a></strong><br>
  Аппаратно изолированные локальные microVM и облачные ВМ Microsandbox Cloud через единый провайдер.<br>
  <a href="https://microsandbox.dev">microsandbox.dev</a>
</td>
</tr>
<tr>
<td width="50%" align="center" valign="top">
  <a href="https://www.judge0.com">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/brand/judge0-dark.svg">
      <img src="docs/brand/judge0-light.svg" alt="Judge0" height="28">
    </picture>
  </a>
  <br><br>
  <strong><a href="https://www.judge0.com">Judge0</a></strong><br>
  Изолированный запуск кода на 60+ языках со своим ключом через self-hosted Judge0 CE/Extra или RapidAPI.<br>
  <a href="https://www.judge0.com">judge0.com</a>
</td>
<td width="50%" align="center" valign="top">
  <a href="https://wasmer.io/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/brand/wasmer-dark.svg">
      <img src="docs/brand/wasmer-light.svg" alt="Wasmer" height="28">
    </picture>
  </a>
  <br><br>
  <strong><a href="https://wasmer.io/">Wasmer</a></strong><br>
  Портативные WebAssembly/WASIX-песочницы без настройки с компонуемыми пакетами (Python, EdgeJS, PHP, Bash) через встроенный SDK или локальный CLI.<br>
  <a href="https://wasmer.io/">wasmer.io</a>
</td>
</tr>
</table>

---

## Встроенная защита

- **Вы задаете автономность:** Выбирайте **Ask every time**, **Workspace only** или **Yolo Mode** для каждого агента, задачи или расписания. Опасные команды (например, `rm -rf`) можно заблокировать полностью.
- **Прозрачные подтверждения:** Каждая контролируемая команда, правка файла или операция на сервере ждет на карточке с точным текстом команды, хостом или diff.
- **Односторонние секреты:** API-ключи, пароли и SSH-ключи хранятся зашифрованными в системной связке ключей и передаются как ссылки `{{secret:name}}` в момент запуска. Секреты маскируются в транскриптах, заголовках и логах.
- **Изоляция агентов и хуки:** У каждого агента своя память, инвентарь, разрешенные папки и MCP-серверы с очищенным окружением, а также пользовательские хуки до/после вызовов инструментов и запуска/завершения задач.

---

<a id="supported-runtimes"></a>

## Поддерживаемые рантаймы

Acestes управляет кодинговыми агентами, уже установленными и авторизованными на вашей машине, объединяя их инструменты под одним интерфейсом и единым потоком подтверждений. Поддерживается несколько аккаунтов на рантайм с живыми счетчиками 5-часового и недельного лимита.

| Рантайм | Провайдер / источник |
| --- | --- |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/acestes-dark.png"><img src="docs/logos/acestes.png" alt="Acestes Cloud" width="18" height="18"></picture>&nbsp;&nbsp;**Acestes Cloud** | Управляемые передовые модели и синхронизированные BYOK API |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/claude-dark.svg"><img src="docs/logos/claude.svg" alt="Claude" width="18" height="18"></picture>&nbsp;&nbsp;**Claude Code** и **Claude Desktop** | Anthropic (собственные аккаунты, мультиаккаунт) |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/openai-dark.svg"><img src="docs/logos/openai.svg" alt="OpenAI Codex" width="18" height="18"></picture>&nbsp;&nbsp;**Codex** | OpenAI (собственные аккаунты, мультиаккаунт) |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/cursor-dark.svg"><img src="docs/logos/cursor.svg" alt="Cursor" width="18" height="18"></picture>&nbsp;&nbsp;**Cursor** | Cursor (собственный аккаунт) |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/antigravity-dark.svg"><img src="docs/logos/antigravity.svg" alt="Antigravity" width="18" height="18"></picture>&nbsp;&nbsp;**Antigravity** | План Google AI (мультиаккаунт) |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/meta-dark.svg"><img src="docs/logos/meta.svg" alt="Meta Muse Code" width="18" height="18"></picture>&nbsp;&nbsp;**Muse Code** | Meta |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/grok-dark.svg"><img src="docs/logos/grok.svg" alt="Grok" width="18" height="18"></picture>&nbsp;&nbsp;**Grok** | xAI |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/kimi-dark.svg"><img src="docs/logos/kimi.svg" alt="Kimi" width="18" height="18"></picture>&nbsp;&nbsp;**Kimi** | Moonshot |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/mistral-dark.svg"><img src="docs/logos/mistral.svg" alt="Mistral Vibe" width="18" height="18"></picture>&nbsp;&nbsp;**Mistral Vibe** | Mistral |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/qwen-dark.svg"><img src="docs/logos/qwen.svg" alt="Qwen Code" width="18" height="18"></picture>&nbsp;&nbsp;**Qwen Code** | Alibaba |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/opencode-dark.svg"><img src="docs/logos/opencode.svg" alt="OpenCode" width="18" height="18"></picture>&nbsp;&nbsp;**OpenCode** | Open source (любой настроенный провайдер) |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/pi-dark.svg"><img src="docs/logos/pi.svg" alt="Pi" width="18" height="18"></picture>&nbsp;&nbsp;**Pi** | Минималистичный агент (любой настроенный провайдер) |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/acp-dark.svg"><img src="docs/logos/acp.svg" alt="Agent Client Protocol" width="18" height="18"></picture>&nbsp;&nbsp;**ACP-агенты** | Любой CLI-агент с поддержкой Agent Client Protocol |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/ollama-dark.svg"><img src="docs/logos/ollama.svg" alt="Ollama и локальные модели" width="18" height="18"></picture>&nbsp;&nbsp;**Локальные модели** | LM Studio, Ollama, vLLM или любой OpenAI-совместимый сервер |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/openrouter-dark.svg"><img src="docs/logos/openrouter.svg" alt="OpenRouter и Custom API" width="18" height="18"></picture>&nbsp;&nbsp;**OpenAI / OpenRouter / Custom API** | Прямой API-ключ или любой OpenAI-совместимый эндпоинт |

---

<a id="download"></a>

## Скачать

Загрузите последнюю сборку со страницы [GitHub Releases](https://github.com/BradPerbs/acestes-agent/releases/latest) или с [tryacestes.com](https://tryacestes.com). Достаточно одного установленного и авторизованного рантайма выше (или входа в Acestes Cloud / API-ключа); Acestes находит их автоматически.

| Платформа | Файл |
| --- | --- |
| Windows (установщик, автообновления) | `AcestesAgent-Setup-x64.exe` |
| Windows (портативная версия) | `AcestesAgent-x64.exe` |
| macOS (Apple Silicon) | `AcestesAgent-arm64.dmg` |
| macOS (Intel) | `AcestesAgent-x64.dmg` |
| Linux | `AcestesAgent-x86_64.AppImage` |

<details>
<summary>Примечания к первому запуску (неподписанные сборки)</summary>

- **Windows:** SmartScreen покажет предупреждение при первом запуске. Нажмите **Подробнее**, затем **Выполнить в любом случае**.
- **macOS:** Нажмите правой кнопкой по приложению в Программах и выберите **Открыть**, либо выполните:
  ```bash
  xattr -dr com.apple.quarantine "/Applications/Acestes Agent.app"
  ```
- **Linux:** Сделайте AppImage исполняемым и запустите:
  ```bash
  chmod +x AcestesAgent-x86_64.AppImage
  ./AcestesAgent-x86_64.AppImage
  ```

</details>

---

<a id="build-from-source"></a>

## Сборка из исходников

Требуется **Node.js 22+**.

```bash
npm install
npm run dev
```

Скрипты упаковки под платформы:

```bash
npm run build        # Windows (NSIS + портативная)
npm run build:mac    # macOS (DMG + ZIP)
npm run build:linux  # Linux (AppImage)
```

Отправка тега `v*` запускает сборку и публикацию для всех платформ через GitHub Actions. Архитектурные заметки и планы описаны в [ROADMAP.md](ROADMAP.md).

---

## О названии

Назван в честь **Акеста (Acestes)** из «Энеиды» Вергилия: хозяина, который остается рядом, помнит и бережет то, что вы оставили на его попечение.

## Лицензия

Acestes Agent является форком CloudTerm 1.4.3 и сохраняет его лицензию fair-code: исходный код открыт для чтения, а программу можно свободно использовать и изменять. Подробнее в [LICENSE](LICENSE).
