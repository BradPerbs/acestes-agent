import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import sharp from "sharp";

const execFileAsync = promisify(execFile);
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = join(root, "..");

const WIDTH = 1200;
const HEIGHT = 630;
const SCALE = 2;

const BRAND_PATHS = {
  windows:
    "M0,0H11.377V11.372H0ZM12.623,0H24V11.372H12.623ZM0,12.623H11.377V24H0Zm12.623,0H24V24H12.623",
  apple:
    "M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701",
  linux:
    "M12.504 0c-.155 0-.315.008-.48.021-4.226.333-3.105 4.807-3.17 6.298-.076 1.092-.3 1.953-1.05 3.02-.885 1.051-2.127 2.75-2.716 4.521-.278.832-.41 1.684-.287 2.489a.424.424 0 00-.11.135c-.26.268-.45.6-.663.839-.199.199-.485.267-.797.4-.313.136-.658.269-.864.68-.09.189-.136.394-.132.602 0 .199.027.4.055.536.058.399.116.728.04.97-.249.68-.28 1.145-.106 1.484.174.334.535.47.94.601.81.2 1.91.135 2.774.6.926.466 1.866.67 2.616.47.526-.116.97-.464 1.208-.946.587-.003 1.23-.269 2.26-.334.699-.058 1.574.267 2.577.2.025.134.063.198.114.333l.003.003c.391.778 1.113 1.132 1.884 1.071.771-.06 1.592-.536 2.257-1.306.631-.765 1.683-1.084 2.378-1.503.348-.199.629-.469.649-.853.023-.4-.2-.811-.714-1.376v-.097l-.003-.003c-.17-.2-.25-.535-.338-.926-.085-.401-.182-.786-.492-1.046h-.003c-.059-.054-.123-.067-.188-.135a.357.357 0 00-.19-.064c.431-1.278.264-2.55-.173-3.694-.533-1.41-1.465-2.638-2.175-3.483-.796-1.005-1.576-1.957-1.56-3.368.026-2.152.236-6.133-3.544-6.139z",
  grok: "M9.27 15.29l7.978-5.897c.391-.29.95-.177 1.137.272.98 2.369.542 5.215-1.41 7.169-1.951 1.954-4.667 2.382-7.149 1.406l-2.711 1.257c3.889 2.661 8.611 2.003 11.562-.953 2.341-2.344 3.066-5.539 2.388-8.42l.006.007c-.983-4.232.242-5.924 2.75-9.383.06-.082.12-.164.179-.248l-3.301 3.305v-.01L9.267 15.292M7.623 16.723c-2.792-2.67-2.31-6.801.071-9.184 1.761-1.763 4.647-2.483 7.166-1.425l2.705-1.25a7.808 7.808 0 00-1.829-1A8.975 8.975 0 005.984 5.83c-2.533 2.536-3.33 6.436-1.962 9.764 1.022 2.487-.653 4.246-2.34 6.022-.599.63-1.199 1.259-1.682 1.925l7.62-6.815",
  claude:
    "m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z",
  openai:
    "M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z",
  gemini:
    "M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81",
};

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);

  for (const bin of candidates) {
    if (existsSync(bin)) return bin;
  }
  throw new Error("Could not find Chrome/Edge binary. Set CHROME_PATH to override.");
}

function brandSvg(name, size, color = "currentColor") {
  const fillRule = name === "grok" ? ' fill-rule="evenodd"' : "";
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${color}" style="display:inline-block;flex-shrink:0;vertical-align:middle;"><path d="${BRAND_PATHS[name]}"${fillRule}/></svg>`;
}

function cloudIconSvg(size, color = "currentColor") {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block;flex-shrink:0;vertical-align:middle;"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>`;
}

async function toDataUri(filePath, mime) {
  const buf = await readFile(filePath);
  return `data:${mime};base64,${buf.toString("base64")}`;
}

