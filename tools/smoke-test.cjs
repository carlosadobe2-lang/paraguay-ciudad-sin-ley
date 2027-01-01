const { chromium } = require('playwright');

(async () => {
  let browser;
  let exitCode = 0;
  const errors = [];
  const watch = page => {
    page.on('pageerror', error => errors.push('pageerror: ' + error.message));
    page.on('console', message => {
      if (message.type() === 'error' && !message.text().includes('paraguay_reference_pack.glb') && !message.location().url.includes('paraguay_reference_pack.glb') && !message.location().url.includes('favicon')) {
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
    desktop.setDefaultTimeout(240000); // software rendering on CI is very slow
    await desktop.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await desktop.waitForFunction(() => document.querySelectorAll('canvas').length >= 2, null, { timeout: 60000 });
    await desktop.click('#play', { noWaitAfter: true, timeout: 240000 });
    await desktop.waitForFunction(() => {
      const fps = document.getElementById('fps')?.textContent;
      return fps && fps !== '--';
    }, null, { timeout: 240000 });
    const desktopState = await desktop.evaluate(() => ({
      canvases: document.querySelectorAll('canvas').length,
      fps: document.getElementById('fps')?.textContent,
      mission: document.getElementById('mission')?.textContent?.trim()
    }));
    if (desktopState.canvases < 2) throw new Error('3D renderer/minimap canvases were not created');

    // Measure the running game: heights, facing, wheel axles, grounding.
    await desktop.waitForFunction(() => window.__peopleReady, null, { timeout: 240000 });
    await desktop.waitForTimeout(4000);
    const idlePoseA = await desktop.evaluate(() => {
      const bones = [];
      window.__debug.playerAvatar.userData.model.traverse(o => {
        if (o.isBone) bones.push([o.name, o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w]);
      });
      return bones;
    });
    require('fs').mkdirSync('screenshots', { recursive: true });
    await desktop.screenshot({ path: 'screenshots/inicio.png', timeout: 120000 });
    console.log('WHEELS', await desktop.evaluate(() => JSON.stringify([window.__debug.playerCar, ...window.__debug.trafficCars].map(c => [c.wheels.filter(w => w.node).length, c.root.children.length]))));
    const wheelCounts = await desktop.evaluate(() => [window.__debug.playerCar, ...window.__debug.trafficCars].map(c => c.wheels.length));
    console.log('WHEEL_COUNTS', JSON.stringify(wheelCounts));
    if (wheelCounts.some(count => count !== 4)) throw new Error('Algún vehículo no conserva sus cuatro ruedas: ' + JSON.stringify(wheelCounts));
    const report = await desktop.evaluate(() => {
      const { playerAvatar, npcActors, trafficCars, playerCar, player, THREE, skinnedBounds } = window.__debug;
      const person = actor => {
        const u = actor.userData;
        const out = { name: u.name, human: !!u.human, clips: Object.keys(u.actions || {}), animationBroken: !!u.animationBroken };
        if (!u.human) return out;
        const box = skinnedBounds(u.holder);
        const bone = end => { let b; u.model.traverse(o => { if (!b && o.isBone && o.name.replace(/[^a-z0-9]/gi, '').toLowerCase().endsWith(end)) b = o; }); return b; };
        const toe = bone('ltoe0').getWorldPosition(new THREE.Vector3()).sub(bone('lfoot').getWorldPosition(new THREE.Vector3())).setY(0).normalize();
        const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(actor.quaternion);
        const head = bone('head').getWorldPosition(new THREE.Vector3()).y - actor.position.y;
        return { ...out, height: +(box.max.y - box.min.y).toFixed(2), head: +head.toFixed(2), facesForward: +toe.dot(forward).toFixed(2) };
      };
      const axle = w => +Math.abs(new THREE.Vector3(0, 1, 0).applyQuaternion(w.spin.children[0].getWorldQuaternion(new THREE.Quaternion()))
        .dot(new THREE.Vector3(1, 0, 0).applyQuaternion(w.spin.parent.parent.getWorldQuaternion(new THREE.Quaternion())))).toFixed(2);
      return {
        player: person(playerAvatar), npcs: npcActors.map(person), playerY: +player.pos.y.toFixed(2),
        carY: +playerCar.root.position.y.toFixed(2),
        axleAlongCar: [playerCar, ...trafficCars].flatMap(c => c.wheels.filter(w => w.spin).map(axle)).reduce((a, b) => Math.max(a, b), 0)
      };
    });
    console.log('REPORT', JSON.stringify(report));
    const renderStats = await desktop.evaluate(() => {
      const d=window.__debug,info=d.renderer.info;
      return {
        drawCalls:info.render.calls,triangles:info.render.triangles,
        geometries:info.memory.geometries,textures:info.memory.textures,
        npcTotal:d.npcActors.length,npcVisible:d.npcActors.filter(a=>a.visible).length,
        trafficTotal:d.trafficCars.length,trafficVisible:d.trafficCars.filter(c=>c.root.visible).length,
        treeSectors:d.treeSectors.size,treeSectorsVisible:[...d.treeSectors.values()].filter(s=>s.group.visible).length
      };
    });
    console.log('RENDER_STATS', JSON.stringify(renderStats));
    // Walk, then run, and check that the player actually moves.
    const before = await desktop.evaluate(() => window.__debug.player.pos.toArray());
    const walkPoseA = await desktop.evaluate(() => {
      const bones = [];
      window.__debug.playerAvatar.userData.model.traverse(o => {
        if (o.isBone) bones.push([o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w]);
      });
      return bones;
    });
    await desktop.keyboard.down('KeyW');
    const walkSamples = [];
    for (const delay of [170, 260, 340, 430]) {
      await desktop.waitForTimeout(delay);
      walkSamples.push(await desktop.evaluate(() => {
        const bones = [];
        window.__debug.playerAvatar.userData.model.traverse(o => {
          if (o.isBone) bones.push([o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w]);
        });
        return bones;
      }));
    }
    const locomotionState = await desktop.evaluate(() => {
      const action = window.__debug.playerAvatar.userData.active;
      return { clip: action?.getClip()?.name || '', time: action?.time || 0,
        weight: action?.getEffectiveWeight?.() || 0, speed: action?.getEffectiveTimeScale?.() || 0,
        velocity: window.__debug.moveVelocity.length() };
    });
    const walkMotion = walkSamples.some(sample => walkPoseA.some((a, i) => sample[i] &&
      Math.abs(a[0]-sample[i][0])+Math.abs(a[1]-sample[i][1])+Math.abs(a[2]-sample[i][2])+Math.abs(a[3]-sample[i][3]) > 0.006));
    console.log('LOCOMOTION', JSON.stringify(locomotionState));
    await desktop.waitForTimeout(10500);
    await desktop.screenshot({ path: 'screenshots/caminando.png', timeout: 120000 });
    await desktop.keyboard.up('KeyW');
    const after = await desktop.evaluate(() => window.__debug.player.pos.toArray());
    console.log('MOVED', JSON.stringify({ before, after }));
    const problems = [];
    for (const p of [report.player, ...report.npcs]) {
      if (!p.human) problems.push(p.name + ': sin modelo 3D');
      else if (p.height < 1.45 || p.height > 1.95 || p.head < 1.25 || p.facesForward < 0.6) problems.push(JSON.stringify(p));
      if (p.human && p.animationBroken) problems.push(p.name + ': clips GLB no reproducen movimiento; fallback procedural activo');
      if (p.human && !['idle', 'walk', 'run', 'talk'].every(clip => p.clips.includes(clip))) {
        problems.push(p.name + ': faltan clips de animación ' + JSON.stringify(p.clips));
      }
    }
    if (!walkMotion && !(locomotionState.clip.toLowerCase().includes('walk') && locomotionState.time > .12 && locomotionState.weight > .35)) problems.push('La pose walk no cambia: ' + JSON.stringify(locomotionState));
    if (report.axleAlongCar > 0.1) problems.push('ruedas mal orientadas');
    if (Math.hypot(after[0] - before[0], after[2] - before[2]) < 0.5) problems.push('el jugador no avanza');
    const gameplay = await desktop.evaluate(() => {
      const d=window.__debug,ammoBefore=d.weaponAmmo;
      d.shoot();const ammoWorks=d.weaponAmmo===ammoBefore-1;
      const car=d.parkedCars.find(v=>v.len<6&&v.wheels?.length===4);
      d.setPlayerPos(car.root.position.x-4,car.root.position.z);d.enterVehicle(car);
      const carjackingWorks=d.driving&&d.playerCar===car;d.exitVehicle();
      const store=d.storeEntrances[0].userData.storefront;
      d.setPlayerPos(store.entry.x+1,store.entry.z+1);d.interact();
      const enterStoreWorks=d.activeStore===store;
      d.setPlayerPos(280,277.3);d.interact();const robberyWorks=store.robbed===true;
      d.setPlayerPos(280,284.8);d.interact();const exitStoreWorks=!d.activeStore;
      return {ammoWorks,carjackingWorks,enterStoreWorks,robberyWorks,exitStoreWorks};
    });
    console.log('GAMEPLAY',JSON.stringify(gameplay));
    for(const [feature,ok] of Object.entries(gameplay))if(!ok)problems.push('Gameplay '+feature+' no funciona');
    if (problems.length) errors.push(...problems);

    await desktop.setViewportSize({ width: 390, height: 844 });
    const touchControlsVisible = await desktop.locator('#touch-controls').evaluate(el => getComputedStyle(el).display !== 'none');
    const mobileMediaQuery = await desktop.evaluate(() => matchMedia('(max-width: 760px)').matches);
    if (!touchControlsVisible || !mobileMediaQuery) throw new Error('Mobile touch controls are not visible at a phone viewport');
    if (errors.length) throw new Error(errors.slice(0, 12).join('\n'));
    console.log('Browser smoke test passed:', JSON.stringify({ desktop: desktopState, mobileTouchControls: touchControlsVisible }));
  } catch (error) {
    console.error(error, '\nBROWSER_DIAGNOSTICS:', errors.join('\n'));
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
