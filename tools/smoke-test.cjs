const { chromium } = require('playwright');

(async () => {
  let browser;
  let exitCode = 0;
  const errors = [];
  const watch = page => {
    page.on('pageerror', error => errors.push('pageerror: ' + error.message));
    page.on('console', message => {
      if (message.type() === 'error' && !message.text().includes('paraguay_reference_pack.glb')) {
        errors.push('console: ' + message.text());
      }
    });
  };

  try {
    browser = await chromium.launch({
      headless: true,
      args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-dev-shm-usage']
    });
    const desktop = await browser.newPage({ viewport: { width: 1365, height: 820 } });
    watch(desktop);
    await desktop.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await desktop.waitForFunction(() => document.querySelectorAll('canvas').length >= 2, null, { timeout: 60000 });
    await desktop.click('#play');
    await desktop.waitForFunction(() => {
      const fps = document.getElementById('fps')?.textContent;
      return fps && fps !== '--';
    }, null, { timeout: 30000 });
    const desktopState = await desktop.evaluate(() => ({
      canvases: document.querySelectorAll('canvas').length,
      fps: document.getElementById('fps')?.textContent,
      mission: document.getElementById('mission')?.textContent?.trim()
    }));
    if (desktopState.canvases < 2) throw new Error('3D renderer/minimap canvases were not created');

    await desktop.setViewportSize({ width: 390, height: 844 });
    const touchControlsVisible = await desktop.locator('#touch-controls').evaluate(el => getComputedStyle(el).display !== 'none');
    const mobileMediaQuery = await desktop.evaluate(() => matchMedia('(max-width: 760px)').matches);
    if (!touchControlsVisible || !mobileMediaQuery) throw new Error('Mobile touch controls are not visible at a phone viewport');
    if (errors.length) throw new Error(errors.slice(0, 12).join('\n'));
    console.log('Browser smoke test passed:', JSON.stringify({ desktop: desktopState, mobileTouchControls: touchControlsVisible }));
  } catch (error) {
    console.error(error);
    exitCode = 1;
  }

  if (browser) {
    await Promise.race([
      browser.close().catch(() => {}),
      new Promise(resolve => setTimeout(resolve, 5000))
    ]);
  }
  process.exit(exitCode);
})();
