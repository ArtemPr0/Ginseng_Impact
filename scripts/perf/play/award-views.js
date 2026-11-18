//#include lib.js
// Candidate cover views (2026-11-18): each preset pinned, a small frame of each.
await sleep(4000);
for (const el of document.querySelectorAll('body > div')) if (!el.querySelector('canvas')) el.style.visibility = 'hidden';
const cam = G.camera, out = { frames: {} };
const V = [
  ['hamlet-from-eye', [14, 9, 34], [14, 5, -8]],
  ['hamlet-high', [-10, 22, 40], [16, 3, -10]],
  ['cathedral', [36, 9, -4], [68, 14, -17]],
  ['heart-north', [0, 12, -60], [0, 4, -20]],
  ['village-sw', [-20, 8, 85], [-34, 4, 66]],
  ['eye-down', [30, 18, 30], [12, 0, 10]],
];
for (const [name, at, look] of V) {
  await tp(at[0], at[2] + 6);
  G.tpc.update = () => { cam.position.set(...at); cam.lookAt(...look); };
  await sleep(5000);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => {
    const c = document.createElement('canvas'); c.width = 480; c.height = 270;
    c.getContext('2d').drawImage(G.renderer.gl.domElement, 0, 0, 480, 270);
    out.frames[name] = c.toDataURL('image/jpeg', 0.8); r();
  })));
}
return out;
