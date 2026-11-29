// Every icon from one drawing, icons/logo.svg (a music note whose head is a globe): the App Store icon, the iPad app's
// icon and launch screen, the web app's icons and the website's favicon. Rendered by Chromium for smooth edges.
//   NODE_PATH="$(npm root -g)" node tools/make_icons.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SVG = fs.readFileSync(path.join(ROOT, 'icons/logo.svg'), 'utf8');
const APPICON = path.join(ROOT, 'native/ios/App/App/Assets.xcassets/AppIcon.appiconset');
const SPLASH = path.join(ROOT, 'native/ios/App/App/Assets.xcassets/Splash.imageset');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  // size: pixels; round: corner radius as a share of the size (0: square, as Apple wants: it rounds them itself);
  // canvas/bg: a larger picture with the icon in the middle (the launch screen)
  async function render(out, size, { round = 0, canvas = size, bg = 'transparent' } = {}) {
    await page.setViewportSize({ width: canvas, height: canvas });
    await page.setContent(`<html><body style="margin:0;background:${bg};width:${canvas}px;height:${canvas}px;display:grid;place-items:center">
      <div style="width:${size}px;height:${size}px;border-radius:${round * size}px;overflow:hidden;line-height:0">${SVG.replace('<svg ', `<svg width="${size}" height="${size}" `)}</div></body></html>`);
    await page.screenshot({ path: out, omitBackground: bg === 'transparent' });
    console.log(path.relative(ROOT, out));
  }
  await render(path.join(ROOT, 'icons/icon-1024.png'), 1024);
  await render(path.join(ROOT, 'icons/icon-512.png'), 512);
  await render(path.join(ROOT, 'icons/icon-192.png'), 192);
  await render(path.join(ROOT, 'icons/apple-touch-icon.png'), 180);
  await render(path.join(ROOT, 'site/apple-touch-icon.png'), 180);
  await render(path.join(ROOT, 'site/img/icon-192.png'), 192, { round: 0.225 });
  await render(path.join(ROOT, 'site/favicon.png'), 64, { round: 0.225 });
  if (fs.existsSync(APPICON)) {
    for (const f of fs.readdirSync(APPICON)) if (f.endsWith('.png')) fs.unlinkSync(path.join(APPICON, f));
    await render(path.join(APPICON, 'AppIcon-1024.png'), 1024);
    fs.writeFileSync(path.join(APPICON, 'Contents.json'), JSON.stringify({ images: [{ filename: 'AppIcon-1024.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }], info: { author: 'xcode', version: 1 } }, null, 2));
    // the launch screen: the icon, rounded, on the app's paper color
    const tmp = path.join(SPLASH, 'splash-2732x2732.png');
    await render(tmp, 560, { round: 0.225, canvas: 2732, bg: '#e9e6e0' });
    for (const f of ['splash-2732x2732-1.png', 'splash-2732x2732-2.png']) fs.copyFileSync(tmp, path.join(SPLASH, f));
  }
  await browser.close();
})();
