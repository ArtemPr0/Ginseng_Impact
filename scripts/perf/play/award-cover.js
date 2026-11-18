//#include lib.js
// The award entry's cover (2026-11-18): the title screen's vista with the COBALT REVERIE wordmark, drawn in Cinzel.
await sleep(4000); await tp(-2, 50);
for (const el of document.querySelectorAll('body > div')) if (!el.querySelector('canvas')) el.style.visibility = 'hidden';
const cam = G.camera;
G.tpc.update = () => { cam.position.set(...(window.__camAt ?? [-2, 21, 44])); cam.lookAt(...(window.__lookAt ?? [24, 1, -8])); };
await sleep(6000);
await document.fonts.load('700 120px Cinzel');
const gl = G.renderer.gl.domElement;
const out = {};
const still = document.createElement('canvas'); still.width = gl.width; still.height = gl.height;
await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => { still.getContext('2d').drawImage(gl, 0, 0); r(); })));
function cover(w, h, size) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  const s = Math.max(w / still.width, h / still.height);
  const sw = w / s, sh = h / s;
  x.drawImage(still, (still.width - sw) / 2, (still.height - sh) / 2, sw, sh, 0, 0, w, h);
  const g = x.createLinearGradient(0, h * 0.45, 0, h);
  g.addColorStop(0, 'rgba(4,8,30,0)'); g.addColorStop(1, 'rgba(4,8,30,0.75)');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `700 ${size}px Cinzel`;
  x.shadowColor = 'rgba(90,170,255,0.9)'; x.shadowBlur = size * 0.35;
  x.fillStyle = '#e8f3ff';
  x.fillText('COBALT REVERIE', w / 2, h * 0.78);
  x.shadowBlur = 0;
  x.font = `500 ${Math.round(size * 0.24)}px Cinzel`;
  x.fillStyle = 'rgba(200,225,255,0.85)';
  x.fillText('A SILENT KINGDOM BEYOND THE FOG', w / 2, h * 0.78 - size * 0.75);
  return c.toDataURL('image/png');
}
out.itch = cover(630, 500, 58);
out.wide = cover(1920, 1080, 150);
out.cam = G.camera.position.toArray().map((v) => +v.toFixed(1));
return out;
