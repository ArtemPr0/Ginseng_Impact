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
  'g1': [['One leg, it hops. No legs, it crawls.', 500, 50, 0.86]],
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
  end: [['COBALT REVERIE', 700, 112, 0.4], ['PLAY FREE IN YOUR BROWSER · UP TO 4 PLAYERS', 500, 34, 0.52], ['artempr0.itch.io/cobalt-reverie', 500, 30, 0.58], ['3D models made with Meshy AI', 500, 26, 0.88]],
  ...(window.__bip ?? {}),
};
const out = [];
for (const [W, H, tag] of [[1920, 1080, ''], [1080, 1920, 'v-']]) for (const [name, lines] of Object.entries(CARDS)) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const [text, weight, size0, y] of lines) {
    let size = size0 * (W / 1920) * (tag ? 1.55 : 1);
    const fit = () => { g.font = `${weight} ${size}px Cinzel`; g.letterSpacing = `${Math.round(size * (weight === 700 ? 0.08 : 0.12))}px`; };
    fit();
    while (g.measureText(text).width > W * 0.9) { size *= 0.95; fit(); }
    g.shadowColor = 'rgba(10, 6, 40, 0.85)'; g.shadowBlur = size * 0.5;
    g.fillStyle = '#f4ecff';
    g.fillText(text, W / 2, H * y);
    g.shadowColor = 'rgba(150, 110, 255, 0.55)'; g.shadowBlur = size * 0.25;
    g.fillText(text, W / 2, H * y);
  }
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  await fetch(`http://127.0.0.1:4190/cards/${tag}${name}.png`, { method: 'POST', body: blob });
  out.push(tag + name);
}
return out;
