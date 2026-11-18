//#include lib.js
// The trailer's score (Z-Axis Awards): records the game's own synthesised music in real time from the title page
// (no zone changes there) and posts it to scripts/video/receiver.mjs as music.webm. window.__cues: [[seconds, songId]],
// window.__len: total seconds. Needs Chrome's --autoplay-policy=no-user-gesture-required.
const A = G.audio;
A.unlock();
await sleep(500);
const ctx = A.context, tap = ctx.createMediaStreamDestination();
A.musicInput.connect(tap);
A.title?.(false);
const cues = window.__cues ?? [[0, 'title'], [14.8, 'boss'], [48.3, 'ending']];
const len = window.__len ?? 56;
const rec = new MediaRecorder(tap.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 192000 });
const parts = [];
rec.ondataavailable = (e) => parts.push(e.data);
const done = new Promise((r) => (rec.onstop = r));
rec.start(1000);
const t0 = performance.now();
for (const [at, id] of cues) {
  while ((performance.now() - t0) / 1000 < at) await sleep(50);
  A.score.play(id, at === 0 ? 0.01 : 2);
}
while ((performance.now() - t0) / 1000 < len) await sleep(100);
A.score.stop(1.5);
await sleep(1600);
rec.stop();
await done;
const blob = new Blob(parts, { type: 'audio/webm' });
await fetch('http://127.0.0.1:4190/music.webm', { method: 'POST', body: blob });
return { bytes: blob.size, state: ctx.state };
