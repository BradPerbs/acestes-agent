<p align="center">
  <img src="acestes.png" alt="Acestes Agent" width="1024">
</p>

<h1 align="center">Acestes Agent</h1>

<p align="center">
  <strong>Cada servidor. Cada tela. Um agente de guarda.</strong><br>
  Um workspace desktop com agentes para código, servidores, uso de computador e operações de TI.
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
</p>

<p align="center">
  <a href="https://tryacestes.com">Site</a> ·
  <a href="https://github.com/BradPerbs/acestes-agent/releases/latest"><strong>Baixar última versão</strong></a> ·
  <a href="#supported-runtimes">Runtimes</a> ·
  <a href="#build-from-source">Compilar do código-fonte</a>
</p>

<p align="center">
  <img src="docs/preview.png" alt="Acestes Agent corrigindo uma suíte de testes com falha: diff inline, chamadas de ferramenta, card de arquivo editado, velocidade, cache e medidores de uso" width="960">
</p>

---

## Recursos

- Memória persistente, histórico pesquisável de conversas e mapas procedurais para aplicativos e sites
- Terminais reais SSH/SFTP/serial (construídos sobre o [CloudTerm](https://github.com/BradPerbs/cloudterm)) além de edição local de código com diffs inline e desfazer em um clique
- Uso nativo de computador (Computer Use) no desktop via UI Automation e visão
- Workspaces multiagente com Modo polvo (Octopus mode) para enviar prompts paralelos a agentes especializados
- Frota e dispositivos (Fleet & Devices) via Tailscale ou LAN (`run_on_device`), além de sandboxes em nuvem [Spaceyard](https://spaceyard.dev/) com telas deslizantes ao vivo
- Agendamentos (cron, webhooks, gatilhos de host offline), canais Telegram/Discord/Slack/Matrix e voz Buddy com atalho push-to-talk
- Qualquer runtime que você já usa (Claude Code, Codex, Cursor, Antigravity, modelos locais e muito mais)

<table>
<tr>
<td width="50%" valign="top">

### Modo polvo e tela inicial multiagente

Envie prompts para agentes especializados a partir da tela inicial ou de qualquer nova aba. Cada um roda em sua própria aba em segundo plano via SSH, Área de Trabalho Remota ou em toda a sua frota enquanto você continua trabalhando.

<img src="./docs/screenshots/octopus.png" alt="Tela inicial do Acestes em Modo polvo executando tarefas paralelas de SSH, Área de Trabalho Remota e auditoria de frota com três agentes" width="100%">

</td>
<td width="50%" valign="top">

### Código, diffs e terminais ao vivo

As edições mostram diffs inline com desfazer em um clique, os comandos rodam em terminais reais, e a velocidade em tempo real, taxa de cache e medidores do plano ficam direto na janela.

<img src="./docs/screenshots/workspace.png" alt="Conversa no Acestes exibindo diff inline de código, card Edited 1 file, velocidade, cache e medidor de uso" width="100%">

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Uso nativo de computador

Lê aplicativos reais do desktop por meio de UI Automation e sobreposições numeradas, clicando e digitando no Visualizador de Eventos, consoles de administração e ferramentas clássicas do Windows.

<img src="./docs/screenshots/computer-use.png" alt="Acestes controlando o Visualizador de Eventos do Windows com sobreposições numeradas de UI Automation" width="100%">

</td>
<td width="50%" valign="top">

### Voz e barra superior no desktop

Segure um atalho para falar de qualquer tela. Uma barra dinâmica no topo acompanha o progresso, pede confirmação antes de fazer alterações e fala o resumo do resultado.

<img src="./docs/screenshots/voice.png" alt="Barra superior do Acestes pedindo confirmação ao gerenciar Serviços do Windows" width="100%">

</td>
</tr>
<tr>
<td width="50%" valign="top">

### Frota e dispositivos

Conecte seus outros PCs e servidores Windows por Tailscale ou LAN. Delegue tarefas com `run_on_device` e acompanhe o agente remoto trabalhando em uma aba espelhada.

<img src="./docs/screenshots/devices.png" alt="Página Devices nas Configurações do Acestes exibindo máquinas conectadas via Tailscale" width="100%">

</td>
<td width="50%" valign="top">

### Converse de qualquer lugar

Acesse seus agentes do desktop pelo Telegram, Discord, Slack ou Matrix. Aprove comandos, troque de modelo ou nível de esforço e verifique o status direto do celular.

<img src="./docs/screenshots/channels.png" alt="Bot do Acestes no Telegram exibindo aprovação de comando e controles de /status no celular" width="100%">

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
  O Acestes tem suporte nativo ao <a href="https://spaceyard.dev/"><strong>Spaceyard AI Sandboxes</strong></a>.<br>
  Inicie um desktop em nuvem Linux ou Windows direto do chat e deixe o agente trabalhar lá em vez da sua própria máquina, com tela ao vivo para acompanhar ou assumir o controle.<br>
  <a href="https://spaceyard.dev/">spaceyard.dev</a>
</p>

---

## Proteções integradas

- **Você define a autonomia:** escolha **Todas as ações**, **Só o projeto** ou **Modo Yolo** por agente. Comandos perigosos (como `rm -rf`) podem ser bloqueados diretamente.
- **Aprovações transparentes:** todo comando ou edição controlada aguarda em um card exibindo o comando exato ou diff antes de executar.
- **Segredos unidirecionais:** chaves de API, senhas e chaves SSH ficam criptografadas no chaveiro do sistema operacional e passam como referências `{{secret:name}}` na hora da execução. Segredos nunca entram em transcrições ou logs.
- **Agentes isolados:** cada agente tem sua própria memória, inventário, pastas concedidas e servidores MCP. Um agente não alcança o workspace de outro.

---

<a id="supported-runtimes"></a>

## Runtimes suportados

O Acestes controla os agentes de código já instalados e autenticados na sua máquina, mantendo suas ferramentas nativas sob uma única interface e um único fluxo de aprovação. Suporta várias contas por runtime, com medidores ao vivo de limite de 5 horas e semanal.

| Runtime | Provedor / Origem |
| --- | --- |
| **Claude Code** e **Claude Desktop** | Anthropic (suas próprias contas) |
| **Codex** | OpenAI (suas próprias contas) |
| **Cursor** | Cursor (sua própria conta) |
| **Antigravity** | Plano Google AI (múltiplas contas) |
| **Muse Code** | Meta |
| **Grok** | xAI |
| **Kimi** | Moonshot |
| **Mistral Vibe** | Mistral |
| **Qwen Code** | Alibaba |
| **OpenCode** | Código aberto (qualquer provedor configurado) |
| **Pi** | Agente minimalista (qualquer provedor configurado) |
| **Modelos locais** | LM Studio, Ollama, vLLM ou qualquer servidor compatível com OpenAI |
| **OpenRouter / API personalizada** | Qualquer API no formato OpenAI com sua chave |

---

<a id="download"></a>

## Download

Baixe a versão mais recente na página de [GitHub Releases](https://github.com/BradPerbs/acestes-agent/releases/latest) ou em [tryacestes.com](https://tryacestes.com). Você só precisa ter pelo menos um dos runtimes acima instalado e autenticado; o Acestes detecta automaticamente.

| Plataforma | Arquivo |
| --- | --- |
| Windows (instalador, atualizações automáticas) | `AcestesAgent-Setup-x64.exe` |
| Windows (portátil) | `AcestesAgent-x64.exe` |
| macOS (Apple Silicon) | `AcestesAgent-arm64.dmg` |
| macOS (Intel) | `AcestesAgent-x64.dmg` |
| Linux | `AcestesAgent-x86_64.AppImage` |

<details>
<summary>Notas da primeira execução (builds sem assinatura)</summary>

- **Windows:** o SmartScreen exibirá um aviso na primeira abertura. Clique em **Mais informações** e depois em **Executar assim mesmo**.
- **macOS:** clique com o botão direito no app em Aplicativos e escolha **Abrir**, ou execute:
  ```bash
  xattr -dr com.apple.quarantine "/Applications/Acestes Agent.app"
  ```
- **Linux:** dê permissão de execução ao AppImage e execute-o:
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

Enviar uma tag `v*` compila e publica todas as plataformas via GitHub Actions. Veja [ROADMAP.md](ROADMAP.md) para os próximos recursos.

---

## Sobre o nome

Batizado em homenagem a **Acestes**, da *Eneida* de Virgílio: o anfitrião que permanece, lembra e guarda com cuidado tudo o que você deixa sob sua proteção.

## Licença

O Acestes Agent é um fork do CloudTerm 1.4.3 e mantém sua licença fair-code: o código-fonte é aberto para leitura e o software é gratuito para usar e modificar. Veja [LICENSE](LICENSE).
