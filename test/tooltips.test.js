const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let passed = 0;
let failed = 0;

function check(name, fn) {
    try {
        fn();
        passed += 1;
        console.log(`  ok   ${name}`);
    } catch (error) {
        failed += 1;
        console.log(`  FAIL ${name}\n       ${error.message}`);
    }
}

console.log('tooltips');

check('Tooltip.jsx matches Acestes Cloud borderless matte tooltip style and behavior', () => {
    const tooltip = read('src/renderer/components/ui/Tooltip.jsx');
    assert.match(tooltip, /const GAP = 6;/);
    assert.match(tooltip, /export function TooltipBubble/);
    assert.match(tooltip, /export function useTooltip/);
    assert.match(tooltip, /export function NativeTitleTooltipBridge/);
    assert.match(tooltip, /z-\[10050\]/);
    assert.match(tooltip, /rounded-xl/);
    assert.match(tooltip, /bg-white dark:bg-surface-control/);
    assert.match(tooltip, /ring-1 ring-black\/\[0\.07\] dark:ring-white\/\[0\.09\]/);
    assert.match(tooltip, /max-w-\[min\(280px,calc\(100vw-16px\)\)\]/);
    assert.match(tooltip, /\[overflow-wrap:anywhere\]/);
    assert.match(tooltip, /max-w-\[140px\] truncate/);
    assert.match(tooltip, /pointerType === 'touch'/);
    assert.match(tooltip, /data-tooltip-wrapper="true"/);
    assert.match(tooltip, /patch\.title = undefined/);
    assert.doesNotMatch(tooltip, /rotate-45/);
    assert.doesNotMatch(tooltip, /ARROW_INSET/);
});

check('window roots mount NativeTitleTooltipBridge', () => {
    const appRoot = read('src/renderer/AppRoot.jsx');
    assert.match(appRoot, /<NativeTitleTooltipBridge\s*\/>/);

    const assistantWindow = read('src/renderer/components/assistant/AssistantWindow.jsx');
    assert.match(assistantWindow, /<NativeTitleTooltipBridge\s*\/>/);

    const screenshotView = read('src/renderer/components/ScreenshotView.jsx');
    assert.match(screenshotView, /<NativeTitleTooltipBridge\s*\/>/);
});

check('Chart DataTip, Sheet close, and TitleBar tab tooltips align with Cloud', () => {
    const chart = read('src/renderer/components/ui/Chart.jsx');
    assert.match(chart, /role="tooltip"/);
    assert.match(chart, /rounded-xl[\s\S]*ring-1 ring-black\/\[0\.07\] dark:ring-white\/\[0\.09\]/);

    const sheet = read('src/renderer/components/ui/Sheet.jsx');
    assert.match(sheet, /<Tooltip label="Close" hint="Esc" placement="left">/);

    const titleBar = read('src/renderer/components/TitleBar.jsx');
    assert.match(titleBar, /agentTipProps\.onPointerEnter/);
    assert.doesNotMatch(titleBar, /agentTipProps\.onMouseEnter/);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