async function fetchFontDataUri(url, mime) {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return `data:${mime};base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

async function loadAssets() {
  const [markUri, wordmarkUri, previewUri, interUri, monoUri, gilroyMediumUri] = await Promise.all([
    toDataUri(join(root, "public", "brand", "mark.png"), "image/png"),
    toDataUri(join(root, "public", "brand", "wordmark.png"), "image/png"),
    toDataUri(join(repoRoot, "docs", "preview.png"), "image/png"),
    toDataUri(
      join(root, "node_modules", "@fontsource-variable", "inter", "files", "inter-latin-wght-normal.woff2"),
      "font/woff2",
    ),
    toDataUri(
      join(root, "node_modules", "@fontsource-variable", "geist-mono", "files", "geist-mono-latin-wght-normal.woff2"),
      "font/woff2",
    ),
    fetchFontDataUri("https://fonts.cdnfonts.com/s/16219/Gilroy-Medium.woff", "font/woff"),
  ]);

  return { markUri, wordmarkUri, previewUri, interUri, monoUri, gilroyMediumUri };
}

function buildModelsRow(extraPill) {
  const sep = `<span class="sep">·</span>`;
  return `
    <div class="meta-row">
      <div class="models-group">
        <span class="model-item">${brandSvg("grok", 15, "#f5f4f1")}<span>Grok</span></span>
        ${sep}
        <span class="model-item">${brandSvg("claude", 15, "#d97757")}<span>Claude</span></span>
        ${sep}
        <span class="model-item">${brandSvg("openai", 15, "#f5f4f1")}<span>Codex</span></span>
        ${sep}
        <span class="model-item">${brandSvg("gemini", 15, "#7aa7ff")}<span>Gemini</span></span>
      </div>
      <span class="pipe"></span>
      <span class="meta-note">${extraPill}</span>
    </div>
  `;
}

function buildDesktopPreviewWindow(previewUri) {
  return `
    <div class="stage-wrap">
      <div class="window-shell">
        <img class="window-img" src="${previewUri}" alt="" />
        <div class="window-bottom-fade"></div>
      </div>
    </div>
  `;
}

function buildCloudPreviewWindow() {
  return `
    <div class="stage-wrap">
      <div class="window-shell cloud-shell">
        <!-- Safari chrome -->
        <div class="safari-bar">
          <div class="traffic">
            <span class="dot red"></span>
            <span class="dot amber"></span>
            <span class="dot green"></span>
          </div>
          <div class="safari-url">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#8e8e93" stroke-width="2.2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
            <span>cloud.tryacestes.com</span>
          </div>
          <div class="safari-status">
            <span class="live-dot"></span>
            <span>Cloud computer online</span>
          </div>
        </div>

        <!-- Acestes Cloud split workspace -->
        <div class="cloud-body">
          <!-- Left Bots column -->
          <div class="cloud-sidebar">
            <div class="cloud-side-hdr">Bots</div>
            <div class="bot-row active">
              <div class="bot-orb violet"><span></span><span></span></div>
              <div class="bot-meta">
                <div class="bot-name">App Builder</div>
                <div class="bot-sub">Live on port 5173...</div>
              </div>
              <div class="bot-time">16:14</div>
            </div>
            <div class="bot-row">
              <div class="bot-orb emerald"><span></span><span></span></div>
              <div class="bot-meta">
                <div class="bot-name">Night Watch</div>
                <div class="bot-sub">All 4 hosts healthy</div>
              </div>
              <div class="bot-time">15:00</div>
            </div>
            <div class="bot-row">
              <div class="bot-orb blue"><span></span><span></span></div>
              <div class="bot-meta">
                <div class="bot-name">Release Squad</div>
                <div class="bot-sub">Staging checks passed</div>
              </div>
              <div class="bot-time">13:42</div>
            </div>
          </div>

          <!-- Center Chat column -->
          <div class="cloud-chat">
            <div class="chat-top">
              <div class="chat-avatar violet-lg"><span></span><span></span></div>
              <div class="chat-pill-name">App Builder</div>
              <div class="chat-computer-pill"><span class="live-dot"></span>Computer</div>
            </div>
            <div class="chat-bubble user">
              Build a live status page for our API endpoints, start the dev server and expose the preview.
            </div>
            <div class="chat-bubble bot">
              <strong>Live on port 5173.</strong> All 5 endpoints are healthy and refreshing every 30s. Open the live preview on the right or share the HTTPS link.
            </div>
            <div class="chat-meta-line">
              <span class="ok-dot"></span>
              <span>Exposed port 5173</span>
              <span class="mono-dim">· 3 tool calls</span>
            </div>
          </div>

          <!-- Right Preview + Routines column -->
          <div class="cloud-right">
            <div class="right-tabs">
              <span class="rtab active">Preview</span>
              <span class="rtab">Files</span>
              <span class="rtab">Desktop</span>
            </div>
            <div class="preview-card">
              <div class="preview-url-bar">
                <span class="live-dot"></span>
                <span class="mono-url">https://status-5173.spaceyard.app</span>
              </div>
              <div class="status-grid">
                <div class="st-row"><span>api.tryacestes.com</span><span class="st-ok">99.99% · 24ms</span></div>
                <div class="st-row"><span>cloud.tryacestes.com</span><span class="st-ok">100.0% · 18ms</span></div>
                <div class="st-row"><span>edge-worker-eu</span><span class="st-ok">99.98% · 31ms</span></div>
                <div class="st-row"><span>sandbox-runner</span><span class="st-ok">Online · 2vCPU</span></div>
              </div>
            </div>
            <div class="routines-strip">
              <span class="routine-pill"><span class="live-dot"></span>24/7 Telegram alerts</span>
              <span class="routine-pill"><span class="live-dot"></span>Hourly health check</span>
            </div>
          </div>
        </div>
        <div class="window-bottom-fade"></div>
      </div>
    </div>
  `;
}

function renderCardHtml(spec, assets) {
  const fontFaceGilroy = assets.gilroyMediumUri
    ? `@font-face { font-family: "Gilroy"; font-weight: 500; font-style: normal; src: url("${assets.gilroyMediumUri}") format("woff"); }`
    : "";

  const displayFont = spec.zh
    ? `"Inter Variable", "Microsoft YaHei UI", "PingFang SC", "Noto Sans SC", sans-serif`
    : `"Gilroy", "Inter Variable", system-ui, sans-serif`;

  const bodyFont = spec.zh
    ? `"Inter Variable", "Microsoft YaHei UI", "PingFang SC", "Noto Sans SC", sans-serif`
    : `"Inter Variable", system-ui, sans-serif`;

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  ${fontFaceGilroy}
  @font-face {
    font-family: "Inter Variable";
    font-weight: 100 900;
    font-style: normal;
    src: url("${assets.interUri}") format("woff2");
  }
  @font-face {
    font-family: "Geist Mono Variable";
    font-weight: 100 900;
    font-style: normal;
    src: url("${assets.monoUri}") format("woff2");
  }

  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${WIDTH}px;
    height: ${HEIGHT}px;
    overflow: hidden;
    background: #131315;
    color: #f5f4f1;
    font-family: ${bodyFont};
    -webkit-font-smoothing: antialiased;
    text-rendering: geometricPrecision;
  }

  .canvas {
    position: relative;
    width: ${WIDTH}px;
    height: ${HEIGHT}px;
    background: #131315;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  /* Overhead volumetric studio light beam matching StudioLamp.astro */
  .studio-cone {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background:
      radial-gradient(ellipse 46% 62% at 50% -10%, rgba(245, 244, 241, 0.14) 0%, rgba(225, 224, 232, 0.055) 40%, transparent 74%),
      radial-gradient(ellipse 64% 50% at 50% 6%, rgba(167, 139, 250, 0.055) 0%, transparent 70%);
  }
  .studio-core {
    position: absolute;
    top: -18px;
    left: 50%;
    transform: translateX(-50%);
    width: 520px;
    height: 190px;
    pointer-events: none;
    background: radial-gradient(closest-side, rgba(255, 253, 250, 0.16), rgba(245, 244, 241, 0.04) 48%, transparent 80%);
    filter: blur(18px);
  }
  .studio-slit {
    position: absolute;
    top: -12px;
    left: 50%;
    transform: translateX(-50%);
    width: 300px;
    height: 22px;
    pointer-events: none;
    background: radial-gradient(closest-side, rgba(255, 255, 255, 0.16), transparent 82%);
    filter: blur(8px);
  }

  /* Fine matte tactile film grain */
  .grain {
    position: absolute;
    inset: 0;
    pointer-events: none;
    opacity: 0.05;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 1.35 0 0 0 -0.42'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
    background-size: 180px 180px;
  }

  /* Top header strip */
  .topbar {
    position: relative;
    z-index: 10;
    width: 100%;
    padding: 30px 56px 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 11px;
  }
  .brand-mark {
    display: inline-block;
    height: 27px;
    width: 23.4px;
    background-color: #f5f4f1;
    -webkit-mask: url("${assets.markUri}") center / contain no-repeat;
    mask: url("${assets.markUri}") center / contain no-repeat;
  }
  .brand-wordmark {
    display: inline-block;
    height: 21px;
    width: 81px;
    transform: translateY(1px);
    background-color: #f5f4f1;
    -webkit-mask: url("${assets.wordmarkUri}") center / contain no-repeat;
    mask: url("${assets.wordmarkUri}") center / contain no-repeat;
  }

  .platform-pill {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    padding: 7px 16px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.068);
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.12);
    font-size: 13px;
    font-weight: 500;
    color: #e4e4e7;
    letter-spacing: -0.01em;
  }
  .platform-pill .p-item {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: #f5f4f1;
  }
  .platform-pill .p-dot {
    color: #71717a;
  }

  /* Centered hero copy */
  .hero {
    position: relative;
    z-index: 10;
    margin-top: 20px;
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 0 48px;
  }

  .headline {
    font-family: ${displayFont};
    font-size: ${spec.headlineSize || 58}px;
    font-weight: ${spec.zh ? 600 : 500};
    line-height: ${spec.zh ? 1.14 : 1.04};
    letter-spacing: ${spec.zh ? "-0.025em" : "-0.04em"};
    font-kerning: none;
  }
  .headline .line-1 {
    display: block;
    color: #f5f4f1;
  }
  .headline .line-2 {
    display: block;
    color: rgba(161, 161, 170, 0.88);
  }

  .meta-row {
    margin-top: 18px;
    display: inline-flex;
    align-items: center;
    gap: 14px;
    font-size: 15.5px;
    font-weight: 500;
    color: #a1a1aa;
    letter-spacing: -0.01em;
  }
  .models-group {
    display: inline-flex;
    align-items: center;
    gap: 9px;
  }
  .model-item {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: #f5f4f1;
  }
  .sep {
    color: #71717a;
  }
  .pipe {
    width: 1px;
    height: 14px;
    background: rgba(255, 255, 255, 0.14);
  }
  .meta-note {
    color: #a1a1aa;
    font-weight: 450;
  }
  .meta-note strong {
    color: #f5f4f1;
    font-weight: 550;
  }
  .meta-mono {
    font-family: "Geist Mono Variable", monospace;
    font-size: 14px;
    color: #d4d4d8;
  }

  /* Rising borderless matte product window */
  .stage-wrap {
    position: relative;
    z-index: 10;
    margin-top: auto;
    width: 1024px;
    height: 328px;
    padding-top: 4px;
  }

  .window-shell {
    position: relative;
    width: 100%;
    height: 100%;
    border-radius: 18px 18px 0 0;
    overflow: hidden;
    background: #141416;
    box-shadow:
      0 0 0 1px rgba(255, 255, 255, 0.12),
      inset 0 1px 0 rgba(255, 252, 250, 0.30),
      0 -18px 60px -12px rgba(245, 244, 241, 0.11),
      0 28px 80px -10px rgba(0, 0, 0, 0.92);
  }

  .window-img {
    width: 100%;
    height: auto;
    display: block;
    object-fit: cover;
    object-position: top center;
  }

  .window-bottom-fade {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: linear-gradient(to top, rgba(19, 19, 21, 0.62) 0%, rgba(19, 19, 21, 0.16) 14%, transparent 32%);
    box-shadow: inset 0 1px 0 rgba(255, 252, 250, 0.24), inset 0 0 0 1px rgba(255, 255, 255, 0.10);
    border-radius: 18px 18px 0 0;
  }

  /* Acestes Cloud Safari workspace styles */
  .cloud-shell {
    display: flex;
    flex-direction: column;
    background: #0e0e10;
  }
  .safari-bar {
    height: 38px;
    padding: 0 16px;
    background: #18181b;
    border-bottom: 1px solid rgba(255, 255, 255, 0.07);
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .traffic { display: flex; gap: 7px; align-items: center; width: 170px; }
  .dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; }
  .dot.red { background: #ff5f57; }
  .dot.amber { background: #febc2e; }
  .dot.green { background: #28c840; }

  .safari-url {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 28px;
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.055);
    font-size: 12px;
    color: #d4d4d8;
    font-weight: 500;
  }
  .safari-status {
    width: 170px;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 6px;
    font-size: 11.5px;
    color: #a1a1aa;
  }
  .live-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #34d399;
    box-shadow: 0 0 0 3px rgba(52, 211, 153, 0.18);
    display: inline-block;
    flex-shrink: 0;
  }

  .cloud-body {
    flex: 1;
    display: grid;
    grid-template-columns: 228px 1fr 312px;
    background: #0c0c0e;
  }
  .cloud-sidebar {
    padding: 14px 12px;
    border-right: 1px solid rgba(255, 255, 255, 0.065);
    background: #121214;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .cloud-side-hdr {
    font-size: 12.5px;
    font-weight: 600;
    color: #f5f4f1;
    padding: 2px 8px 6px;
  }
  .bot-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 9px 10px;
    border-radius: 12px;
  }
  .bot-row.active {
    background: rgba(255, 255, 255, 0.075);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
  }
  .bot-orb {
    width: 28px;
    height: 28px;
    border-radius: 9px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    flex-shrink: 0;
  }
  .bot-orb span, .chat-avatar span {
    width: 3px;
    height: 6px;
    border-radius: 99px;
    background: rgba(17, 17, 19, 0.85);
    display: block;
  }
  .bot-orb.violet { background: linear-gradient(145deg, #c084fc, #7c3aed); }
  .bot-orb.emerald { background: linear-gradient(145deg, #34d399, #059669); }
  .bot-orb.blue { background: linear-gradient(145deg, #38bdf8, #2563eb); }
  .bot-meta { flex: 1; min-width: 0; }
  .bot-name { font-size: 12px; font-weight: 600; color: #f5f4f1; }
  .bot-sub { font-size: 11px; color: #8e8e93; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .bot-time { font-size: 10px; color: #71717a; }

  .cloud-chat {
    padding: 16px 20px;
    border-right: 1px solid rgba(255, 255, 255, 0.065);
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .chat-top {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .chat-avatar {
    width: 30px;
    height: 30px;
    border-radius: 10px;
    background: linear-gradient(145deg, #c084fc, #7c3aed);
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    box-shadow: 0 6px 18px rgba(124, 58, 237, 0.35);
  }
  .chat-pill-name {
    font-size: 13px;
    font-weight: 600;
    color: #f5f4f1;
  }
  .chat-computer-pill {
    margin-left: auto;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.07);
    font-size: 11px;
    font-weight: 500;
    color: #e4e4e7;
  }
  .chat-bubble {
    font-size: 12.5px;
    line-height: 1.5;
    padding: 11px 14px;
    border-radius: 14px;
  }
  .chat-bubble.user {
    align-self: flex-end;
    max-width: 86%;
    background: #f5f4f1;
    color: #111113;
    font-weight: 500;
  }
  .chat-bubble.bot {
    background: #1c1c1e;
    color: #d4d4d8;
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.07);
  }
  .chat-bubble.bot strong { color: #f5f4f1; font-weight: 600; }
  .chat-meta-line {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    font-size: 11.5px;
    color: #a1a1aa;
  }
  .ok-dot { width: 7px; height: 7px; border-radius: 50%; background: #34d399; }
  .mono-dim { font-family: "Geist Mono Variable", monospace; color: #71717a; }

  .cloud-right {
    padding: 14px 16px;
    background: #101012;
    display: flex;
    flex-direction: column;
    gap: 11px;
  }
  .right-tabs {
    display: flex;
    gap: 6px;
  }
  .rtab {
    font-size: 11.5px;
    font-weight: 500;
    color: #8e8e93;
    padding: 4px 10px;
    border-radius: 999px;
  }
  .rtab.active {
    background: rgba(255, 255, 255, 0.09);
    color: #f5f4f1;
  }
  .preview-card {
    border-radius: 12px;
    background: #18181b;
    padding: 11px 12px;
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.07), inset 0 1px 0 rgba(255, 255, 255, 0.08);
    display: flex;
    flex-direction: column;
    gap: 9px;
  }
  .preview-url-bar {
    display: flex;
    align-items: center;
    gap: 7px;
    padding-bottom: 8px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.065);
  }
  .mono-url {
    font-family: "Geist Mono Variable", monospace;
    font-size: 11px;
    color: #d4d4d8;
  }
  .status-grid {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .st-row {
    display: flex;
    justify-content: space-between;
    font-size: 11px;
    color: #a1a1aa;
    font-family: "Geist Mono Variable", monospace;
  }
  .st-ok { color: #34d399; }
  .routines-strip {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }
  .routine-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 10px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.055);
    font-size: 10.5px;
    color: #d4d4d8;
  }
</style>
</head>
<body>
  <div class="canvas">
    <div class="studio-cone"></div>
    <div class="studio-core"></div>
    <div class="studio-slit"></div>
    <div class="grain"></div>

    <div class="topbar">
      <div class="brand">
        <span class="brand-mark"></span>
        <span class="brand-wordmark"></span>
      </div>
      <div class="platform-pill">
        ${spec.pillHtml}
      </div>
    </div>

    <div class="hero">
      <h1 class="headline">
        <span class="line-1">${spec.line1}</span>
        <span class="line-2">${spec.line2}</span>
      </h1>
      ${spec.metaHtml}
    </div>

    ${spec.stageHtml}
  </div>
</body>
</html>`;
}

