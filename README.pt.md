<p align="center">
  <img src="acestes.png" alt="Acestes Agent" width="1024">
</p>

<h1 align="center">Acestes Agent</h1>

<p align="center">
  <strong>Cada servidor. Cada tela. Um agente de guarda.</strong><br>
  Um workspace desktop com agentes para código, servidores, colaboração multibot, uso de computador e operações de TI.
</p>

<p align="center">
  <a href="README.md">English</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.ru.md">Русский</a> ·
  <strong>Português</strong>
</p>

<p align="center">
  <a href="https://github.com/BradPerbs/acestes-agent/releases/latest"><img src="https://img.shields.io/github/v/release/BradPerbs/acestes-agent?style=for-the-badge&label=release&labelColor=0a0a0a&color=7C3AED&logo=github" alt="Última versão"></a>
  <a href="https://github.com/BradPerbs/acestes-agent/stargazers"><img src="https://img.shields.io/github/stars/BradPerbs/acestes-agent?style=for-the-badge&labelColor=0a0a0a&color=27272a&logo=github" alt="Estrelas no GitHub"></a>
  <a href="https://github.com/BradPerbs/acestes-agent/releases"><img src="https://img.shields.io/github/downloads/BradPerbs/acestes-agent/total?style=for-the-badge&labelColor=0a0a0a&color=27272a" alt="Total de downloads"></a>
  <a href="#download"><img src="https://img.shields.io/badge/Windows%20%7C%20macOS%20%7C%20Linux-Desktop-27272a?style=for-the-badge&labelColor=0a0a0a" alt="Windows, macOS e Linux"></a>
  <a href="https://tryacestes.com"><img src="https://img.shields.io/badge/Website-tryacestes.com-7C3AED?style=for-the-badge&labelColor=0a0a0a" alt="tryacestes.com"></a>
  <a href="https://cloud.tryacestes.com"><img src="https://img.shields.io/badge/Cloud-cloud.tryacestes.com-27272a?style=for-the-badge&labelColor=0a0a0a" alt="Acestes Cloud"></a>
</p>

<p align="center">
  <a href="https://tryacestes.com">Site</a> ·
  <a href="https://cloud.tryacestes.com">Acestes Cloud</a> ·
  <a href="https://github.com/BradPerbs/acestes-agent/releases/latest"><strong>Baixar última versão</strong></a> ·
  <a href="#supported-runtimes">Runtimes</a> ·
  <a href="#build-from-source">Compilar do código-fonte</a>
</p>

<p align="center">
  <img src="docs/preview.png" alt="Interface fosca sem bordas do Acestes Agent 3.5 corrigindo testes com falha: diff inline, chamadas de ferramenta, card de arquivo editado, velocidade, cache e medidor de 5 horas" width="960">
</p>

---

## Desktop e Cloud

