// Redraws icons/ from the game's own art: node tools/icons.js   (needs Playwright, see tune.js)
const fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage(), out = path.join(__dirname, '../icons');
  fs.mkdirSync(out, { recursive: true });
  await p.addInitScript(() => { window.requestAnimationFrame = () => 0; });
  await p.goto(require('url').pathToFileURL(path.join(__dirname, '../index.html')).href);
  const save = async (file, fn, arg) => { const url = await p.evaluate(([f, a]) => { __qt[f](...a); return document.getElementById('c').toDataURL('image/png'); }, [fn, arg]); fs.writeFileSync(path.join(out, file), Buffer.from(url.split(',')[1], 'base64')); };
  await save('icon-180.png', 'drawAppIcon', [180]); await save('icon-192.png', 'drawAppIcon', [192]); await save('icon-512.png', 'drawAppIcon', [512]);
  await save('icon-maskable-512.png', 'drawAppIcon', [512, true]); await save('share.png', 'drawShareCard', []);
  await b.close();
})();
