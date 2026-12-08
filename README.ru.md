<p align="center">
  <img src="acestes.png" alt="Acestes Agent" width="1024">
</p>

<h1 align="center">Acestes Agent</h1>

<p align="center">
  <strong>Каждый сервер. Каждый экран. Один агент на страже.</strong><br>
  Десктопное рабочее пространство с ИИ-агентами для кода, серверов, управления компьютером и ИТ-операций.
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
</p>

<p align="center">
  <a href="https://tryacestes.com">Сайт</a> ·
  <a href="https://github.com/BradPerbs/acestes-agent/releases/latest"><strong>Скачать последний релиз</strong></a> ·
  <a href="#supported-runtimes">Рантаймы</a> ·
  <a href="#build-from-source">Сборка из исходников</a>
</p>

<p align="center">
  <img src="docs/preview.png" alt="Acestes Agent исправляет падающие тесты: встроенный diff, вызовы инструментов, карточка измененного файла, скорость, кэш и лимиты тарифа" width="960">
</p>

---

## Возможности

- Долговременная память, поиск по истории диалогов и процедурные карты для приложений и сайтов
- Настоящие SSH/SFTP/serial-терминалы (на базе [CloudTerm](https://github.com/BradPerbs/cloudterm)) и локальное редактирование кода со встроенным diff и откатом в один клик
- Нативное управление рабочим столом (Computer Use) через UI Automation и компьютерное зрение
- Мультиагентное рабочее пространство и режим осьминога (Octopus mode) для параллельного запуска задач у специализированных агентов
- Парк устройств (Fleet & Devices) по Tailscale или локальной сети (`run_on_device`), а также облачные песочницы [Spaceyard](https://spaceyard.dev/) с выдвижными живыми экранами
- Расписания (cron, вебхуки, триггеры недоступности хоста), каналы Telegram/Discord/Slack/Matrix и голосовой помощник Buddy по горячей клавише
- Работа с любым рантаймом, который уже установлен у вас (Claude Code, Codex, Cursor, Antigravity, локальные модели и другие)

<table>
<tr>
<td width="50%" valign="top">

### Режим осьминога и мультиагентный главный экран

Отправляйте запросы специализированным агентам с главного экрана или из любой новой вкладки. Каждая задача выполняется в своей фоновой вкладке по SSH, через Remote Desktop или по всему парку машин, пока вы продолжаете работу.

<img src="./docs/screenshots/octopus.png" alt="Главный экран Acestes в режиме осьминога, параллельно выполняющий задачи по SSH, Remote Desktop и аудит парка через трех агентов" width="100%">

</td>
<td width="50%" valign="top">

### Код, diff и живые терминалы

Правки показываются во встроенном diff с отменой в один клик, команды идут в настоящих терминалах, а скорость генерации, процент попадания в кэш и лимиты подписки видны прямо в окне.

<img src="./docs/screenshots/workspace.png" alt="Диалог Acestes со встроенным diff, карточкой Edited 1 file, скоростью, кэшем и индикатором лимита" width="100%">

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Нативное управление рабочим столом

Читает настоящие настольные приложения через UI Automation и пронумерованные оверлеи, кликая и вводя текст в Просмотре событий, консолях администрирования и классических инструментах Windows.

<img src="./docs/screenshots/computer-use.png" alt="Acestes управляет Просмотром событий Windows с пронумерованными оверлеями UI Automation" width="100%">

</td>
<td width="50%" valign="top">

### Голос и верхняя панель на рабочем столе

Удерживайте горячую клавишу, чтобы говорить с любого экрана. Живая верхняя панель отслеживает ход работы, спрашивает подтверждение перед изменениями и озвучивает итог.

<img src="./docs/screenshots/voice.png" alt="Верхняя панель Acestes запрашивает подтверждение при управлении службами Windows" width="100%">

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Парк устройств (Fleet & Devices)

Объедините другие ПК и Windows-серверы по Tailscale или локальной сети. Передавайте задачи через `run_on_device` и наблюдайте за работой удаленного агента в зеркальной вкладке.

<img src="./docs/screenshots/devices.png" alt="Раздел настроек Devices в Acestes с подключенными по Tailscale машинами" width="100%">

</td>
<td width="50%" valign="top">

### Управление из мессенджеров

Обращайтесь к своим десктопным агентам из Telegram, Discord, Slack или Matrix. Подтверждайте команды, переключайте модели и уровень рассуждений и проверяйте статус прямо с телефона.

<img src="./docs/screenshots/channels.png" alt="Telegram-бот Acestes на телефоне с подтверждением команды и кнопками /status" width="100%">

</td>
</tr>
</table>

---

<p align="center">
  <a href="https://spaceyard.dev/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/brand/spaceyard-dark.svg">
      <img src="docs/brand/spaceyard-light.svg" alt="Spaceyard" height="40">
    </picture>
  </a>
</p>

<p align="center">
  В Acestes встроена поддержка <a href="https://spaceyard.dev/"><strong>Spaceyard AI Sandboxes</strong></a>.<br>
  Запускайте облачный рабочий стол Linux или Windows прямо из чата, чтобы агент работал там, а не на вашей машине, с живым экраном, за которым можно следить или перехватить управление.<br>
  <a href="https://spaceyard.dev/">spaceyard.dev</a>
</p>

---

## Встроенные ограничения безопасности

- **Вы задаете автономность:** для каждого агента можно выбрать **Любое действие**, **Только проект** или **Yolo Mode**. Опасные команды (например, `rm -rf`) блокируются полностью.
- **Прозрачные подтверждения:** каждая ограниченная команда или правка файла ждет на карточке с точной командой или diff до запуска.
- **Односторонние секреты:** API-ключи, пароли и SSH-ключи хранятся в зашифрованном виде в хранилище ОС и подставляются в момент выполнения через `{{secret:name}}`. Секреты никогда не попадают в переписку или логи.
- **Изолированные агенты:** у каждого агента своя память, инвентарь, разрешенные папки и MCP-серверы. Один агент не может обратиться к рабочему пространству другого.

---

<a id="supported-runtimes"></a>

## Поддерживаемые рантаймы

Acestes управляет coding-агентами, которые уже установлены и авторизованы на вашей машине, объединяя их нативные инструменты под единым интерфейсом и потоком подтверждений. Поддерживается несколько аккаунтов на один рантайм с живыми индикаторами 5-часовых и недельных лимитов.

| Рантайм | Провайдер / Источник |
| --- | --- |
| **Claude Code** и **Claude Desktop** | Anthropic (ваши аккаунты) |
| **Codex** | OpenAI (ваши аккаунты) |
| **Cursor** | Cursor (ваш аккаунт) |
| **Antigravity** | План Google AI (мультиаккаунт) |
| **Muse Code** | Meta |
| **Grok** | xAI |
| **Kimi** | Moonshot |
| **Mistral Vibe** | Mistral |
| **Qwen Code** | Alibaba |
| **OpenCode** | Open source (любой настроенный провайдер) |
| **Pi** | Минималистичный агент (любой настроенный провайдер) |
| **Локальные модели** | LM Studio, Ollama, vLLM или любой OpenAI-совместимый сервер |
| **OpenRouter / Пользовательский API** | Любой OpenAI-совместимый API с вашим ключом |

---

<a id="download"></a>

## Скачать

Скачайте последнюю сборку на странице [GitHub Releases](https://github.com/BradPerbs/acestes-agent/releases/latest) или на [tryacestes.com](https://tryacestes.com). Достаточно, чтобы на компьютере был установлен и авторизован хотя бы один из рантаймов выше: Acestes обнаружит его автоматически.

| Платформа | Файл |
| --- | --- |
| Windows (установщик, автообновления) | `AcestesAgent-Setup-x64.exe` |
| Windows (портативная версия) | `AcestesAgent-x64.exe` |
| macOS (Apple Silicon) | `AcestesAgent-arm64.dmg` |
| macOS (Intel) | `AcestesAgent-x64.dmg` |
| Linux | `AcestesAgent-x86_64.AppImage` |

<details>
<summary>Примечания по первому запуску (неподписанные сборки)</summary>

- **Windows:** при первом запуске появится предупреждение SmartScreen. Нажмите **Подробнее**, затем **Выполнить в любом случае**.
- **macOS:** нажмите правой кнопкой по приложению в папке «Программы» и выберите **Открыть**, либо выполните в терминале:
  ```bash
  xattr -dr com.apple.quarantine "/Applications/Acestes Agent.app"
  ```
- **Linux:** сделайте AppImage исполняемым и запустите:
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

Отправка тега `v*` автоматически собирает и публикует релизы для всех платформ через GitHub Actions. Планы развития см. в [ROADMAP.md](ROADMAP.md).

---

## О названии

Названо в честь **Акеста (Acestes)** из «Энеиды» Вергилия: хозяина, который остается на месте, помнит и бережно хранит все, что ему доверили.

## Лицензия

Acestes Agent является форком CloudTerm 1.4.3 и сохраняет лицензию fair-code: исходный код открыт для чтения, а программу можно свободно использовать и изменять. Подробнее см. в [LICENSE](LICENSE).