- **Acestes Desktop (Grátis, fair-code):** Roda localmente no Windows, macOS e Linux usando as assinaturas de IA, chaves de API ou modelos locais que você já tem, com acesso completo aos seus arquivos, terminais, apps do desktop e frota de computadores.
- **Acestes Cloud ([cloud.tryacestes.com](https://cloud.tryacestes.com)):** Execute o mesmo workspace no navegador com desktops em nuvem persistentes do Spaceyard, modelos de ponta integrados e bots 24/7. Faça login no Desktop para sincronizar modelos, conexões de API personalizadas e uso do plano.

---

## Recursos

- **Chats em grupo multibot:** Coloque agentes especializados na mesma sala, mencione com `@agent` ou `@everyone`, responda a mensagens específicas, deixe os agentes passarem tarefas entre si e mantenha os demais em silêncio automaticamente.
- **Quadro de Tarefas compartilhado e planos:** Acompanhe o trabalho em segundo plano em `Queued`, `Running`, `Needs you` e `Done`. Encadeie etapas dependentes (`create_plan`) para iniciar tarefas seguintes automaticamente, agende execuções únicas com atraso e aprove bloqueios em um clique.
- **Modo polvo e workspaces paralelos:** Envie prompts para agentes especializados a partir da tela inicial em abas de segundo plano, ramifique conversas, delegue tarefas ou execute checagens `fan_out` em toda a sua frota de hosts.
- **Edição de código, prévia ao vivo de apps e painel do Projeto:** Diffs inline com desfazer/checkpoints em um clique, prévias ao vivo embutidas (`localhost`, `*.local` e portas Spaceyard) direto no chat ou acopladas ao lado, além de um painel do Projeto com alterações Git em tempo real e listas de afazeres.
- **Terminais reais e inventário completo de infraestrutura:** Construído sobre o [CloudTerm](https://github.com/BradPerbs/cloudterm) com sessões SSH, SFTP, Telnet e serial, jump hosts, túneis de redirecionamento de portas, proxies, importação do PuTTY/MobaXterm, cofres criptografados, bloqueio via Windows Hello, playbooks reutilizáveis e repositório de arquivos do agente (`{{file:name}}`).
- **Memória persistente e grafos procedurais:** Memória vetorial local (MiniLM via ONNX), histórico pesquisável de conversas e mapas procedurais autoaprimoráveis para apps desktop e sites.
- **Uso nativo de computador e automação de navegador:** Opera aplicativos reais via Windows UI Automation, Acessibilidade do macOS e sobreposições numeradas, combinado com automação Playwright e resolução de captchas na tela.
- **Voz Buddy e anotações ao vivo na tela:** Segure `Ctrl+Alt` (Windows) ou `Ctrl+S` em qualquer lugar para falar com seu agente, com notch ao vivo no topo da tela, marca no cursor, voz local e full-duplex (Whisper, Parakeet, PersonaPlex), resumos falados e marcações visuais (ponteiros, círculos, destaques e setas).
- **188+ conectores selecionados e registro oficial MCP:** Integrações em um clique para Gmail, Slack, Notion, Linear, GitHub, Stripe, Supabase, Cloudflare, Grafana, Postgres, Docker e mais, além de busca ao vivo no registro oficial MCP com ambiente isolado.
- **Gráficos inline e métricas em tempo real:** Renderize 10 tipos de gráfico (`bar`, `line`, `area`, `meter`, `stats`, `donut`, `treemap`, `heatmap`, `uptime`, `timeline`) no chat e acompanhe métricas ao vivo (`watch_metric`) de latência, carga, filas ou logs.
- **Frota e Dispositivos (`run_on_device`):** Conecte seus outros PCs e servidores Windows por Tailscale ou LAN, transfira tarefas (emprestando modelos quando a máquina remota não tem um) e acompanhe em abas espelhadas.
- **Agendamentos, canais, hooks e failover automático:** Jobs por cron, intervalo, webhook ou host offline, controle e aprovações pelo Telegram, Discord, Slack e Matrix, hooks de ciclo de vida pré/pós-ferramenta e um watchdog opcional em segundo plano que recupera travamentos ou quedas e retoma turnos interrompidos com segurança.
- **Qualquer runtime que você já usa:** Claude Code, Claude Desktop, Codex, Cursor, Antigravity, Muse Code, Grok, Kimi, Mistral Vibe, Qwen Code, OpenCode, Pi, agentes ACP, modelos locais, OpenRouter ou Acestes Cloud.

<table>
<tr>
<td width="50%" valign="top">

### Chats em grupo multibot

Coloque agentes especializados em uma só sala. Marque `@agent` ou `@everyone`, responda a qualquer mensagem e deixe os bots repassarem investigações, correções e verificações entre si.

<img src="./docs/screenshots/group-chats.png" alt="Chat em grupo multibot no Acestes mostrando agentes do Release squad colaborando com menções, respostas e repasses" width="100%">

</td>
<td width="50%" valign="top">

### Quadro de Tarefas e planos

Enfileire trabalho em segundo plano, encadeie etapas dependentes, agende execuções futuras ou recorrentes e intervenha com aprovação em um clique apenas quando necessário.

<img src="./docs/screenshots/tasks-board.png" alt="Quadro de Tarefas do Acestes com colunas Queued, Running, Needs you e Done e barra de aprovação rápida" width="100%">

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Modo polvo e tela inicial multiagente

Envie prompts para agentes especializados pela tela inicial ou qualquer nova aba. Cada tarefa roda em segundo plano via SSH, Área de Trabalho Remota ou em toda a frota enquanto você trabalha.

<img src="./docs/screenshots/octopus.png" alt="Tela inicial do Acestes em Modo polvo executando tarefas paralelas de SSH, Área de Trabalho Remota e auditoria de frota" width="100%">

</td>
<td width="50%" valign="top">

### 188+ conectores e registro MCP

Conecte Gmail, Slack, Notion, Linear, GitHub, Cloudflare, Grafana, Supabase e muito mais em segundos, ou pesquise ao vivo no registro oficial MCP com injeção segura de segredos.

<img src="./docs/screenshots/connectors.png" alt="Diretório de Conectores do Acestes mostrando integrações MCP em um clique" width="100%">

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Uso nativo de computador

Lê aplicativos reais do desktop por meio de UI Automation e sobreposições numeradas, clicando e digitando no Visualizador de Eventos, consoles de administração e ferramentas Windows.

<img src="./docs/screenshots/computer-use.png" alt="Acestes controlando o Visualizador de Eventos do Windows com sobreposições numeradas de UI Automation" width="100%">

</td>
<td width="50%" valign="top">

### Voz Buddy e notch no desktop

Segure um atalho para falar de qualquer tela. Um notch ao vivo acompanha o progresso, pede confirmação antes de alterar algo, desenha destaques na tela e lê o resumo em voz alta.

<img src="./docs/screenshots/voice.png" alt="Notch do Acestes pedindo confirmação enquanto gerencia Serviços do Windows" width="100%">

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Frota e Dispositivos

Conecte outros PCs e servidores Windows por Tailscale ou LAN. Repasse tarefas com `run_on_device` e assista ao agente remoto trabalhando em uma aba espelhada.

<img src="./docs/screenshots/devices.png" alt="Página Devices nas configurações do Acestes 3.5.7 mostrando máquinas conectadas via Tailscale" width="100%">

</td>
<td width="50%" valign="top">

### Converse de qualquer lugar

Fale com seus agentes do desktop pelo Telegram, Discord, Slack ou Matrix (além de Teams, WhatsApp, Google Chat e Webhooks no Cloud). Aprove comandos e veja o status pelo celular.

<img src="./docs/screenshots/channels.png" alt="Painel de Canais do Acestes exibindo Telegram, Slack, Discord, Matrix e fluxo de aprovação em um toque" width="100%">

</td>
</tr>
</table>

---

## Sandboxes e Execução de Código Suportados

Além de um **sandbox local reforçado em contêiner Docker** opcional (sistema de arquivos raiz somente leitura, capabilities removidas, isolamento de rede opcional e pastas autorizadas montadas), o Acestes traz integrações nativas para quatro provedores de sandbox:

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
  Desktops Linux e Windows na nuvem com tela deslizante ao vivo, ferramentas nativas de arquivo e prévias HTTPS de portas.<br>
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
  MicroVMs locais isoladas por hardware e VMs do Microsandbox Cloud em um único provedor para executar comandos e código com segurança.<br>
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
  Execução isolada com sua própria chave em mais de 60 linguagens via Judge0 CE/Extra auto-hospedado ou RapidAPI.<br>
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
  Sandboxes WebAssembly/WASIX portáteis sem configuração com pacotes combináveis (Python, EdgeJS, PHP, Bash) via SDK embarcado ou CLI local.<br>
  <a href="https://wasmer.io/">wasmer.io</a>
</td>
</tr>
</table>

---

## Proteções integradas

- **Você define a autonomia:** Escolha **Ask every time**, **Workspace only** ou **Yolo Mode** por agente, tarefa em segundo plano ou agendamento. Comandos perigosos (como `rm -rf`) podem ser bloqueados totalmente.
- **Aprovações transparentes:** Cada comando protegido, edição de arquivo ou ação em servidor aguarda em um card mostrando o comando exato, o host alvo ou o diff inline antes de rodar.
- **Segredos unidirecionais:** Chaves de API, senhas e chaves SSH ficam criptografadas no chaveiro do sistema e são passadas como referências `{{secret:name}}` na hora da execução. Segredos são mascarados de transcrições, títulos e logs.
- **Agentes isolados e hooks de ciclo de vida:** Cada agente mantém sua própria memória, inventário, pastas autorizadas e servidores MCP em ambientes limpos, com hooks personalizados antes/depois de ferramentas e no início/fim de execuções.

---

<a id="supported-runtimes"></a>

## Runtimes suportados

O Acestes controla os agentes de código já instalados e autenticados na sua máquina, reunindo suas ferramentas nativas sob uma única interface e um único fluxo de aprovação. Há suporte a múltiplas contas por runtime com medidores ao vivo de uso de 5 horas e semanal.

| Runtime | Provedor / Origem |
| --- | --- |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/acestes-dark.png"><img src="docs/logos/acestes.png" alt="Acestes Cloud" width="18" height="18"></picture>&nbsp;&nbsp;**Acestes Cloud** | Modelos de ponta gerenciados e conexões BYOK sincronizadas |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/claude-dark.svg"><img src="docs/logos/claude.svg" alt="Claude" width="18" height="18"></picture>&nbsp;&nbsp;**Claude Code** e **Claude Desktop** | Anthropic (suas próprias contas, multiconta) |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/openai-dark.svg"><img src="docs/logos/openai.svg" alt="OpenAI Codex" width="18" height="18"></picture>&nbsp;&nbsp;**Codex** | OpenAI (suas próprias contas, multiconta) |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/cursor-dark.svg"><img src="docs/logos/cursor.svg" alt="Cursor" width="18" height="18"></picture>&nbsp;&nbsp;**Cursor** | Cursor (sua própria conta) |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/antigravity-dark.svg"><img src="docs/logos/antigravity.svg" alt="Antigravity" width="18" height="18"></picture>&nbsp;&nbsp;**Antigravity** | Plano Google AI (multiconta) |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/meta-dark.svg"><img src="docs/logos/meta.svg" alt="Meta Muse Code" width="18" height="18"></picture>&nbsp;&nbsp;**Muse Code** | Meta |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/grok-dark.svg"><img src="docs/logos/grok.svg" alt="Grok" width="18" height="18"></picture>&nbsp;&nbsp;**Grok** | xAI |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/kimi-dark.svg"><img src="docs/logos/kimi.svg" alt="Kimi" width="18" height="18"></picture>&nbsp;&nbsp;**Kimi** | Moonshot |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/mistral-dark.svg"><img src="docs/logos/mistral.svg" alt="Mistral Vibe" width="18" height="18"></picture>&nbsp;&nbsp;**Mistral Vibe** | Mistral |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/qwen-dark.svg"><img src="docs/logos/qwen.svg" alt="Qwen Code" width="18" height="18"></picture>&nbsp;&nbsp;**Qwen Code** | Alibaba |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/opencode-dark.svg"><img src="docs/logos/opencode.svg" alt="OpenCode" width="18" height="18"></picture>&nbsp;&nbsp;**OpenCode** | Código aberto (qualquer provedor configurado) |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/pi-dark.svg"><img src="docs/logos/pi.svg" alt="Pi" width="18" height="18"></picture>&nbsp;&nbsp;**Pi** | Agente minimalista (qualquer provedor configurado) |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/acp-dark.svg"><img src="docs/logos/acp.svg" alt="Agent Client Protocol" width="18" height="18"></picture>&nbsp;&nbsp;**Agentes ACP** | Qualquer agente CLI compatível com Agent Client Protocol |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/ollama-dark.svg"><img src="docs/logos/ollama.svg" alt="Ollama e modelos locais" width="18" height="18"></picture>&nbsp;&nbsp;**Modelos locais** | LM Studio, Ollama, vLLM ou qualquer servidor compatível com OpenAI |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/logos/openrouter-dark.svg"><img src="docs/logos/openrouter.svg" alt="OpenRouter e API personalizada" width="18" height="18"></picture>&nbsp;&nbsp;**OpenAI / OpenRouter / API personalizada** | Chave direta ou qualquer endpoint compatível com OpenAI |

---

<a id="download"></a>

## Download

Baixe a versão mais recente na página [GitHub Releases](https://github.com/BradPerbs/acestes-agent/releases/latest) ou em [tryacestes.com](https://tryacestes.com). Você só precisa de pelo menos um runtime acima instalado e autenticado (ou uma conta Acestes Cloud / API); o Acestes detecta tudo automaticamente.

| Plataforma | Arquivo |
| --- | --- |
| Windows (instalador, atualizações automáticas) | `AcestesAgent-Setup-x64.exe` |
| Windows (portátil) | `AcestesAgent-x64.exe` |
| macOS (Apple Silicon) | `AcestesAgent-arm64.dmg` |
| macOS (Intel) | `AcestesAgent-x64.dmg` |
| Linux | `AcestesAgent-x86_64.AppImage` |

<details>
<summary>Notas da primeira execução (builds sem assinatura)</summary>

- **Windows:** O SmartScreen exibirá um aviso na primeira execução. Clique em **Mais informações** e depois em **Executar assim mesmo**.
- **macOS:** Clique com o botão direito no app em Aplicativos e escolha **Abrir**, ou execute:
  ```bash
  xattr -dr com.apple.quarantine "/Applications/Acestes Agent.app"
  ```
- **Linux:** Torne o AppImage executável e execute-o:
  ```bash
  chmod +x AcestesAgent-x86_64.AppImage
  ./AcestesAgent-x86_64.AppImage
  ```

</details>

---

<a id="build-from-source"></a>

## Compilar do código-fonte

Requer **Node.js 22+**.

```bash
npm install
npm run dev
```

Scripts de empacotamento por plataforma:

```bash
npm run build        # Windows (NSIS + portátil)
npm run build:mac    # macOS (DMG + ZIP)
npm run build:linux  # Linux (AppImage)
```

Fazer push de uma tag `v*` compila e publica todas as plataformas via GitHub Actions. Veja [ROADMAP.md](ROADMAP.md) para notas de arquitetura e próximos passos.

---

## Sobre o nome

Batizado em homenagem a **Acestes**, da *Eneida* de Virgílio: o anfitrião que permanece, lembra e guarda o que você deixa aos seus cuidados.

## Licença

O Acestes Agent é um fork do CloudTerm 1.4.3 e mantém sua licença fair-code: o código-fonte é aberto para leitura, e o software é livre para usar e modificar. Veja [LICENSE](LICENSE).
