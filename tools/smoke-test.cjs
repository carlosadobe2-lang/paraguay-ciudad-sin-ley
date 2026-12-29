const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-dev-shm-usage']
  });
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

    // Reuse the same browser page to release the desktop WebGL context before
    // reloading at a narrow viewport; this avoids exhausting headless GPU contexts.
    await desktop.setViewportSize({ width: 390, height: 844 });
    await desktop.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
    try {
      await desktop.waitForFunction(() => document.querySelectorAll('canvas').length >= 2, null, { timeout: 60000 });
    } catch (error) {
      throw new Error('Mobile renderer did not start. Browser errors: ' + errors.join(' | ') + ' / ' + error.message);
    }
    const touchControlsVisible = await desktop.locator('#touch-controls').evaluate(el => getComputedStyle(el).display !== 'none');
    if (!touchControlsVisible) throw new Error('Mobile touch controls are not visible');
    await desktop.click('#play');
    await desktop.waitForTimeout(2500);

    if (errors.length) throw new Error(errors.slice(0, 12).join('\n'));
    console.log('Browser smoke test passed:', JSON.stringify({ desktop: desktopState, mobileTouchControls: touchControlsVisible }));
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exit(1);
});
