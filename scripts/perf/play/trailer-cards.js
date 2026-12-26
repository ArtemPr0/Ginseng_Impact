//#include lib.js
// The trailer's text cards: transparent PNGs in Cinzel (the game's own title font), posted to scripts/video/receiver.mjs
// as cards/<name>.png, for 16:9 (1920x1080) and 9:16 (1080x1920).
await document.fonts.load('700 40px Cinzel'); await document.fonts.load('500 40px Cinzel');
const CARDS = {
  title: [['COBALT REVERIE', 700, 128, 0.44], ['THREE HEROES · NINE LOST MEMORIES', 500, 34, 0.54]],
  's2': [['Eyes in the sky that never close', 500, 56, 0.82]],
  's3': [['Cathedrals of glass and moonlight', 500, 56, 0.82]],
  's4': [['Castles under the aurora', 500, 56, 0.82]],
  's5': [['The Lune Quarter', 500, 56, 0.82]],
  'g1': [['A sip, a swing, a heap of bones', 500, 50, 0.86]],
  'g2': [['Sir Aldric splits the earth', 500, 50, 0.86]],
  'g3': [['Orlan opens a black hole in the castle', 500, 50, 0.86]],
  'g8': [['Fire through the fog beasts', 500, 50, 0.86]],
  'g9': [['The Spider Chapel walks the snow', 500, 50, 0.86]],
  'g4': [['Lift a whole house', 500, 50, 0.86]],
  'g10': [['Throw a knight through a house', 500, 50, 0.86]],
  'g11': [['Into the crowned head', 500, 50, 0.86]],
  'g12': [['Raise a wall. Throw it back.', 500, 50, 0.86]],
  'g13': [['The Sunken City', 500, 56, 0.82]],
  'g6': [['Run on a wall of mushrooms', 500, 50, 0.86]],
  'n1': [['Up to four friends, online', 500, 50, 0.86]],
  'n2': [['Big Gerald grabs you. Then throws you.', 500, 50, 0.86]],
  'n3': [['Win back who you were', 500, 50, 0.86]],
  'n4': [['The Endless Halls', 500, 56, 0.82]],
  'n5': [['He wants his throne back', 500, 50, 0.86]],
  end: [['COBALT REVERIE', 700, 112, 0.36], ['PLAY FREE IN YOUR BROWSER · 1 TO 4 PLAYERS', 500, 36, 0.5], ['artempr0.itch.io/cobalt-reverie', 500, 44, 0.6], ['Every 3D model made with Meshy', 500, 30, 0.86]],
  ...(window.__bip ?? {}),
};
const out = [];
// (2026-12-25: the captions were thin 50 px caps with a soft glow, and over a bright floor or a waterfall they could
// not be read. Now: bold, a third larger on the wide frame, and each line on a soft dark plate of its own.)
const plate = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, r); g.fill(); };
for (const [W, H, tag] of [[1920, 1080, ''], [1080, 1920, 'v-']]) for (const [name, lines] of Object.entries(CARDS)) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle';
  // The trailer's own cards (`t-...`, 2026-12-26: the user likes the November trailer's look better): thin wide-set
  // capitals in a soft violet glow, no plate, as that trailer had them; with one more dark halo under the words,
  // which is what they lacked over a bright picture.
  if (name.startsWith('t-')) {
    for (const [text, weight, size0, y] of lines) {
      let size = size0 * (W / 1920) * (tag ? 1.55 : 1);
      const fit = () => { g.font = `${weight} ${size}px Cinzel`; g.letterSpacing = `${Math.round(size * (weight === 700 ? 0.08 : 0.12))}px`; };
      fit();
      while (g.measureText(text).width > W * 0.9) { size *= 0.95; fit(); }
      g.fillStyle = '#f4ecff';
      g.shadowColor = 'rgba(6, 3, 28, 0.9)'; g.shadowBlur = size * 0.9;
      g.fillText(text, W / 2, H * y);
      g.shadowColor = 'rgba(10, 6, 40, 0.9)'; g.shadowBlur = size * 0.45;
      g.fillText(text, W / 2, H * y);
      g.shadowColor = 'rgba(150, 110, 255, 0.55)'; g.shadowBlur = size * 0.25;
      g.fillText(text, W / 2, H * y);
    }
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    await fetch(`http://127.0.0.1:4190/cards/${tag}${name}.png`, { method: 'POST', body: blob });
    out.push(tag + name);
    continue;
  }
  const laid = [];
  for (const [text, weight0, size0, y] of lines) {
    // A title keeps its size; a caption is larger on the wide frame, and never lighter than semi-bold.
    const title = size0 >= 100;
    let size = size0 * (W / 1920) * (tag ? 1.55 : title ? 1 : 1.38);
    const weight = title ? weight0 : 700;
    const fit = () => { g.font = `${weight} ${size}px Cinzel`; g.letterSpacing = `${Math.round(size * (title ? 0.08 : 0.06))}px`; };
    fit();
    while (g.measureText(text).width > W * 0.9) { size *= 0.95; fit(); }
    laid.push({ text, weight, size, y, w: g.measureText(text).width, title });
  }
  // The plates first (blurred, so they have no edge), then the words.
  g.save();
  g.filter = `blur(${Math.round(W / 110)}px)`;
  g.fillStyle = 'rgba(6, 4, 24, 0.62)';
  for (const l of laid) plate(g, W / 2, H * l.y, l.w + l.size * 1.5, l.size * (l.title ? 1.5 : 1.7), l.size * 0.5);
  g.restore();
  for (const l of laid) {
    g.font = `${l.weight} ${l.size}px Cinzel`; g.letterSpacing = `${Math.round(l.size * (l.title ? 0.08 : 0.06))}px`;
    g.shadowColor = 'rgba(4, 2, 20, 0.95)'; g.shadowBlur = l.size * 0.3; g.shadowOffsetY = l.size * 0.04;
    g.fillStyle = '#fbf7ff';
    g.fillText(l.text, W / 2, H * l.y);
    g.fillText(l.text, W / 2, H * l.y);
    g.shadowOffsetY = 0;
  }
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  await fetch(`http://127.0.0.1:4190/cards/${tag}${name}.png`, { method: 'POST', body: blob });
  out.push(tag + name);
}
return out;