async function renderPng(browserBin, html, outPath, tmpDir, name) {
  const htmlPath = join(tmpDir, `${name}.html`);
  const rawPngPath = join(tmpDir, `${name}-2x.png`);
  await writeFile(htmlPath, html, "utf8");

  const args = [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--hide-scrollbars",
    "--run-all-compositor-stages-before-draw",
    "--virtual-time-budget=2500",
    `--window-size=${WIDTH},${HEIGHT}`,
    `--force-device-scale-factor=${SCALE}`,
    `--screenshot=${rawPngPath}`,
    pathToFileURL(htmlPath).toString(),
  ];

  await execFileAsync(browserBin, args, { windowsHide: true });

  await sharp(rawPngPath)
    .resize(WIDTH, HEIGHT, { kernel: sharp.kernel.lanczos3 })
    .png({ compressionLevel: 9, palette: false })
    .toFile(outPath);

  const info = await sharp(outPath).metadata();
  console.log(`Generated ${outPath} (${info.width}x${info.height})`);
}

const browserBin = findBrowser();
const assets = await loadAssets();
const tmpDir = await mkdtemp(join(tmpdir(), "acestes-og-"));

try {
  const osAndCloudPill = `
    <span class="p-item">${brandSvg("windows", 12, "#f5f4f1")}<span>Windows</span></span>
    <span class="p-dot">·</span>
    <span class="p-item">${brandSvg("apple", 13, "#f5f4f1")}<span>macOS</span></span>
    <span class="p-dot">·</span>
    <span class="p-item">${brandSvg("linux", 13, "#f5f4f1")}<span>Linux</span></span>
    <span class="p-dot">·</span>
    <span class="p-item">${cloudIconSvg(13, "#f5f4f1")}<span>Cloud</span></span>
  `;

  const osAndCloudPillZh = `
    <span class="p-item">${brandSvg("windows", 12, "#f5f4f1")}<span>Windows</span></span>
    <span class="p-dot">·</span>
    <span class="p-item">${brandSvg("apple", 13, "#f5f4f1")}<span>macOS</span></span>
    <span class="p-dot">·</span>
    <span class="p-item">${brandSvg("linux", 13, "#f5f4f1")}<span>Linux</span></span>
    <span class="p-dot">·</span>
    <span class="p-item">${cloudIconSvg(13, "#f5f4f1")}<span>云端版</span></span>
  `;

  const desktopPill = `
    <span class="p-item">${brandSvg("windows", 12, "#f5f4f1")}<span>Windows</span></span>
    <span class="p-dot">·</span>
    <span class="p-item">${brandSvg("apple", 13, "#f5f4f1")}<span>macOS</span></span>
    <span class="p-dot">·</span>
    <span class="p-item">${brandSvg("linux", 13, "#f5f4f1")}<span>Linux</span></span>
    <span class="p-dot">·</span>
    <span class="p-item"><span>Free forever</span></span>
  `;

  const cloudPill = `
    <span class="live-dot"></span>
    <span class="p-item"><span>Acestes Cloud</span></span>
    <span class="p-dot">·</span>
    <span class="p-item"><span>7-day free trial</span></span>
  `;

  const cards = [
    {
      name: "og-image",
      outPath: join(root, "public", "og-image.png"),
      zh: false,
      headlineSize: 58,
      pillHtml: osAndCloudPill,
      line1: "Your personal AI bots.",
      line2: "Always working for you.",
      metaHtml: buildModelsRow(`<strong>Free Desktop</strong> · Cloud 7-day trial · <span class="meta-mono">tryacestes.com</span>`),
      stageHtml: buildDesktopPreviewWindow(assets.previewUri),
    },
    {
      name: "og-zh",
      outPath: join(root, "public", "og-zh.png"),
      zh: true,
      headlineSize: 52,
      pillHtml: osAndCloudPillZh,
      line1: "你的专属 AI 机器人，",
      line2: "全天候为你干活。",
      metaHtml: buildModelsRow(`<strong>桌面端免费</strong> · 云端 7 天试用 · <span class="meta-mono">tryacestes.com/zh</span>`),
      stageHtml: buildDesktopPreviewWindow(assets.previewUri),
    },
    {
      name: "og-desktop",
      outPath: join(root, "public", "og-desktop.png"),
      zh: false,
      headlineSize: 56,
      pillHtml: desktopPill,
      line1: "Acestes Desktop.",
      line2: "Full local control, on your own models.",
      metaHtml: buildModelsRow(`<strong>Open source</strong> · Fair-code · <span class="meta-mono">tryacestes.com/desktop</span>`),
      stageHtml: buildDesktopPreviewWindow(assets.previewUri),
    },
    {
      name: "og-cloud",
      outPath: join(root, "public", "og-cloud.png"),
      zh: false,
      headlineSize: 56,
      pillHtml: cloudPill,
      line1: "Acestes Cloud.",
      line2: "Your personal AI bots in any browser.",
      metaHtml: `
        <div class="meta-row">
          <span class="meta-note"><strong>Hosted cloud computers</strong> · Live HTTPS previews · Frontier models included</span>
          <span class="pipe"></span>
          <span class="meta-mono">cloud.tryacestes.com</span>
        </div>
      `,
      stageHtml: buildCloudPreviewWindow(),
    },
  ];

  for (const spec of cards) {
    const html = renderCardHtml(spec, assets);
    await renderPng(browserBin, html, spec.outPath, tmpDir, spec.name);
  }
} finally {
  await rm(tmpDir, { recursive: true, force: true });
}
