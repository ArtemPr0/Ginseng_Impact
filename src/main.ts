import { portalsOpen } from './game/Portals';
import { NEW_GAME_ARM, NewGameGuard } from './game/NewGame';
import { carryAcross, hallsWrap, inHalls, keepOnHalls } from './world/Backrooms';
import { CROWN, crownBase } from './world/Crown';
import { fitCrown } from './render/CrownFit';
import { Occluders, type Occluder } from './render/Occluders';
import { CROWN_FIT } from './world/CastleHall';
import { GEAR } from './net/Protocol';
import { CameraBob } from './render/CameraBob';
import { SKILLS } from './combat/Skills';
import { aimPoint, AIM_RANGE, SpellBuffer, spellRange, AimHold, aimShape, holeLift } from './combat/Aim';
import { AimPreview } from './render/AimPreview';
import { SPELLS } from './combat/Spells';
import { BAR, BAR_CODES, barActs, barKey, chargeMove, LmbGesture, shootsOnTheMove, SpellBar } from './combat/SpellBar';
import { LiftGlow } from './render/LiftGlow';
import { MindBeam } from './render/MindBeam';
import { Color, DirectionalLight, FogExp2, Frustum, Group, HemisphereLight, Matrix4, type Object3D, PerspectiveCamera, Scene, Sphere, Vector3 } from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HarvestLedger, harvestOf } from './world/Harvest';
import { Ejecta } from './render/Ejecta';
import { Billow } from './render/Billow';
import { StepClock, surfaceOf } from './audio/Steps';
import { LAYER_COUNT } from './render/Ground';
import { AutoQuality, captureRatio, nextMode, pickMode, QUALITY_KEY, settingsFor, type QualityLevel, type QualityMode } from './core/Quality';
import { WorkerFracturer } from './world/FractureObject';
import { Bubbles } from './world/Portal';
import { LightBudget } from './render/LightBudget';
import { loadModel, loadModelOrWarn, ModelRig, yawToRotation } from './models/ModelRig';
import { MODELS } from './data/models';
import { Audio } from './audio/Audio';
import { babbleVoice, renderBabble } from './audio/Babble';
import { DIALOGUE } from './data/dialogue';
import type { DialogueNode } from './game/Dialogue';
import { Rig } from './characters/Rig';
import { ROSTER } from './characters/roster';
import { CombatSystem, hasBody, poseGuard } from './combat/CombatSystem';
import { CleaveSystem, CLEAVE_COOLDOWN } from './combat/CleaveSystem';
import { Game } from './core/Game';
import { Input, isTyping } from './core/Input';
import { STAR_SEA } from './world/StarSea';
import { ASCII, CLOUD_LEVEL, DISTRICT_AIR, fallenFrom, GALAXY, LAYOUT, leanDistrict, keepInRealm, REALM_SKY, REALMS, VALE, ZONE_LIGHT } from './data/world';
import { kingdomNight, kingdomSkyColors } from './world/Kingdom';
import { Inventory } from './items/Inventory';
import { riverAt, WORLD } from './world/Terrain';
import { ITEMS, leftForFriends } from './items/Items';
import { CONTROLLER, createControllerState, downedInput, haltController, startDash, stepController, type ControllerInput } from './player/CharacterController';
import { FUNGUS, FungusWalk } from './player/MushroomRise';
import { IceSurf, SURF } from './player/IceSurf';
import { IceRibbon } from './render/IceRibbon';
import { FungusWall } from './render/FungusWall';
import { Party } from './player/Party';
import { ThirdPersonCamera } from './player/ThirdPersonCamera';
import { Atmosphere } from './render/Atmosphere';
import { CombatFx } from './render/CombatFx';
import { GROUND_UNIFORMS } from './render/GroundMaterial';
import { PALETTE } from './render/palette';
import { LOOKS, frameLook, Renderer } from './render/Renderer';
import { CARRIAGE } from './world/Carriage';
import { SKIES, Sky } from './render/Sky';
import { faceMoon } from './render/MoonFace';
import { SkyEvents } from './render/SkyEvents';
import { Weather } from './render/Weather';
import { InkSplat } from './ui/InkSplat';
import { Hud } from './ui/Hud';
import { Minimap } from './ui/Minimap';
import { Companion } from './world/Companion';
import { Npc } from './world/NPCs';
import { npcBody, type PushBody } from './combat/Solid';
import { Terrain } from './world/Terrain';
import { World } from './world/World';
import { Adventures } from './game/Adventures';
import { DOOR as TYPO_DOOR } from './game/TypoWave';
import { TypoWaveEvent } from './game/TypoWaveEvent';
import { TURNED as INFECT_TURNED, TypoInfectScene, VICTIMS as INFECT_VICTIMS, type InfectMob } from './game/TypoInfectScene';
import { infectSeen } from './game/TypoInfect';
import { LetterSpill } from './render/LetterSpill';
import { cellAtMetre, drainStep, textCell } from './render/AsciiPass';
import { TypoMarks, livingMark } from './game/TypoMarks';
import { ScriptedBody } from './world/ScriptedBody';
import { Ending, type AwakenLook } from './game/Ending';
import { afterHeroSwitch, afterRestore } from './game/Lifecycle';
import { addNote, noteEntries } from './game/Notes';
import { Events, type HeroId, type Zone } from './game/Events';
import { MAX_LEVEL, Progress, xpFor, xpForKill, xpForQuest } from './game/Progress';
import { Titles } from './game/Hype';
import { questNode } from './data/quests';
import { Save, storageOr, type SaveV1 } from './game/Save';
import { setHidden } from './world/ZoneShow';
import { Story } from './game/Story';
import { WorldState } from './game/WorldState';
import { glowSprite } from './render/Glow';
import { Glints } from './render/LeanFx';
import { Ambience } from './audio/Ambience';
import { Emitters } from './audio/Emitters';
import { WINDOWS } from './render/Materials';
import { Concert } from './world/Concert';
import { HEAD_LIT } from './world/StoneHead';
import { CHESTS, CHEST_RESPAWN, type ChestDef } from './data/chests';
import { ENEMY_DEFS, ENEMY_SPAWNS } from './data/enemies';
import { FINALE, MEMORIES, memoryById, memoryOfItem, reelOf, type MemoryId } from './data/memories';
import { Memories } from './game/Memories';
import { Flashbacks } from './game/Flashbacks';
import { MemoryStage, STAGE } from './world/MemoryStage';
import { askingFor, rollDrops, type Pickup } from './combat/Loot';
import { levelSpot } from './world/LevelSpot';
import { modelLandmark } from './world/ModelLandmark';
import { type NpcDef } from './world/NPCs';
import { Multiplayer } from './net/Multiplayer';
import { REVIVE_KEY } from './net/NetGame';
import { needsRecover } from './player/FallRecover';
import { worldSpot, type Spot } from './game/ArenaExit';
import { ARENA_ONLY_ZONES } from './data/arenas';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const game = new Game();
// (An error in one frame no longer stops the game; the on-screen box in index.html shows what it was. 2026-11-23)
game.onError = (e) => {
  window.dispatchEvent(new ErrorEvent('error', { error: e, message: String(e) }));
  if (game.faulted) window.dispatchEvent(new ErrorEvent('error', { message: 'Autosave is paused until you reload the page, so this moment is not saved broken.' }));
};
/** The game's event bus: what happens is announced here (for the NPC minds, the world state and the save). */
const events = new Events();
const renderer = new Renderer(canvas);
const occluders = new Occluders();
// Trailer capture: a fixed, supersampled resolution the governor never touches (core/Quality captureRatio).
{ const r = captureRatio(location.search); if (r !== null) renderer.lockRatio(r); }
const debugAt = new URLSearchParams(location.search).has('at');
const input = new Input(canvas, debugAt);
const audio = new Audio();
/** Sample rate of the NPCs' babble: a voice's band, cheap to render (audio/Babble). */
const BABBLE_RATE = 16000;
const babbled = new Map<string, Float32Array>();
/**
 * An NPC says `text` in its own babble (no recording of the line): the playtest of 2026-11-14 asked for unique voices.
 * The last few renders are kept (a hub line is said again and again).
 */
function babble(npcId: string, text: string, gain = 1): void {
  // (Not heard, not made: synthesis costs a few milliseconds, too dear for a far bark or before audio is on.)
  if (!audio.canSpeak(gain)) return;
  const key = `${npcId}|${text}`;
  let samples = babbled.get(key);
  if (!samples) {
    samples = renderBabble(text, babbleVoice(npcId, DIALOGUE[npcId]?.persona.tone), BABBLE_RATE);
    if (babbled.size > 24) babbled.delete(babbled.keys().next().value!);
    babbled.set(key, samples);
  }
  audio.babble(samples, BABBLE_RATE, gain, 'npc');
}
/** A dialogue line opens: its recording if it has one, else the speaker's babble. */
const sayLine = (npcId: string) => (node: DialogueNode): void => {
  if (node.voice) adventures.onLine(node);
  else babble(npcId, node.line);
};
const hud = new Hud(document.getElementById('hud')!);
const inkSplat = new InkSplat(document.getElementById('hud')!);
const inventory = new Inventory();
inventory.shards = 40;
inventory.add('moon-dew', 2);
inventory.equip(inventory.add('hunters-bow'), 'archer', 'bow');
const scene = new Scene();
const islandFog = { color: new Color(PALETTE.fog), density: 0.0062 };
const fog = new FogExp2(PALETTE.fog, islandFog.density);
scene.fog = fog;
const bubbles = new Bubbles();
scene.add(bubbles.group);
/** The fight's pooled effects (blade ribbons, swing crescents, sparks, flashes, shocks, dust, telegraphs, the cast rune). */
// (Twelve ground warnings: a snowstorm lays four, a cup volley three, and two mobs and a boss may wind up at once.)
const combatFx = new CombatFx({ telegraphs: 12 });
scene.add(combatFx.group);
/** Keys 1-0 pick, right click casts (the user's calls of 2026-11-16); a cast while mid-swing waits up to 0.6 s. */
const spellBar = new SpellBar();
const spellBuffer = new SpellBuffer();
/** Hold right click to aim, let go to cast (playtest 2026-11-17), and what the held spell will do, drawn. */
const aimHold = new AimHold();
let aimPreview: AimPreview | null = null;
/** Wheel notches moving a held black hole up or down. */
let holeWheel = 0;
const lmb = new LmbGesture();
/** How far the spell being cast may land (Earthsplitter's leap is shorter): combat's aim clamps to it. */
let castRange = AIM_RANGE;
/** What Telekinesis would lift glows under the crosshair. */
const liftGlow = new LiftGlow();
scene.add(liftGlow.group);
/** Meshy models spells are made of (the Stone Wall's stone), loaded once on first ask. */
const spellModels = new Map<string, Object3D | null>();
/** What a friend's hero wears (the sack, the crown): loaded once, copied for each friend (Multiplayer gearModel). */
const gearGltfs = new Map<string, GLTF | null>();
function gearGltf(id: string): GLTF | null {
  if (!gearGltfs.has(id)) {
    gearGltfs.set(id, null);
    void loadModelOrWarn(id, MODELS[id]?.label).then((g) => { if (g) gearGltfs.set(id, g); });
  }
  return gearGltfs.get(id) ?? null;
}
function spellModel(id: string): Object3D | null {
  if (!spellModels.has(id)) {
    spellModels.set(id, null);
    void loadModelOrWarn(id, MODELS[id]?.label).then((g) => { if (g) spellModels.set(id, g.scene); });
  }
  return spellModels.get(id) ?? null;
}
spellModel('stone-wall');
// (The spiky rocks of Earthsplitter and Stone Wall: the sea pinnacle's rock spire, until the reel's own is made.)
spellModel('pinnacle');
// (Wren's ice, until the reel's own crystal is made; Sir Aldric's thrown boulders and pillars.)
spellModel('spiky-rock');
spellModel('ice-crystal');
spellModel('purple-crystal');
spellModel('boulder');
spellModel('ruin-column');
// (The Warden's whips and Big Gerald's arms, skinned in code: render/TentacleArm.ts.)
spellModel('whip-branch');
spellModel('gerald-tentacle');
const mindBeam = new MindBeam();
scene.add(mindBeam.group);
const handAt = new Vector3();
/** Clods of earth thrown out of fresh craters (Ejecta). */
const ejecta = new Ejecta((x, z, y, below) => world.heightAt(x, z, y, undefined, below));
/** Wren's fungus walk (hold Space; Space climbs, C down, X lets go): the wall's slices, their colliders, the tiny mushrooms drawn. */
const fungus = new FungusWalk();
fungus.onAdd = (f) => world.add(f);
fungus.onRemove = (f) => world.remove(f);
const fungusWall = new FungusWall();
scene.add(fungusWall.group);
spellModel('giant-mushroom');
/** Grows Wren's fungus wall under her (before the step). */
function growShrooms(dt: number): void {
  const p = controller.pos;
  const wren = party.active.id === 'archer';
  const can = wren && input.locked && !iceSurf.riding && (!combat.busy || (shootsOnTheMove('archer', fungus.walking) && !combat.isDown)) && (controller.mode === 'ground' || controller.mode === 'air');
  // (The ground under the wall: the terrain, not the wall itself.)
  fungus.update(dt, {
    up: can && input.isDown('Space'),
    down: can && input.isDown('KeyC'),
    // (Down, seized or aboard, she lets go, as on the ice.)
    letGo: (input.locked && input.justPressed('KeyX')) || (fungus.walking && (!wren || combat.isDown || !!combat.held || !!adventures.riding || CARRIAGE.aboard)),
  }, p, controller.mode === 'ground', (x, z) => world.groundUnder(x, z, p.y), (x, z) => world.roofAt(x, z));
  const src = spellModel('giant-mushroom');
  if (src) fungusWall.setModel(src);
  fungusWall.update(fungus.slices, (s) => fungus.scale(s));
}
/** Wren's Ice Surf (Alt+3; DfwNbybgw7w): the ribbon's pieces and their colliders, the ice drawn. */
const iceSurf = new IceSurf();
iceSurf.onAdd = (f) => world.add(f);
iceSurf.onRemove = (f) => world.remove(f);
const iceRibbon = new IceRibbon();
scene.add(iceRibbon.mesh);
/** Carries Wren along his ice (before the step): the stick steers it, Space climbs, C dives, X lets go. */
function rideIce(dt: number): void {
  const p = controller.pos;
  const free = input.locked && !combat.isDown && !combat.held && !adventures.riding && !CARRIAGE.aboard;
  iceSurf.update(dt, {
    up: free && input.isDown('Space'),
    down: free && input.isDown('KeyC'),
    letGo: iceSurf.riding && (party.active.id !== 'archer' || combat.isDown || !!combat.held || !!adventures.riding || CARRIAGE.aboard || (input.locked && input.justPressed('KeyX'))),
    steer: free ? tpc.moveToWorld(input.moveAxis()) : null,
    // (Capped under a bridge deck or an arch as well as a room's ceiling: the ice never climbs through either.)
  }, p, (x, z) => world.groundUnder(x, z, p.y), (x, z) => Math.min(world.roofAt(x, z), world.ceilingAt(x, z, p.y + 0.1)));
  iceRibbon.update(iceSurf.segs, (s) => iceSurf.scale(s));
}
/** On the ice he rides at its height (after the step). */
function standOnIce(): void {
  if (!iceSurf.riding) return;
  const p = controller.pos, v = controller.vel;
  p.y = iceSurf.level;
  if (v.y < 0) v.y = 0;
  controller.mode = 'ground';
}
/** On the walk she stands on the top it grows to (after the step). */
function standOnShrooms(): void {
  if (!fungus.walking) return;
  const p = controller.pos, v = controller.vel;
  p.y = fungus.level;
  if (v.y < 0) v.y = 0;
  controller.mode = 'ground';
}
scene.add(ejecta.group);
/** Billowing dust and smoke that lingers (collapses, blasts). */
const billow = new Billow(260);
const stepClock = new StepClock();
/** Seconds to the next swim stroke's sound. */
let swimWait = 0;
scene.add(billow.mesh);
const fogTarget = new Color();
let portalCooldown = 0;

const camera = new PerspectiveCamera(65, renderer.aspect, 0.3, 600);
const moon = new DirectionalLight(PALETTE.moon, 1.5);
const fill = new DirectionalLight(0x8fa5f0, 0.75);
fill.position.set(70, 60, 110);
const sky = new Sky();
// The island's moon is the laughing face, as a crescent (shot-013029); until its model loads, the cratered disc.
const moonFace = faceMoon('moon-laugh', Sky.moonRadius, { crescent: 0.72, glow: 0.7 });
void moonFace.ready.then((ok) => { if (ok) sky.attachMoonModel(moonFace.group, moonFace.tint); });
const skyEvents = new SkyEvents();
moon.castShadow = true;
moon.shadow.mapSize.set(2048, 2048);
moon.shadow.camera.left = -80;
moon.shadow.camera.right = 80;
moon.shadow.camera.top = 80;
moon.shadow.camera.bottom = -80;
moon.shadow.camera.near = 20;
moon.shadow.camera.far = 420;
moon.shadow.bias = -0.0005;
moon.shadow.normalBias = 0.5;
moon.shadow.radius = 3;
const hemi = new HemisphereLight(PALETTE.cobalt, PALETTE.abyss, 0.7);
scene.add(moon, moon.target, fill, fill.target, hemi, sky.group, skyEvents.group);
// The place's light (ZONE_LIGHT), blended toward each frame.
const light = { hemi: 0.7, moon: 1.5, fill: 0.75, cameraFill: 0 };
const lightSky = new Color(PALETTE.cobalt), lightGround = new Color(PALETTE.abyss), lightFill = new Color(0x8fa5f0);
const lightTo = new Color();
const fillFixed = new Vector3(), fillCam = new Vector3(), fillAim = new Vector3();
/** On the carriage's bench, facing where it goes (riding along: on the seat beside the driver). */
const benchAt = new Vector3();
const rideSeatAt = new Vector3();
function pinToCarriage(): void {
  if (CARRIAGE.riding) CARRIAGE.seat(benchAt); else CARRIAGE.bench(benchAt);
  controller.pos.x = benchAt.x; controller.pos.y = benchAt.y; controller.pos.z = benchAt.z;
  controller.vel.x = controller.vel.y = controller.vel.z = 0;
  controller.mode = 'ground';
  controller.yaw = CARRIAGE.heading;
}
/** The hero's height last frame, for the climb clip's pace. */
let lastClimbY = 0;

const terrain = new Terrain();
scene.add(terrain.group);
const minimap = new Minimap(document.getElementById('hud')!, terrain);
const area = new World(terrain);
scene.add(area.group);
const world = area.heights;
if (debugAt) (window as unknown as { __dbg: unknown }).__dbg = { h: (x: number, z: number) => world.heightAt(x, z), river: (x: number, z: number) => riverAt(x, z), rigs: () => rigs, combat: () => combat, npcs: () => area.npcs, audio, gl: () => renderer.gl, renderer, world: () => area, camera, terrain, sky, atmosphere: () => atmosphere, weather: () => weather };
const atmosphere = new Atmosphere((x, z) => world.heightAt(x, z), new Vector3(LAYOUT.spawn.x, 0, LAYOUT.spawn.z));
scene.add(atmosphere.group);
const weather = new Weather(LAYOUT.rainZone, LAYOUT.snowZones);
scene.add(weather.group);
const playerPos = new Vector3();
/** Where the hero was at the start of the last fixed step, and where they are drawn (between it and now). */
const prevPos = new Vector3();
const drawPos = new Vector3();
const interactAt = new Vector3();
let interactIn = 0;

// --- player ---
// `?at=x,z` starts the party at a world position (used to check landmarks and bosses quickly).
const atParam = new URLSearchParams(location.search).get('at')?.split(',').map(Number);
/** Where the hero last stood well clear of an edge, how far below it counts as lost, and the height of the void. */
const safeStand = new Vector3();
/** The last spot in the world (not an arena-only realm) the hero stood on: the save and co-op's way out of the Pit. */
let lastOutside: Spot | null = null;
const ABYSS_LINE = WORLD.abyssY + 10;
let safeClock = 0;

const SPAWN = atParam && atParam.length === 2 && atParam.every((n) => Number.isFinite(n)) ? new Vector3(atParam[0], 0, atParam[1]) : new Vector3(LAYOUT.spawn.x, 0, LAYOUT.spawn.z);
SPAWN.y = world.heightAt(SPAWN.x, SPAWN.z);
const controller = createControllerState(SPAWN);
safeStand.copy(SPAWN);
const party = new Party(ROSTER);
const rigs = ROSTER.map((def) => new Rig(def));
for (const r of rigs) {
  r.root.visible = r.trailObject.visible = false;
  scene.add(r.root, r.trailObject);
}
let landedAt = -10;
/** How fast the hero was falling on the last airborne frame (m/s, negative down): the landing's thump. */
let fallVy = 0;
/** Camera roll while slowed by a puddle of lean. */
let tilt = 0;
let wasAirborne = false;
/** What the body was doing last step (flight, a swim, a climb, a mushroom bounce, the carriage's reins): each is announced once, on entry. */
let lastMode = controller.mode;
let wasBouncing = false;
let wasDriving = false;
rigs[party.activeIndex].root.visible = rigs[party.activeIndex].trailObject.visible = true;
const tpc = new ThirdPersonCamera(camera, world);
/** What the people of a building say when it comes down on them. */
const COLLAPSE_YELLS = ['MY HOUSE!', 'Oi! I live there!', 'Who pays for that?!', 'That was load-bearing!', 'Not again...', 'I just swept in there!', 'Rude!', 'You owe me a roof.'];
// Things breaking (Breakables): a crack and a crumble by size and distance, dust where it breaks, a shake when a building comes down.
{
  const near = (x: number, z: number) => Math.max(0, 1 - Math.hypot(x - controller.pos.x, z - controller.pos.z) / 70);
  // (Timber gives way with a crack and a splintering crash, bones with a clatter, the rest like stone.)
  const crumbleOf = (m?: string): 'stone' | 'wood' | 'bone' => (m === 'wood' ? 'wood' : m === 'bone' ? 'bone' : 'stone');
  const harvested = new HarvestLedger();
  area.breakables.onRebuild = (b) => { harvested.reset(b); cleave.rebuilt(b); };
  area.breakables.onBreak = (b, x, y, z, n) => {
    audio.crumble(Math.min(1, b.target.size / 40) * Math.min(1, n / 4), near(x, z), crumbleOf(b.target.material));
    combatFx.dust(new Vector3(x, y, z), 1 + Math.min(2.5, n * 0.4));
    // Sir Aldric's blows knock wood, planks and stone loose (Harvest): a few pieces at his feet.
    if (ROSTER[party.activeIndex].id === 'knight' && Math.hypot(x - controller.pos.x, z - controller.pos.z) < 7) {
      const h = harvestOf(b.target.material, !!b.target.tree, b.target.size, n, !!b.target.brief);
      if (h && h.itemId !== 'stone') audio.chop();
      if (h && harvested.take(b, performance.now() / 1000)) combat.loot.spawn([{ kind: 'item', itemId: h.itemId, count: h.count }], new Vector3(x, Math.max(y, controller.pos.y + 0.6), z));
    }
  };
  area.breakables.onCollapse = (b) => {
    const k = near(b.x, b.z);
    audio.crumble(Math.min(1, b.target.size / 25), k, crumbleOf(b.target.material));
    tpc.shake(Math.min(1, b.target.size / 30) * k);
    // A cloud rising from the base all round, as wide as the thing.
    const base = b.target.object.getWorldPosition(new Vector3()).y;
    // A big cloud of dust and plaster rolling out from the base and up, hanging in the air for many seconds.
    const sz = b.target.size;
    // (Trees, plants and little things only shed their own pieces: dust clouds come from buildings and stone.)
    if (!b.target.tree && !b.target.brief && sz >= 3) billow.cloud(new Vector3(b.x, base + 0.3, b.z), Math.min(14, b.r * 0.9), 0x949cb6, { puffs: Math.round(Math.min(90, 14 + sz * 2.2)), life: Math.min(14, 6 + sz * 0.15), rise: 1 + Math.min(3, sz * 0.06), spread: 1.4 + Math.min(4, sz * 0.08) });
    combatFx.dust(new Vector3(b.x, base + 0.5, b.z), Math.min(5, 1.2 + sz * 0.1));
    // The people of the place yell at you and run out (it stands again within a minute: Breakables.REBUILD_S.quick).
    if (b.target.size < 3) return;
    for (const n of area.npcs) {
      if (n.hidden || Math.hypot(n.pos.x - b.x, n.pos.z - b.z) > b.r + 4) continue;
      n.bubble(COLLAPSE_YELLS[Math.floor(Math.random() * COLLAPSE_YELLS.length)], 3);
      n.flee({ x: b.x, z: b.z }, b.r);
    }
  };
  // Rubble landing: dust where it hits, a thud by its size. A wall giving way: a crack and dust off it.
  area.breakables.onLand = (x, y, z, size) => {
    combatFx.dust(new Vector3(x, y, z), 0.4 + size * 1.6);
    if (size > 0.25) audio.crumble(Math.min(0.5, size * 0.4), near(x, z) * 0.7);
  };
  area.breakables.onFail = (x, y, z, size) => {
    if (Math.random() < 0.35) combatFx.dust(new Vector3(x, y, z), 0.5 + size);
  };
  // Rebuilds wait until the spot is out of the camera's view.
  const frustum = new Frustum(), m4 = new Matrix4(), sphere = new Sphere();
  area.breakables.inView = (x, z, r) => {
    m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(m4);
    return frustum.intersectsSphere(sphere.set(new Vector3(x, area.heights.heightAt(x, z) + r * 0.5, z), r));
  };
  // Buildings are cut into their pieces off the main thread, ahead of time as the hero comes near.
  try {
    area.breakables.fracturer = new WorkerFracturer(new Worker(new URL('./world/FractureWorker.ts', import.meta.url), { type: 'module' }));
  } catch { /* (no workers: cut on the spot) */ }
}
const camParam = new URLSearchParams(location.search).get('cam')?.split(',').map(Number).filter((n) => Number.isFinite(n));
// `?face=x,z` (debug) aims the camera from the spawn toward a world point.
const faceParam = new URLSearchParams(location.search).get('face')?.split(',').map(Number);
if (faceParam && faceParam.length === 2 && faceParam.every((n) => Number.isFinite(n))) tpc.yaw = Math.atan2(-(faceParam[0] - SPAWN.x), -(faceParam[1] - SPAWN.z));
tpc.snapTo(new Vector3(SPAWN.x, SPAWN.y + 1.4, SPAWN.z));
hud.setParty(ROSTER, party.activeIndex);
const companions: Companion[] = [];
let talking: Npc | null = null;

/** Who lies at 0 HP: not switchable, and their portrait says so. */
function fallen(): boolean[] {
  return ROSTER.map((d) => (combat.hp.get(d.id) ?? d.maxHp) <= 0);
}

function switchTo(i: number): boolean {
  const down = fallen();
  const swap = party.switchTo(i, (j) => !down[j]);
  if (!swap) {
    if (down[i] && i !== party.activeIndex) hud.announce(`${ROSTER[i].name} is down`);
    return false;
  }
  rigs[swap.from].root.visible = rigs[swap.from].trailObject.visible = false;
  rigs[swap.to].root.visible = rigs[swap.to].trailObject.visible = true;
  hud.setParty(ROSTER, swap.to, down, progress.level);
  combat.onSwitch();
  afterHeroSwitch({ spellBuffer });
  if (ROSTER[swap.to].id === 'knight') audio.draw();
  else audio.click();
  events.emit({ kind: 'hero', hero: ROSTER[swap.to].id as HeroId });
  return true;
}

Npc.sound = { voice: (url, gain, channel) => audio.voice(url, gain, channel), slurp: (gain) => audio.slurp(gain), babble };
// (Rig.sound.slurp is Sir Aldric's own cup of moonsap: the hero's sip is a feat.)
Rig.sound = { slurp: (gain) => { audio.slurp(gain); events.emit({ kind: 'feat', what: 'sip' }); }, rustle: () => audio.rustle(), munch: () => audio.munch() };
const lightBudget = new LightBudget(scene, 6);
// Quality (core/Quality): Auto / High / Low from the pause screen, ?quality= in the URL, kept in localStorage.
let qualityMode: QualityMode = pickMode(location.search, (() => { try { return localStorage.getItem(QUALITY_KEY); } catch { return null; } })());
const autoQuality = new AutoQuality();
let qualityLevel: QualityLevel | null = null;
/** Quality settings for parts made after the first applyQuality (the fight): set once they exist. */
let onQualityLate: ((q: ReturnType<typeof settingsFor>) => void) | null = null;
function applyQuality(): void {
  const level: QualityLevel = qualityMode === 'auto' ? autoQuality.level : qualityMode;
  hud.setQuality(qualityMode, level);
  if (level === qualityLevel) return;
  qualityLevel = level;
  const q = settingsFor(level);
  renderer.setMinRatio(q.minRatio);
  renderer.setMaxRatio(q.maxRatio);
  renderer.setMaskQuality(level);
  if (!renderer.ratioLocked) renderer.shadowEvery = q.shadowEvery;
  // (On Low a spell's screen break is drawn with one tap a pixel: no colour fringe, no stars, bigger shards.)
  renderer.shatterCheap = level === 'low';
  lightBudget.setLimit(q.lights);
  area.breakables.sim.maxActive = q.debris;
  area.breakables.variants = q.variants;
  area.breakables.blockScale = q.blocks;
  onQualityLate?.(q);
}
hud.setOnQuality(() => {
  qualityMode = nextMode(qualityMode);
  try { localStorage.setItem(QUALITY_KEY, qualityMode); } catch { /* private window: this session only */ }
  applyQuality();
});
applyQuality();
lightBudget.collect(scene);

const progress = new Progress();
const save = new Save(storageOr(() => window.localStorage));
// (After an error nothing is saved, the immediate writes at chests, zones and quests too: review N5.)
save.holdWhile(() => game.faulted);
const bosses: Record<string, { slainAt: number }> = {};
/** How many of each shop listing are left. A key is `npc:item`. Empty means a full shelf of five. */
const shopLeft = new Map<string, number>();
let shopClock = 0;
/** Play time, for chest respawn. */
let playTime = 0;
const openedAt = new Map<string, number>();
const cameraBob = new CameraBob();
/** Multiplayer (net/): the lobby and, in a session, the game with friends. Made once the loop's parts exist. */
let mp: Multiplayer | null = null;
const combat = new CombatSystem({
  scene, world, sky, hud, camera, game, audio, inventory, controller, party, spawn: SPAWN, events, fx: combatFx,
  onForceSwitch: (i) => { party.update(Party.cooldown); switchTo(i); },
  onShake: (a) => tpc.shake(a),
  onKick: (dir, amount) => tpc.kick(dir, amount),
  onPunch: (delta, seconds) => tpc.punchFov(delta, seconds),
  onPulse: (strength) => renderer.pulse(strength),
  weaponTips: (guard, tip) => rigs[party.activeIndex].weaponTips(guard, tip),
  fist: (out) => rigs[party.activeIndex].fistAt(out),
  takeBuilding: (x, z) => area.breakables.takeWhole(x, z),
  onTrip: (strength, seconds) => renderer.trip(strength, seconds),
  onMatrix: (seconds) => renderer.matrix(seconds),
  onInk: () => inkSplat.splash(),
  // (Online, what breaks here breaks on everyone's screen: Multiplayer sends it.)
  breakAt: (x, y, z, radius, kind) => { mp?.breakAt(x, y, z, radius, kind); return area.breakables.damageAt(x, y, z, radius, kind); },
  impact: (x, y, z, radius, dx, dz) => { mp?.breakAt(x, y, z, radius, 'impact', dx, dz); return area.breakables.impact(x, y, z, radius, dx, dz); },
  tear: (x, z, radius, count) => { mp?.breakAt(x, 0, z, radius, `tear:${count}`); return area.breakables.tear(x, z, radius, count); },
  dig: (x, z, r, depth, scorch) => {
    if (depth > 0 || scorch) mp?.dug(x, 0, z, r, depth, scorch);
    if (depth > 0 && area.craters.crater(x, z, r, depth)) ejecta.spawn(x, world.heightAt(x, z), z, r, depth);
    if (scorch) area.craters.scorch(x, z, r * 1.1, scorch);
  },
  // Spells land where the crosshair meets the ground (at most 25 m off; Aim.ts).
  aim: () => spellAim(castRange).at,
  aimRay: () => ({ o: camera.position.clone(), d: camera.getWorldDirection(new Vector3()) }),
  debris: () => [area.breakables.sim, ejecta.sim],
  // A house, a stall, a tree or a rock under the crosshair that Orlan can tear up whole (not a castle, not a flower).
  building: (x, z) => {
    let best: { x: number; y: number; z: number; r: number } | null = null, bd = Infinity;
    for (const b of area.breakables.near(x, z, 8)) {
      if (b.state !== 'intact' || b.target.brief || b.target.size < 1 || b.target.size >= 12) continue;
      const d = Math.hypot(b.x - x, b.z - z) - b.r;
      if (d < 1.5 && d < bd) { bd = d; best = { x: b.x, y: b.target.object.getWorldPosition(new Vector3()).y, z: b.z, r: b.r }; }
    }
    return best;
  },
  lights: { flash: (at, c, i, d, s) => lightBudget.flash(at, c, i, d, s), hold: (c, i, d) => lightBudget.hold(c, i, d) },
  smoke: (at, r, color, life) => billow.cloud(at, r, color, { life, puffs: Math.round(8 + r * 5), rise: 1.6 + r * 0.4, spread: 0.6 + r * 0.25, size: 0.5 + r * 0.3 }),
  sprout: (ids) => area.sprout(ids),
  model: (id) => spellModel(id),
  // The screen's own break (round 11): Worldbreaker's shattered frame, Convergence's beat of black (render/ShatterPass).
  shatter: () => renderer.shatterHold(),
  // Orlan's Rift (round 10): what the tear shows, drawn from the far end, and the step through it (no curtain: he
  // walks out the other side).
  peek: (cam, target, hide) => {
    // (A whole extra render: at most 30 a second for every rift together, and on Low one still view per rift.)
    const now = performance.now();
    if (now - lastPeek < 33 || (qualityLevel === 'low' && peeked.has(target))) return;
    lastPeek = now;
    peeked.add(target);
    const gl = renderer.gl, was = hide.visible, prev = gl.getRenderTarget();
    hide.visible = false;
    gl.setRenderTarget(target);
    gl.render(scene, cam);
    gl.setRenderTarget(prev);
    hide.visible = was;
  },
  blink: (x, y, z, yaw) => {
    safeStand.set(x, y, z);
    // (Off any ride, and no portal at the far end fires in the same breath: teleport's rules, without its curtain.)
    adventures.riding = null;
    portalCooldown = Math.max(portalCooldown, 1.5);
    iceSurf.stop();
    fungus.clear();
    controller.pos = { x, y: y + 0.05, z };
    controller.vel = { x: 0, y: 0, z: 0 };
    controller.mode = 'ground';
    controller.yaw = yaw;
    tpc.yaw = Math.atan2(-Math.cos(yaw), -Math.sin(yaw));
    for (const c of companions) c.teleport(x, z, world.heightAt(x, z, y));
  },
  // (Not on the mushroom walk: one ride at a time.)
  surf: () => { if (party.active.id === 'archer' && !fungus.walking) iceSurf.start(controller.pos, controller.yaw, (x, z) => world.groundUnder(x, z, controller.pos.y)); },
  solid: (x, z, r, top) => {
    const f = { kind: 'cyl' as const, x, z, r, top };
    world.add(f);
    return () => world.remove(f);
  },
  onKill: (kind) => {
    adventures.quests.kill(kind);
    const foe = ENEMY_DEFS[kind as keyof typeof ENEMY_DEFS];
    if (foe?.boss) bosses[kind] = { slainAt: Date.now() };
    if (foe) gainXp(xpForKill(foe, progress.level));
    // (Always: a boss's time of death and the quest kill counts are saved at the level cap too.)
    save.markDirty();
  },
  muzzle: () => rigs[party.activeIndex].muzzle(new Vector3()),
  // The companions are fought too: the mobs go for the nearest of them and the hero, every blow lands on whoever is in it.
  // (Online, on the host: the other players too; their own games take the blows.)
  allies: () => (mp?.net ? [...companions, ...mp.net.allies()] : companions),
  unseize: (slot) => mp?.net?.unseize(slot),
  medic: () => !mp?.versus && companions.some((c) => c.hp > 0),
  // A wipe also ends the frog's dream (otherwise its clock would run on, and block the portals, back on the island).
  // (Everyone stands again after a wipe: the portraits lose their `down`.)
  onWipe: () => { adventures.riding = null; wasLocked = false; if (adventures.dreamLeft > 0) adventures.wake(); hud.setParty(ROSTER, party.activeIndex, fallen(), progress.level); },
  // A roll along the stick, or a backstep: the controller carries it (an impulse alone was eaten by the ground drag).
  onDodge: () => startDash(controller, tpc.moveToWorld(input.moveAxis())),
});
onQualityLate = (q) => { combat.caster.fires.cap = q.fires; };
// Cleave (V, every hero; DgPicT6vX8W): time stops, draw a line, everything along it is cut in two.
const cleave = new CleaveSystem({
  camera, scene, input, breakables: area.breakables, heights: world,
  enemies: () => combat.enemies,
  hero: () => controller.pos,
  hit: (e, at, kb) => combat.cleaveHit(e, at, kb),
  send: (code, at) => mp?.breakAt(at.x, at.y, at.z, 0, 'cleave:' + code),
  land: (x, y, z, size) => area.breakables.onLand?.(x, y, z, size, 'stone'),
  sound: { freeze: () => audio.unlock(), slash: () => { audio.swing(true); audio.shatter(); } },
  shake: (n) => tpc.shake(n),
  // (Keys pressed while time stood still must not fire when it runs again: V would start it straight back up.)
  onEnd: () => input.endStep(),
});
onQualityLate(settingsFor(qualityLevel ?? 'high'));

/** When the Rift's view last rendered, and which views have one (SpellHost.peek). */
let lastPeek = -1e9;
const peeked = new WeakSet<object>();
/** Moves the hero (portals, doors, the frog's dream): everything that was chasing stays behind. */
function teleport(x: number, y: number, z: number, yaw: number, name?: string): void {
  hud.curtain();
  safeStand.set(x, y, z);
  adventures.riding = null;
  iceSurf.stop();
  // (Wren's mushroom walk ends here too: its next slice would span the whole jump, 2026-12-13 review.)
  fungus.clear();
  controller.pos = { x, y: y + 0.05, z };
  controller.vel = { x: 0, y: 0, z: 0 };
  controller.mode = 'ground';
  controller.yaw = yaw;
  tpc.yaw = Math.atan2(-Math.cos(yaw), -Math.sin(yaw));
  wasLocked = false;
  for (const c of companions) c.teleport(x, z, world.heightAt(x, z, y));
  combat.resetAggro();
  if (name) hud.announce(name);
  audio.cast();
  portalCooldown = 1.5;
}
combat.loot.onAbsorbed = (rarity) => audio.absorb(rarity);
combat.loot.onGranted = (p) => gotItem(p);
const adventures = new Adventures({
  controller, world: area, hud, audio, inventory, teleport, events, activeRig: () => rigs[party.activeIndex], debuffs: () => combat.debuffs,
  trip: (strength, seconds) => renderer.trip(strength, seconds),
  fight: { spawnBoss: (kind, x, z, yaw) => combat.spawnBoss(kind, x, z, yaw), despawn: (e) => combat.despawn(e), find: (kind) => combat.enemies.find((e) => e.def.kind === kind && e.alive) ?? null },
});
// "The typo wave" (round 11, DhGcxAGzOlX): knock on the drowned church's door in the Glyph Gorge and the typos come
// down the church street, 5, then 15, then 40. Alone or as the host this runs it; a guest's knock asks the host.
const typoWave = new TypoWaveEvent({
  combat, hud,
  has: (kind) => hasBody(ENEMY_DEFS[kind]),
  players: () => [{ x: controller.pos.x, z: controller.pos.z, down: (mp?.net?.downFor ?? null) !== null }, ...(mp?.friendsUp() ?? [])],
  quality: () => qualityLevel ?? 'high',
  coop: () => !!mp?.playing && !mp.versus && (mp.session?.members.length ?? 0) > 1,
  guest: () => !!mp?.coopGuest,
  versus: () => !!mp?.versus,
  send: (st, at) => mp?.worldEvent('typos', st, at, ASCII.id),
  pay: (n) => adventures.wallet.pay(n),
  give: (id) => adventures.wallet.give(id),
  sound: (what) => { if (what === 'knock') audio.thud(); else if (what === 'wave') audio.roar(); else audio.cast(); },
});
adventures.tracked = () => typoWave.tracker();
area.interactables.push({ pos: new Vector3(TYPO_DOOR.x, ASCII.y, TYPO_DOOR.z), range: TYPO_DOOR.range, zone: ASCII.id, label: () => typoWave.label(), act: () => typoWave.knock() });
// "Typos infect" (round 11, Dg-6zsGzvl-): by the Gorge's dark pond two pilgrims in full colour are run down by typos
// and overwritten into text from the bite outward; stop a pilgrim's biters in time and he lives. Alone or as the host
// this runs it; a guest plays the host's scene for the eye ('typo-infect' world events). Its bodies and its spill are
// in the Gorge's own group: gone from view with the Gorge.
const gorge = area.realmGroup(ASCII.id) ?? scene;
const letterSpill = new LetterSpill(qualityLevel ?? 'high');
gorge.add(letterSpill.root);
// (Spilled letters are blood in the text. The pool: red characters on dark red. The beads in the air and their marks
// on the ground: red characters with nothing behind them. AsciiPass, SPILL_LEVEL.)
letterSpill.register(renderer.plainMask);
// (Marked bodies are characters like everything else in the text world, whole cells: the playtest of 2026-12-27.
// renderer.setPlainText(false) draws them as the scene's own pixels again; those are cut out by their own outline,
// which has cleaner edges than whole glyph cells.)
renderer.setPlainOutline(true);
const infectMob = (e: InfectMob) => combat.enemies.find((x) => x === e) ?? null;
/** How far the text world's colours are drained (AsciiPass DRAIN): the typos are about. */
let textDrain = 0;
/** Every living typo, marked in the text world's mask: a figure of letters in its own colours (AsciiPass TYPO_INK). */
const typoMarks = new TypoMarks(renderer.plainMask);
/** The heroes are the living there: whole and in their own colours while the place is text (the Glyph Gorge). */
const inTextWorld = (): boolean => area.realm === 'ascii';
for (const r of rigs) livingMark(renderer.plainMask, r.root, inTextWorld);
const typoInfect = new TypoInfectScene({
  combat: {
    callUp: (def, x, z, hunt) => combat.callUp(def, x, z, hunt),
    despawn: (e) => { const m = infectMob(e); if (m) combat.despawn(m); return !!m; },
    present: (e) => infectMob(e) !== null,
    enemyByNet: (id) => combat.enemyByNet(id),
  },
  mask: renderer.plainMask,
  spill: letterSpill,
  // (Each takes a typo's own light as he goes to text: the text of him reads as theirs does, and the swap is not seen.)
  body: (model) => new ScriptedBody(model, gorge, { glow: ENEMY_DEFS[INFECT_TURNED[0]].glow, tint: INFECT_TURNED.map((k) => ENEMY_DEFS[k]).find((d) => d.model === model)?.tint }),
  groundAt: (x, z) => world.heightAt(x, z, ASCII.y + 0.5),
  hud,
  has: (kind) => hasBody(ENEMY_DEFS[kind]),
  players: () => [{ x: controller.pos.x, z: controller.pos.z, down: (mp?.net?.downFor ?? null) !== null }, ...(mp?.friendsUp() ?? [])],
  quality: () => qualityLevel ?? 'high',
  waveRunning: () => typoWave.wave.active,
  guest: () => !!mp?.coopGuest,
  versus: () => !!mp?.versus,
  now: () => mp?.hostSeconds() ?? performance.now() / 1000,
  send: (st, at) => mp?.worldEvent('typo-infect', st, at, ASCII.id),
  pay: (n) => adventures.wallet.pay(n),
  preload: () => { for (const id of INFECT_VICTIMS) void loadModel(id); },
});
area.hooks.events = events;
area.hooks.snailBody = () => combat.enemies.find((e) => e.def.kind === 'moonsnail');
// The lost crown on the active hero's head: under the top of the head where the rig has one, on Orlan's hat cone.
area.hooks.crownSeat = (out) => {
  const r = rigs[party.activeIndex];
  const top = r.model?.bone(/headtop_end$/i);
  if (top) { top.getWorldPosition(out); out.y = crownBase(out.y); return true; }
  r.root.getWorldPosition(out);
  out.y += CROWN.hatRest * r.root.scale.y;
  return true;
};
/**
 * The folk near the hero, as bodies he cannot walk through (Solid.npcBody; the playtest of 2026-12-26: he ran through a
 * townsman of the Sunken City).
 */
const folkNear: PushBody[] = [];
/** (The bodies handed out, kept: the same few are filled again every frame.) */
const folkPool: PushBody[] = [];
function npcBodies(): PushBody[] {
  folkNear.length = 0;
  const c = controller.pos;
  for (const n of area.npcs) {
    const at = n.object.position;
    if (Math.abs(at.x - c.x) > 12 || Math.abs(at.z - c.z) > 12) continue;
    const spare = (folkPool[folkNear.length] ??= { pos: at, r: 0, alive: true });
    const b = npcBody(n, (MODELS[n.def.model]?.height ?? 1.8) * (n.object.scale.y || 1), spare);
    if (b) folkNear.push(b);
  }
  return folkNear;
}
/** NPCs and ordinary mobs near the camera, as standing capsules (bosses stay solid: they are what you look at). */
const occluderList: Occluder[] = [];
function occluderBodies(): Occluder[] {
  occluderList.length = 0;
  const c = camera.position;
  const near = (x: number, z: number) => Math.abs(x - c.x) < 30 && Math.abs(z - c.z) < 30;
  for (const n of area.npcs) {
    if (!near(n.pos.x, n.pos.z)) continue;
    const s = n.object.scale.y || 1;
    occluderList.push({ object: n.object, x: n.pos.x, y: n.pos.y, z: n.pos.z, r: 0.45 * s, h: (MODELS[n.def.model]?.height ?? 1.8) * s });
  }
  for (const e of combat.enemies) {
    if (!e.alive || e.def.boss || e.def.bodyRadius > 1.5 || !near(e.pos.x, e.pos.z)) continue;
    occluderList.push({ object: e.object, x: e.pos.x, y: e.pos.y, z: e.pos.z, r: e.def.bodyRadius, h: e.def.height });
  }
  return occluderList;
}
/** Sir Bonesworth's crown on the active hero's head (the head slot). */
function crownWorn(): boolean { return inventory.headOf(party.active.id)?.itemId === 'bonesworth-crown'; }
// It shows there wherever the hero goes (a friend's is drawn by RemotePlayers from the GEAR bit).
let heroCrown: Object3D | null = null;
const heroCrownAt = new Vector3();
let heroCrownSpin = 0;
function updateHeroCrown(dt: number): void {
  const on = crownWorn();
  if (on && !heroCrown) {
    const g = gearGltf('giant-crown');
    if (g) { const fit = new Group(); fit.scale.setScalar(CROWN_FIT); fit.add(new ModelRig('giant-crown', g).root); heroCrown = fit; scene.add(fit); }
  }
  if (!heroCrown) return;
  heroCrown.visible = on;
  if (!on) return;
  heroCrownSpin += dt * 0.3;
  // Fitted to the skull and tilting with the head (render/CrownFit); Orlan has no head bone: on his hat cone.
  const r = rigs[party.activeIndex];
  if (r.model && fitCrown(r.model.root, heroCrown, heroCrownSpin, 0.05)) return;
  area.hooks.crownSeat?.(heroCrownAt);
  heroCrown.position.copy(heroCrownAt);
  heroCrown.rotation.set(0.03, heroCrownSpin, 0.04);
}
area.hooks.soundWanted = () => adventures.quests.stage('sound') === 'active';
area.hooks.foundSound = () => adventures.foundSound();
area.hooks.teleport = teleport;
area.hooks.door = () => audio.door();
area.hooks.trip = (strength, seconds) => renderer.trip(strength, seconds);
area.hooks.shoot = (from, s) => combat.hostileShot(from, s);
area.hooks.hurt = (atk, poison) => combat.hazard(atk, poison);
area.hooks.mire = (seconds) => combat.mire(seconds);
// Shootable things in the world (sky eyes, the eye pool), and the prize for shooting every sky eye.
combat.targets.push(...area.shotTargets);
area.hooks.reward = (what, line) => {
  // The Moon Throne Hall (CastleHall.ts, ThroneKeeper): Sir Bonesworth keeps the throne and the crown.
  if (what === 'keeper') { audio.clatter(); hud.announce(`Sir Bonesworth: ${line}`, { seconds: 3.2 }); return; }
  if (what === 'crown') {
    // He throws the crown onto your head: gold rains, the moon laughs.
    audio.clatter();
    audio.jackpot();
    const at = new Vector3(controller.pos.x, controller.pos.y + 2.2, controller.pos.z);
    for (const col of [0xffc23a, 0xffe08a, 0xfff4d0]) combatFx.sparks(at, new Vector3(0, 1, 0), 26, col, 6, 1.2);
    hud.announce(`Sir Bonesworth: ${line}`, { seconds: 3.6 });
    return;
  }
  if (what === 'throne') {
    // The throne: a whoopee cushion that launches its king into the air; then it heals the party.
    audio.fart();
    // (Thrown like a mushroom bounce: without `bouncing` the short-hop cut ate the launch, jump not being held.)
    controller.vel.y = 14;
    controller.mode = 'air';
    controller.modeTime = 0;
    controller.bouncing = true;
    combat.healActive(1e6);
    renderer.trip(0.4, 4);
    combatFx.dust(new Vector3(controller.pos.x, controller.pos.y, controller.pos.z), 2.5);
    hud.announce(line ? `Sir Bonesworth: ${line}` : 'The castle knows its king tonight', { seconds: 3.4 });
    return;
  }
  if (what !== 'eyes') return;
  events.emit({ kind: 'feat', what: 'skyeye' });
  combat.loot.spawn([{ kind: 'shards', amount: 60 }, { kind: 'item', itemId: 'moon-dew', count: 2 }], new Vector3(controller.pos.x, controller.pos.y + 1, controller.pos.z));
  hud.announce('The sky blinks first · 60 coins');
  audio.loot(4);
};
area.hooks.board = (boat) => { adventures.board(boat); audio.footstep(); hud.announce('Aboard · F talk · SPACE jump off'); };
adventures.openRowers = () => {
  const node = adventures.talk('rowers');
  if (node) { events.emit({ kind: 'talk', npc: 'rowers' }); openPanel(() => hud.dialogue({ name: 'The Rowers', title: 'Two Knights and a Boat' }, node, sayLine('rowers'))); }
};

// --- panels ---
function openPanel(fn: () => void): void {
  input.unlock();
  input.uiOpen = true;
  haltController(controller);
  fn();
  hud.setLocked(false);
}
function closePanel(): void {
  audio.close();
  hud.close();
  talking = null;
  input.uiOpen = false;
  // (Escape does not count as a user gesture: the lock may be refused, and the click-to-resume prompt shows.)
  canvas.requestPointerLock()?.catch?.(() => {});
}
hud.bind({
  onBuy: (itemId, price) => {
    const who = talking?.def.id ?? 'shop';
    const key = `${who}:${itemId}`;
    const left = shopLeft.get(key) ?? 5;
    if (left <= 0) { hud.announce('Sold out'); return false; }
    if (!inventory.spend(price)) return false;
    shopLeft.set(key, left - 1);
    inventory.add(itemId);
    events.emit({ kind: 'trade', what: 'buy', item: itemId });
    audio.coins(3);
    hud.announce(`${ITEMS[itemId].name} acquired`);
    return true;
  },
  onSell: (uid, count) => { const item = inventory.entries.find((x) => x.uid === uid)?.itemId; const gain = inventory.sell(uid, count); if (gain > 0) audio.coins(2); if (gain > 0 && item) events.emit({ kind: 'trade', what: 'sell', item }); },
  onHire: (npc) => { const r = hireNpc(npc); return r === 'none' ? 'poor' : r; },
  onEquip: (uid) => {
    const me = party.active;
    const ok = inventory.equip(uid, me.id, me.weapon);
    if (ok) { weaponGlows(); audio.click(); const e = inventory.entries.find((x) => x.uid === uid)!; hud.announce(`${me.name} wields ${ITEMS[e.itemId].name}`); events.emit({ kind: 'trade', what: 'equip', item: e.itemId }); }
    return ok;
  },
  onCharm: (uid) => {
    const me = party.active;
    if (inventory.charmOf(me.id)?.uid === uid) inventory.unequipCharm(me.id);
    else if (inventory.equipCharm(uid, me.id)) { const e = inventory.entries.find((x) => x.uid === uid)!; hud.announce(`${me.name} wears ${ITEMS[e.itemId].name}`); }
    audio.click();
  },
  onHead: (uid) => {
    const me = party.active;
    if (inventory.headOf(me.id)?.uid === uid) inventory.unequipHead(me.id);
    else if (inventory.equipHead(uid, me.id)) { const e = inventory.entries.find((x) => x.uid === uid)!; hud.announce(`${me.name} wears ${ITEMS[e.itemId].name}`); }
    audio.click();
  },
  onUse: (uid) => {
    const e = inventory.entries.find((x) => x.uid === uid);
    if (!e) return false;
    const d = ITEMS[e.itemId];
    if (d.kind !== 'consumable') return false;
    if (d.heal) combat.healActive(d.heal);
    if (d.frenzy) combat.applyFrenzy(d.frenzy);
    inventory.remove(e.itemId, 1);
    return true;
  },
  onDrop: (uid) => {
    const e = inventory.entries.find((x) => x.uid === uid);
    if (!e || e.equippedBy || ITEMS[e.itemId].kind === 'key') return;
    inventory.remove(e.itemId, 1);
    combat.loot.spawn([{ kind: 'item', itemId: e.itemId, count: 1 }], new Vector3(controller.pos.x, controller.pos.y + 1, controller.pos.z));
  },
  onClose: () => closePanel(),
  onReplay: (id) => { const m = memoryById(id as MemoryId); if (m && memories.has(m.id)) flashbacks.play(reelOf(m, heroName(m.hero))); },
}, inventory);

function hireNpc(def: NpcDef, free = false): 'ok' | 'full' | 'poor' | 'none' {
  if (!def.hire) return 'none';
  if (companions.length >= 3 || companions.some((c) => c.def.id === def.id)) return 'full';
  if (!free && !inventory.spend(def.hire.cost)) return 'poor';
  const post = area.npcs.find((n) => n.def.id === def.id);
  if (post) post.hidden = true;
  let slot = 0;
  while (companions.some((c) => c.slot === slot)) slot++;
  const c = new Companion(def, new Vector3(controller.pos.x, controller.pos.y, controller.pos.z), (x, z, y) => world.heightAt(x, z, y), slot);
  companions.push(c);
  scene.add(c.rig.root, c.rig.trailObject);
  hud.setCompanions(companions.map((x) => x.def.name));
  if (!free) { audio.fanfare(); hud.announce(`${def.name} joins you`); events.emit({ kind: 'trade', what: 'hire', item: def.id }); }
  return 'ok';
}

const worldState = new WorldState(events);
// "Who We Were" (v15): the memories won back, their flashbacks waiting to play, and the stage they play on.
const memories = new Memories();
const flashbacks = new Flashbacks();
const memoryStage = new MemoryStage(scene);
combat.storyDrop = (kind, lying) => memories.shardDrop(kind, lying);
/** Whether this player was in a session last frame (a session's start sends the memories they bring). */
let wasTogether = false;
/** The hero a memory belongs to, by name (Sir Aldric, Wren, Orlan). */
const heroName = (id: string): string => ROSTER.find((r) => r.id === id)?.name ?? id;
/**
 * A memory comes back: its flag for the dialogue, the flashback, and the main story moves on once all nine are back.
 * `mine`: this player picked its shard up (then everyone else is told); `watch`: play the flashback.
 */
function winMemory(id: MemoryId, mine: boolean, watch = true): void {
  if (!memories.unlock(id)) return;
  const m = memoryById(id)!;
  worldState.mark(`mem-${id}`);
  if (mine) mp?.worldEvent(`mem-${id}`, 'won');
  if (watch) flashbacks.play(reelOf(m, heroName(m.hero)));
  else hud.announce(`Memory back: ${m.title}`, { seconds: 2.5 });
  if (memories.complete) events.emit({ kind: 'feat', what: 'memories' });
}
const story = new Story({
  quests: adventures.quests,
  state: worldState,
  events,
  wallet: adventures.wallet,
  dw: adventures.dw,
  trade: () => {},
  hire: (id) => { const npc = area.npcs.find((n) => n.def.id === id); return npc ? hireNpc(npc.def) : 'none'; },
  dismiss: (id) => { const c = companions.find((x) => x.def.id === id); if (!c) return false; dismiss(c); return true; },
  isHireable: (id) => !!area.npcs.find((n) => n.def.id === id)?.def.hire,
  isFollowing: (id) => companions.some((c) => c.def.id === id),
  hasShop: (id) => !!area.npcs.find((n) => n.def.id === id)?.def.shop,
  follow: (id) => {
    const npc = area.npcs.find((n) => n.def.id === id);
    if (!npc || id !== 'bride') return;
    // (Asked at the after-party: everyone goes home first, she walks from her own sand.)
    concert.disperse();
    // There and held there: the second leg is the same spot, so she stops at the shore.
    npc.walk([[npc.pos.x, npc.pos.z], [BRIDE_SHORE.x, BRIDE_SHORE.z], [BRIDE_SHORE.x + 0.01, BRIDE_SHORE.z]], 1.6);
    hud.announce('The Pale Bride walks to where the sand ends');
  },
  npcsNear: (x, z, r) => area.npcs
    .filter((n) => !n.hidden && Math.hypot(n.pos.x - x, n.pos.z - z) < r)
    .map((n) => ({ id: n.def.id, bubble: (text: string) => {
      n.bubble(text);
      // A bark is babbled too, fainter the farther off it is said.
      const d = Math.hypot(n.pos.x - controller.pos.x, n.pos.z - controller.pos.z);
      if (d < 22) babble(n.def.id, text, 0.75 * (1 - d / 22));
    } })),
  playerAt: () => ({ x: controller.pos.x, z: controller.pos.z }),
  hireCost: (id) => area.npcs.find((n) => n.def.id === id)?.def.hire?.cost,
  companions: () => companions.length,
  // The books' 'journal:<text>' (review G6): kept in the journal (J), under the quests, and in the save.
  journal: (text) => { if (addNote(worldState.flags, text)) { hud.announce('Noted in the journal (J)', { seconds: 2 }); save.markDirty(); } },
});
adventures.story = story;
/** Where the first open quest points, in this zone (main first, as the journal sorts): the minimap's tick. */
function objective(): { x: number; z: number } | null {
  const z = placeZone();
  return adventures.quests.journal().find((j) => !j.done && j.marker?.zone === z)?.marker ?? null;
}

function placeZone(): Zone {
  const hit = REALMS.find((r) => Math.hypot(controller.pos.x - r.x, controller.pos.z - r.z) < r.radius);
  return (hit?.id ?? 'island') as Zone;
}
/** The island's snowfields (the Frost March): a song and an air of their own (Score, Ambience). */
function placeDistrict(zone: Zone): string | null {
  return zone === 'island' && LAYOUT.snowZones.some((z) => Math.hypot(controller.pos.x - z.x, controller.pos.z - z.z) < z.radius) ? 'frost' : null;
}
const openedChests = new Set<string>();
const chestProps = new Map<string, Object3D>();
function hereSpot(): Spot { return { zone: placeZone(), x: controller.pos.x, y: controller.pos.y, z: controller.pos.z, yaw: controller.yaw }; }
function spawnSpot(): Spot { return { zone: 'island', x: SPAWN.x, y: world.heightAt(SPAWN.x, SPAWN.z, 999), z: SPAWN.z, yaw: controller.yaw }; }
function snapshot(): SaveV1 {
  const hp: Record<string, number> = {};
  for (const [id, n] of combat.hp) hp[id] = n;
  return {
    v: 1, t: Date.now(),
    // (Never the Pit: a refresh mid-session used to put a co-op guest back in the arena; 2026-11-21.)
    ...(() => { const w = worldSpot(hereSpot(), lastOutside, spawnSpot()); return { zone: w.zone as Zone, pos: { x: w.x, y: w.y, z: w.z }, yaw: w.yaw }; })(),
    hero: party.active.id, hp, inventory: inventory.snapshot(),
    quests: adventures.quests.snapshot(), slain: adventures.quests.slain(),
    flags: worldState.snapshot().flags, state: worldState.snapshot(), progress: { xp: progress.xp, level: progress.level },
    bosses: { ...bosses }, chests: [...openedChests], companions: companions.map((c) => c.def.id), newGamePlus,
    titles: titles.snapshot(),
    titleProgress: titles.progress(),
    memories: memories.toSave(),
  };
}
let newGamePlus = false;
/** Silly titles earned (game/Hype.ts): restored from the save. */
let titles = new Titles();
/** Experience for the party: the pop over the bar, and a level's moment when it crosses one. */
function gainXp(n: number): void {
  if (progress.level >= MAX_LEVEL || !(n > 0)) return;
  hud.xpPop(n);
  if (progress.add(n) > 0) {
    combat.level = progress.level;
    hud.setParty(ROSTER, party.activeIndex, fallen(), progress.level);
    hud.announce(`Level ${progress.level}`);
    // The level's moment: a fanfare, a gold ring and a shower of sparks round the hero, the hype man shouting it.
    audio.levelUp();
    hud.hype(`LEVEL UP!`, 6);
    const at = new Vector3(controller.pos.x, controller.pos.y + 0.2, controller.pos.z);
    combatFx.shock(at, 0xffc23a, 9);
    combatFx.sparks(at.clone().setY(at.y + 1), new Vector3(0, 1, 0), 40, 0xffd870, 8, 1.4);
    renderer.pulse(0.45);
    events.emit({ kind: 'feat', what: 'levelup', level: progress.level });
  }
  showXp();
  save.markDirty();
}
/** The experience bar: how far into this level. */
function showXp(): void { hud.setXp(progress.level >= MAX_LEVEL ? 1 : progress.xp / xpFor(progress.level)); }
/** What each hero wields shows in the hand: the blade takes the item's colour. */
function weaponGlows(): void {
  ROSTER.forEach((c, i) => {
    const e = inventory.equipped(c.id);
    rigs[i].setWeaponGlow(e ? ITEMS[e.itemId].color ?? null : null);
  });
}

function applySave(s: SaveV1): void {
  inventory.restore(s.inventory);
  weaponGlows();
  adventures.quests.restore(s.quests);
  adventures.quests.restoreSlain(s.slain);
  if (s.state && typeof s.state === 'object') worldState.restore(s.state as Parameters<WorldState['restore']>[0]);
  progress.xp = s.progress.xp;
  progress.level = s.progress.level;
  titles = new Titles(s.titles ?? [], s.titleProgress ?? {});
  memories.load(s.memories ?? []);
  for (const id of memories.toSave()) worldState.mark(`mem-${id}`);
  // (A save from before v15: the bosses it had slain leave their shards where they stood, or at the Stone Head.)
  // (Never twice: a shard already lying there is left alone. A raised boss, the Sap-Chucker on his pavilion, leaves
  // his up there.)
  const lying = combat.loot.pickups.map((p) => (p.drop.kind === 'item' ? p.drop.itemId : ''));
  for (const m of memories.owed(new Set(s.slain))) {
    const drop = memories.shardDrop(m.boss, lying);
    if (!drop) continue;
    const sp: { x: number; z: number; sitY?: number } = ENEMY_SPAWNS.find((e) => e.kind === m.boss) ?? { x: LAYOUT.head.x, z: LAYOUT.head.z + 14 };
    combat.loot.spawn([drop], new Vector3(sp.x, (sp.sitY !== undefined ? world.heightAt(sp.x, sp.z, sp.sitY + 2) : world.heightAt(sp.x, sp.z)) + 1, sp.z));
  }
  // (A save that holds the crown but not The Crown, from before the crown carried it: back now, without the reel.)
  for (const m of memories.carried((id) => inventory.count(id) > 0 || (id === 'bonesworth-crown' && worldState.flags.has('crown-won')))) winMemory(m.id, false, false);
  if (memories.complete) events.emit({ kind: 'feat', what: 'memories' });
  showXp();
  openedChests.clear();
  for (const id of s.chests) openedChests.add(id);
  for (const [id, n] of Object.entries(s.hp)) combat.hp.set(id, n);
  newGamePlus = s.newGamePlus;
  combat.level = progress.level;
  if (newGamePlus) combat.beginPlus();
  for (const k of Object.keys(bosses)) delete bosses[k];
  Object.assign(bosses, s.bosses);
  for (const e of combat.enemies) {
    const rec = bosses[e.def.kind];
    if (!rec) continue;
    const elapsed = (Date.now() - rec.slainAt) / 1000;
    if (elapsed < e.def.respawn) { e.hp = 0; e.brain.kill(); e.deadFor = elapsed; }
  }
  for (const [id, obj] of chestProps) setHidden(obj, openedChests.has(id));
  for (const id of s.companions) { const npc = area.npcs.find((n) => n.def.id === id); if (npc) hireNpc(npc.def, true); }
  // (A save from inside the Pit, made before 2026-11-21, opens at the spawn: never in the arena.)
  { const w = worldSpot({ zone: s.zone, x: s.pos.x, y: s.pos.y, z: s.pos.z, yaw: s.yaw }, null, spawnSpot()); teleport(w.x, w.y, w.z, w.yaw); }
  afterRestore({ quests: adventures.quests, adventures, ending });
}
let resumed = false;
/** The save comes back on the first click into the game, or when a multiplayer match starts (before it places you). */
function resume(): void {
  if (resumed) return;
  resumed = true;
  const stored = save.load();
  if (stored) applySave(stored);
}

function chestReady(id: string): boolean {
  const at = openedAt.get(id);
  if (at === undefined) return true;
  if (playTime - at < CHEST_RESPAWN) return false;
  openedAt.delete(id);
  openedChests.delete(id);
  const prop = chestProps.get(id);
  if (prop) setHidden(prop, false);
  return true;
}
/** Opens a chest where its prop stands (`at`: levelSpot may have moved it up to 4 m off the table's spot). */
function openChest(c: ChestDef, at: { x: number; y: number; z: number }): void {
  if (!chestReady(c.id)) return;
  openedChests.add(c.id);
  openedAt.set(c.id, playTime);
  const { x, y, z } = at;
  // Its moment: the creak, the lid, the coins; a gold burst and a little shake.
  audio.chest();
  combatFx.sparks(new Vector3(x, y + 0.8, z), new Vector3(0, 1, 0), 34, 0xffc23a, 7, 1.2);
  combatFx.flash(new Vector3(x, y + 0.8, z), 0xffd870, 2.2);
  tpc.shake(0.25);
  if (c.kind === 'mimic') {
    combat.wake('bucket', x, z);
    hud.announce('The hoard stands up');
  } else {
    combat.loot.spawn(rollDrops(c.table.map((d) => ({ itemId: d.itemId, chance: d.chance })), c.shards), new Vector3(x, y + 0.6, z));
    hud.announce(c.kind === 'cache' ? 'A cache' : 'A hoard');
  }
  setHidden(chestProps.get(c.id)!, true);
  events.emit({ kind: 'feat', what: 'chest' });
  save.write(snapshot());
}
for (const c of CHESTS) {
  const id = c.kind === 'cache' ? 'barrel' : 'coin-block';
  // On level ground all under it (it sat on a post's top on the Vale castle's shelf), moved up to 4 m to find it.
  const spot = levelSpot((x, z) => world.heightAt(x, z), c.x, c.z, c.kind === 'cache' ? 0.5 : 0.8, 4);
  const placed = modelLandmark(id, spot.x, spot.z, spot.y, { yaw: 0.4 });
  area.adopt(c.zone === 'island' ? null : c.zone, placed.object);
  chestProps.set(c.id, placed.object);
  area.heights.add(...placed.footprints);
  area.interactables.push({
    pos: placed.root.position, range: 2.6, zone: c.zone === 'island' ? null : c.zone,
    label: () => chestReady(c.id) ? (c.kind === 'cache' ? 'Open the cache' : 'Open the hoard') : null,
    act: () => openChest(c, spot),
  });
}
const hoardGlints = new Glints(16, 8);
scene.add(hoardGlints.group);
for (const c of CHESTS) if (c.kind === 'hoard') hoardGlints.add(chestProps.get(c.id)!.position, new Vector3(0, 0.8, 0), 0.45);

// The Drowned Bell, in the lane behind the Fish King's throne: there only while he is asking for it.
const BELL_AT = new Vector3(-1000, -46.6, -92);
const bellProp = modelLandmark('hanging-lantern', BELL_AT.x, BELL_AT.z, BELL_AT.y - 0.6, { collider: 'none' });
const bellGlow = glowSprite(0x37f5ff, 3.2, 0.7, false);
bellGlow.position.y = 0.6;
bellProp.root.add(bellGlow);
area.adopt('sunken', bellProp.object);
bellProp.object.visible = false;
const bellWanted = () => adventures.quests.stage('bell') === 'active' && !inventory.has('drowned-bell');
area.interactables.push({
  pos: BELL_AT, range: 3, zone: 'sunken',
  label: () => (bellWanted() ? 'Take the Drowned Bell' : null),
  act: () => {
    inventory.add('drowned-bell', 1);
    events.emit({ kind: 'loot', item: 'drowned-bell', rarity: 4 });
    hud.announce('The Drowned Bell');
  },
});
// The Pale Bride's walk ends here: she hears the bells once the bell is out of the lane.
const BRIDE_SHORE = { x: 56, z: 68 };
function storyProps(): void {
  bellProp.object.visible = bellWanted();
  if (adventures.quests.stage('bride') !== 'walking') return;
  const bride = area.npcs.find((n) => n.def.id === 'bride');
  if (bride && Math.hypot(bride.pos.x - BRIDE_SHORE.x, bride.pos.z - BRIDE_SHORE.z) < 1.5) adventures.quests.step('bride', 'done', adventures.wallet);
}

const ambience = new Ambience(audio);
/** Torches, falls, fountains and the stream heard where they are (audio/Emitters). */
const emitters = new Emitters(audio);
const concert = new Concert({
  area, camera, fx: combatFx,
  enemies: () => combat.enemies as unknown as ReadonlyArray<{ object: { visible: boolean }; brain: { p: { aggroRange: number } }; pos: { x: number; z: number } }>,
  place: (x, y, z) => teleport(x, y, z, -Math.PI / 2),
  heightAt: (x, z, y) => world.heightAt(x, z, y),
});
const awakenFrom = new Vector3();
/** Where the camera ends its ride: before the Stone Head's face. */
const AWAKEN_CAM = new Vector3(LAYOUT.head.x, 16, LAYOUT.head.z + 34);
let awakenStarted = false;
/** While the ending lights the sky: 0..1 aurora on top of the place's own. */
let endingAurora = 0;

/** The Stone Head's eyes, the windows, the moon and the aurora as the ending leaves them (or a save made after it). */
function endingLook(look: AwakenLook): void {
  HEAD_LIT.value = look.eyes;
  WINDOWS.value = look.windows;
  moonFace.setCrescent(look.crescent, look.warm);
  endingAurora = look.aurora;
}
const ending = new Ending({
  events,
  // ("Who We Are", v15: the homecoming flashback plays first, then the awakening and the concert.)
  before: (start) => flashbacks.play({ id: 'finale', ...FINALE, onEnd: start }),
  play: (id) => audio.score.play(id as 'ending'),
  awaken: (_t, look) => {
    if (!awakenStarted) { awakenStarted = true; awakenFrom.copy(camera.position); }
    camera.position.lerpVectors(awakenFrom, AWAKEN_CAM, look.dolly);
    camera.lookAt(HEAD_EYES.x, HEAD_EYES.y, HEAD_EYES.z);
    endingLook(look);
  },
  look: (look) => endingLook(look),
  concert: () => concert.start(),
  concertTick: (t, dt) => concert.tick(t, dt),
  bubble: (text) => area.npcs.find((n) => n.def.id === 'cup-gnome')?.bubble(text),
  titleCard: (artist, title, seconds) => hud.announce(`${artist} · ${title}`, { seconds, priority: 1 }),
  credits: (lines, button, onContinue) => hud.credits(lines, button, onContinue),
  leftParty: () => Math.hypot(controller.pos.x - GALAXY.x, controller.pos.z - GALAXY.z) > GALAXY.radius,
  disperse: () => concert.disperse(),
  onPlus: () => { newGamePlus = true; combat.beginPlus(); hud.announce('New Game+'); if (resumed) save.write(snapshot()); },
});
const newGameGuard = new NewGameGuard();
let newGameDisarm: ReturnType<typeof setTimeout> | undefined;
function startNewGame(): void {
  // Asked twice, never in a session (NewGameGuard): the first press arms it, the second within 3 s goes.
  const r = newGameGuard.press(performance.now() / 1000, game.online);
  if (r === 'no') { hud.announce('Leave the session first', { seconds: 1.6 }); return; }
  clearTimeout(newGameDisarm);
  if (r === 'arm') {
    hud.newGameArmed(true);
    newGameDisarm = setTimeout(() => hud.newGameArmed(false), NEW_GAME_ARM * 1000);
    return;
  }
  // (The playtest of 2026-11-22: "start new game just continues the current one". Clearing the save left this run's
  // world in memory, and its next autosave wrote it straight back. Now the save goes for good and the page starts
  // again from nothing.)
  save.wipe();
  location.reload();
}
hud.setOnNewGame(startNewGame);
hud.setSavePresent(save.has());
// (Never before the player has entered: the zone event at startup would overwrite the save with a blank game.)
// Swung at within reach, an NPC steps back.
events.on('feat', (e) => { if (e.what === 'attack') for (const n of area.npcs) if (!n.def.invisible) n.startle(controller.pos); });
// Bystanders react (models/Emotes.ts): a cheer or a dance at a kill near them, the YMCA for a boss, a shrug when the
// party falls, a cheer for a level.
const bystanders = (at: { x: number; z: number }, r: number) => area.npcs.filter((n) => !n.hidden && Math.hypot(n.pos.x - at.x, n.pos.z - at.z) < r);
events.on('kill', (e) => { for (const n of bystanders(e.at, e.boss ? 80 : 18)) n.react(e.boss ? 'boss' : 'kill'); });
events.on('wipe', () => { for (const n of bystanders(controller.pos, 30)) n.react('wipe'); });
events.on('feat', (e) => { if (e.what === 'levelup') for (const n of bystanders(controller.pos, 30)) n.react('levelup'); });
// A quest finished: the fanfare and a shout (the banner is Story's).
events.on('quest', (e) => { if (questNode(e.id)?.stages[e.stage]?.terminal) { audio.fanfare(); hud.hype('Quest complete!', 4); gainXp(xpForQuest(progress.level)); } });
// Silly titles (game/Hype.ts): a toast and a kazoo.
events.onAny((e) => {
  const t = titles.on(e);
  if (!t) return;
  hud.titleEarned(t.title, t.quip);
  audio.tada();
  save.markDirty();
});
events.on('zone', () => { if (resumed) save.write(snapshot()); });
events.on('quest', () => { if (resumed) save.write(snapshot()); });

window.addEventListener('keydown', (e) => {
  // (Held keys repeat: a held digit would pick choice after choice, a held I would flicker the bag.)
  // (Typing a room code or a chat line is not pressing N for a new game.)
  if (e.repeat || isTyping(e)) return;
  if (e.code === 'KeyN' && !input.locked && hud.panel === 'none') { startNewGame(); return; }
  const digit = /^Digit([1-9])$/.exec(e.code);
  if (digit && hud.pickChoice(Number(digit[1]))) return;
  if (e.code === 'KeyJ' && hud.panel === 'none') { openPanel(() => hud.journal([...adventures.quests.journal(), ...noteEntries(worldState.flags)], MEMORIES.map((m) => ({ id: m.id, title: m.title, hero: heroName(m.hero), gist: m.gist, back: memories.has(m.id) })))); return; }
  if (e.code === 'KeyI') {
    if (hud.panel === 'inventory') closePanel();
    else if (hud.panel === 'none') openPanel(() => hud.inventoryPanel());
  } else if (e.code === 'Escape' && hud.panel !== 'none') closePanel();
});
const unlockAudio = () => audio.unlock();
window.addEventListener('mousedown', unlockAudio);
window.addEventListener('keydown', unlockAudio);
// The title screen's music (the intro sample, then the loop) from the moment the game opens until play begins.
// Most browsers keep sound off until the first click or key press: that first press only starts the music, and the
// next click enters the game.
let titleMusic = !debugAt && audio.hasMusic('title-intro', 'title-loop');
if (titleMusic) {
  audio.unlock();
  audio.title(true);
  if (audio.suspended) { input.hold = true; hud.setPress('CLICK TO BEGIN'); }
}
// (A save always shows on the title: the block above runs only when licensed title music ships.)
if (!input.hold && !debugAt && save.has()) hud.setPress('CLICK TO CONTINUE · N NEW GAME');

// Title cinematic: a slow dolly up the causeway toward the head while the pointer is not locked.
const HEAD_EYES = new Vector3(LAYOUT.head.x, terrain.heightAt(LAYOUT.head.x, LAYOUT.head.z) - 3 + LAYOUT.head.height * 0.69, LAYOUT.head.z);
let cinematicT = 0;
let wasLocked = false;
/** The realm pause: a slow circle of the hero (radians per second), and the camera rig's pitch and distance for it. */
const ORBIT = { rate: 0.12, pitch: 0.22, distance: 6 };
/** The gameplay camera's pitch and distance while the orbit borrows the rig; put back on relock (its yaw stays where the orbit left it: no pop). */
let orbitFrom: { pitch: number; distance: number } | null = null;
function endOrbit(): void {
  if (!orbitFrom) return;
  tpc.pitch = orbitFrom.pitch;
  tpc.distance = orbitFrom.distance;
  orbitFrom = null;
}

window.addEventListener('resize', () => {
  renderer.resize(window.innerWidth, window.innerHeight);
  camera.aspect = renderer.aspect;
  camera.updateProjectionMatrix();
});

const HARVEST = new Set(['wood', 'plank', 'stone']);

/** A one-each item this player has, or has asked the host for already: left on the ground for a friend. */
function spare(pickup: Pickup): boolean {
  if (pickup.drop.kind !== 'item') return false;
  const id = pickup.drop.itemId;
  return leftForFriends(ITEMS[id], inventory.count(id) + askingFor(combat.loot.pickups, id), !!mp?.net);
}

/** Walked onto or picked with F: a shared pickup (co-op) is asked of the host first, and comes back through onGranted. */
function takeItem(pickup: Pickup): void {
  if (pickup.drop.kind !== 'item') return;
  // (One crown each: the host walked over two of the four. The 4-player playtest of 2026-11-22.)
  if (spare(pickup)) return;
  if (!combat.loot.claim(pickup)) return;
  gotItem(pickup);
}

/** An item on the ground becomes the hero's: it flies in, chimes by rarity (a jackpot for the rare ones), is announced. */
function gotItem(pickup: Pickup): void {
  if (pickup.drop.kind !== 'item') return;
  const def = ITEMS[pickup.drop.itemId];
  combat.loot.take(pickup);
  const n = Math.max(1, pickup.drop.count);
  inventory.add(def.id, n);
  if (def.rarity >= 3) { audio.jackpot(); hud.hype(def.rarity >= 4 ? 'JACKPOT' : 'Ooh, shiny', def.rarity + 1); renderer.pulse(0.35); } else audio.loot(def.rarity);
  // (The harvest counts up: "Wood ×3 · 17 in the bag".)
  hud.announce(n > 1 || HARVEST.has(def.id) ? `${def.name} ×${n} · ${inventory.count(def.id)} in the bag` : `${def.name}`);
  events.emit({ kind: 'loot', item: def.id, rarity: def.rarity });
  const mem = memoryOfItem(def.id);
  if (mem) winMemory(mem, true);
}

/** What F would do right now: loot first, then talk; last, a companion you walked up to goes home. */
function interactTarget(): { kind: 'loot'; take: () => void; label: string } | { kind: 'use'; act: () => void; label: string } | { kind: 'talk'; npc: Npc; label: string } | { kind: 'dismiss'; companion: Companion; label: string } | null {
  const p = interactAt.set(controller.pos.x, controller.pos.y, controller.pos.z);
  const pickup = combat.loot.nearest(p, 2.8);
  // (A spare crown for a friend is no F target: it hid the throne and every talk near it. Review 2026-11-22.)
  if (pickup && pickup.drop.kind === 'item' && !spare(pickup)) {
    const def = ITEMS[pickup.drop.itemId];
    return { kind: 'loot', label: `Take ${def.name}`, take: () => takeItem(pickup) };
  }
  const zone = REALMS.find((r) => Math.hypot(p.x - r.x, p.z - r.z) < r.radius)?.id ?? null;
  const use = adventures.interact(zone);
  if (use) return { kind: 'use', label: use.label, act: use.act };
  let best: Npc | null = null;
  let bd = Infinity;
  for (const n of area.npcs) {
    if (n.hidden) continue;
    const d = Math.hypot(n.pos.x - p.x, n.pos.z - p.z);
    if (d < n.talkRange && d < bd && Math.abs(n.pos.y - p.y) < 6) { bd = d; best = n; }
  }
  if (best) return { kind: 'talk', npc: best, label: `Talk to ${best.def.name}` };
  // A companion waiting at your side (you stood still by it, walked up to it and face it; no enemy on its mind): send it home.
  let comp: Companion | null = null;
  let cd = Infinity;
  for (const c of companions) {
    const d = Math.hypot(c.pos.x - p.x, c.pos.z - p.z);
    if (d < cd && c.beside) { cd = d; comp = c; }
  }
  if (comp) return { kind: 'dismiss', companion: comp, label: `Send ${comp.def.name} home` };
  return null;
}

/** Sends a companion home: off the scene, back at their post (the hire hid it), hireable again. `fell`: beaten to 0 HP. */
function dismiss(c: Companion, fell = false): void {
  companions.splice(companions.indexOf(c), 1);
  scene.remove(c.rig.root, c.rig.trailObject);
  const post = area.npcs.find((n) => n.def.id === c.def.id);
  if (post) post.hidden = false;
  hud.setCompanions(companions.map((x) => x.def.name));
  hud.unhire(c.def.id);
  audio.click();
  hud.announce(fell ? `${c.def.name} went home` : `${c.def.name} goes home`);
  events.emit({ kind: 'trade', what: 'dismiss', item: c.def.id });
}

/** F: take the loot, use the door or boat (or put the sack down), talk to whoever is near, or send a companion home. */
function pressF(): void {
  // (A PvP match is pure combat: no doors, chests, thrones or talk; F is the teammate revive there.)
  if (mp?.versus) return;
  const t = interactTarget();
  if (t?.kind === 'loot') t.take();
  else if (t?.kind === 'use') t.act();
  else if (t?.kind === 'talk') {
    talking = t.npc;
    audio.talk();
    events.emit({ kind: 'talk', npc: t.npc.def.id });
    // A conversation with choices (quests) when the NPC has one; otherwise its ordinary lines.
    const node = adventures.talk(t.npc.def.id);
    if (node) openPanel(() => hud.dialogue(t.npc.def, node, sayLine(t.npc.def.id)));
    else { t.npc.speak(); openPanel(() => hud.talk(t.npc.def)); }
  } else if (t?.kind === 'dismiss') dismiss(t.companion);
}

const focus = new Vector3();
/** Where the camera looks on the ground (Tab's "in front"), and the locked-on target's middle. */
const lookAhead = new Vector3();
const lockAt = new Vector3();
mp = new Multiplayer({
  scene, camera, game, hud, audio, combat, controller,
  heightAt: (x, z, y) => world.heightAt(x, z, y),
  adopt: (zone, o) => area.adopt(zone, o),
  breakables: area.breakables as never,
  onCleave: (code) => cleave.remote(code),
  dig: (x, z, r, depth, scorch) => { if (depth > 0 && area.craters.crater(x, z, r, depth)) ejecta.spawn(x, world.heightAt(x, z), z, r, depth); if (scorch) area.craters.scorch(x, z, r * 1.1, scorch); },
  teleport: (x, y, z, yaw) => teleport(x, y, z, yaw),
  rigPose: () => {
    const atk = combat.attackProgress;
    const fk = combat.caster.handFlick();
    const hurt = combat.hurtState, dodge = combat.dodgeState, burst = combat.burstState;
    const landed = performance.now() / 1000 - landedAt;
    return {
      ...(atk !== undefined ? { atk, ak: combat.attackKind, sp: combat.castSpellId, ad: combat.attackDuration } : {}),
      ...(combat.charging > 0 ? { ch: 1 as const } : {}),
      ...(burst ? { bu: [burst.kind, burst.t] as [string, number] } : {}),
      ...(hurt ? { hu: [hurt.t, hurt.big ? 1 : 0] as [number, 0 | 1] } : {}),
      ...(dodge ? { dg: dodge.t } : {}),
      ...(combat.carry.hand ? { hold: Math.min(1, combat.carry.hand.t / 0.2) } : {}),
      ...(fk ? { fk: [fk.t, fk.x, fk.z] as [number, number, number] } : {}),
      ...(landed < 2 ? { ld: landed } : {}),
      ...(controller.mode === 'climb' ? { cr: 1 } : {}),
    };
  },
  heroIndex: () => party.activeIndex,
  canSwitch: () => fallen().some((f, i) => !f && i !== party.activeIndex),
  setHero: (i) => {
    if (i === party.activeIndex || !ROSTER[i]) return;
    // (A fallen pick is up again for the game: the session's respawn refills the party anyway.)
    if (fallen()[i]) combat.netRespawn(1);
    party.update(Party.cooldown);
    switchTo(i);
  },
  locked: () => input.locked,
  resume: () => { if (!debugAt) resume(); },
  arenaOn: (on) => { if (on) for (const n of area.npcs) n.standAside(); },
  leaveArena: () => { const w = worldSpot(hereSpot(), lastOutside, spawnSpot()); teleport(w.x, w.y, w.z, w.yaw); },
  gear: () =>
    (fungus.walking ? GEAR.FUNGUS : 0) | (iceSurf.riding ? GEAR.SURF : 0) | (adventures.quests.stage('croak') === 'bagged' ? GEAR.SACK : 0)
    | (crownWorn() ? GEAR.CROWN : 0) | (adventures.riding || CARRIAGE.riding ? GEAR.RIDE : 0) | (CARRIAGE.driving ? GEAR.CART : 0)
    | (poseGuard(combat.burstGuard, combat.wardLeft) ? GEAR.GUARD : 0),
  living: (root) => livingMark(renderer.plainMask, root, inTextWorld),
  gearModel: (kind) => {
    if (kind === 'fungus') return spellModel('giant-mushroom');
    const id = kind === 'sack' ? 'croak-bag' : 'giant-crown';
    const g = gearGltf(id);
    if (!g) return null;
    const rig = new ModelRig(id, g);
    if (kind === 'sack') { rig.root.scale.multiplyScalar(0.85); return rig.root; }
    const fit = new Group();
    fit.scale.setScalar(CROWN_FIT);
    fit.add(rig.root);
    return fit;
  },
  // (A friend's fungus walk drawn here grows from what they stand on: a realm's floor over the void too, 2026-11-22.)
  groundAt: (x, z) => { const r = REALMS.find((q) => Math.hypot(x - q.x, z - q.z) < q.radius); return world.groundUnder(x, z, (r ? r.y : area.ground.heightAt(x, z)) + 0.5); },
  dreamLeft: () => adventures.dreamLeft,
  boats: () => area.boats.map((b) => b.drift?.s() ?? 0),
  followBoats: (s) => area.boats.forEach((b, i) => { if (s[i] !== undefined) b.drift?.follow(s[i]); }),
  rideSeat: (x, z) => {
    if (CARRIAGE.driving || CARRIAGE.friend !== null) {
      const at = CARRIAGE.seat(rideSeatAt);
      if (Math.hypot(x - at.x, z - at.z) < 6) return { x: at.x, y: at.y, z: at.z, yaw: CARRIAGE.heading };
    }
    // In a river boat: the place nearest their pose on this screen's boat (bow or stern; their pose trails it).
    let best: { x: number; y: number; z: number; yaw: number } | null = null, bd = 2.5;
    for (const b of area.boats) for (const st of adventures.boatSeats(b)) {
      const d = Math.hypot(x - st.x, z - st.z);
      if (d < bd) { bd = d; best = st; }
    }
    return best;
  },
  worldEvent: (k, st, at, zone) => {
    // (A memory a friend won back: everyone has it, and watches it unless it is an old one they brought along.)
    if (k.startsWith('mem-')) { const id = k.slice(4) as MemoryId; if (memoryById(id)) winMemory(id, false, st === 'won'); return; }
    // (The typo wave: a guest's knock on the host, the host's wave on its guests.)
    if (k === 'typos') { typoWave.worldEvent(st, at); return; }
    // (Typos infect: the host's scene on its guests.)
    if (k === 'typo-infect') { typoInfect.worldEvent(st, at); return; }
    adventures.worldEvent(k, st, at, zone);
  },
});
// Co-op: what happens to Croak and the crown here, every friend sees (the playtest of 2026-11-21).
adventures.onWorldEvent = (k, st, at) => mp?.worldEvent(k, st, at, REALMS.find((r) => Math.hypot(controller.pos.x - r.x, controller.pos.z - r.z) < r.radius)?.id ?? null);
// Sir Bonesworth (CastleHall, Adventures.challengeKeeper): asked for the throne he rises and fights for it; his crown
// drops as an item worn in the head slot (the playtest of 2026-11-21, round 2).
// (Won once and kept or sold: he has no crown to lose again.)
area.crown.owns = () => inventory.count('bonesworth-crown') > 0 || worldState.flags.has('crown-won');
area.crown.worn = crownWorn;
area.crown.challenge = () => adventures.challengeKeeper();
// F at the throne: a word with him (the playtest of 2026-11-22), in his own babble.
area.crown.talk = (node) => { audio.talk(); openPanel(() => hud.dialogue({ name: 'Sir Bonesworth', title: 'Keeper of the Throne' }, node, sayLine('bonesworth'))); };
area.crown.shake = (k) => tpc.shake(k);
area.crown.rose = () => {
  const s = area.crown.seat;
  audio.clatter();
  if (s) combatFx.dust(new Vector3(s.x, s.y, s.z + 0.6), 2.2);
  tpc.shake(0.35);
};
adventures.dreamClock = () => mp?.friendDreamLeft() ?? null;
adventures.players = () => [controller.pos, ...(mp?.friendsAt() ?? [])];
adventures.guest = () => !!mp?.coopGuest;
{
  const q = new URLSearchParams(location.search);
  const bots = Number(q.get('mpbots'));
  const m = q.get('mode');
  const ar = q.get('arena');
  if (bots > 0) mp.startBots(Math.min(3, bots), m === 'ffa' || m === 'duo' ? m : 'coop', ar === 'pit' || ar === 'throne' || ar === 'plaza' || ar === 'bridge' ? ar : undefined);
}
game
  .add({
    // (The keys pressed this step are cleared even when something in it throws: the loop now carries on past an error,
    // and an uncleared press would fire every step after. Review of 2026-11-23.)
    update(dt) { try { step(dt); } finally { input.endStep(); } },
  });
function step(dt: number): void {
      // (A flashback playing: the hero stands, deaf to the keys, till it is over.)
      // (While Cleave's line is drawn the mouse and the keys are its own, in a session too, where time runs on.)
      const live = input.locked && !flashbacks.active && !cleave.active;
      // (A session begins: the memories this player brings go to everyone, quietly; the host keeps them for late joiners.
      // Here in the fixed step, which a hidden tab still runs.)
      const together = !!mp?.playing;
      if (together && !wasTogether) for (const id of memories.toSave()) mp!.worldEvent(`mem-${id}`, 'had');
      wasTogether = together;
      prevPos.set(controller.pos.x, controller.pos.y, controller.pos.z);
      const { dx, dy } = cleave.active ? { dx: 0, dy: 0 } : input.takeMouseDelta();
      if (live) tpc.rotate(dx, dy);
      party.update(dt);
      // F1-F3 switch hero; 1-9 and 0 pick a slot on the bar; right click casts it at the crosshair, left click is the weapon.
      // (Playing together, everyone keeps the hero they picked in the lobby: playtest 2026-11-20.)
      if (live) for (let i = 0; i < ROSTER.length; i++) if (input.justPressed(`F${i + 1}`)) {
        if (mp?.playing) hud.announce('Your hero is locked while playing together (pick in the lobby)', { seconds: 2 });
        else switchTo(i);
      }
      if (live) for (const code of BAR_CODES) {
        // (Keys 1-9 and 0; Shift: the second page, the reel moves; Alt: the third.)
        if (input.justPressed(code)) spellBar.select(party.active.id, barKey(code, input.isDown('ShiftLeft') || input.isDown('ShiftRight'), input.isDown('AltLeft') || input.isDown('AltRight'))!);
      }
      if (live && input.justPressed('KeyV') && !combat.carry.hand) {
        if (!cleave.begin() && !cleave.active) hud.announce(`Cleave is ready in ${Math.ceil(cleave.cooldown.fraction * CLEAVE_COOLDOWN)} s`, { seconds: 1.2 });
      }
      if (live && input.justPressed('KeyF')) pressF();
      if (live && input.justPressed('KeyE')) pressF();
      // Tab: lock on to the nearest enemy in front of the camera, or let go.
      if (live && input.justPressed('Tab')) combat.toggleLock(tpc.forward(lookAhead));
      const hero = party.active.id;
      const picked = spellBar.selected(hero);
      const slot = BAR[hero][picked];
      combat.barSlot = picked;
      // Right click: a cast (Telekinesis is held instead; so is Sir Aldric's slam while a mob hangs from his fist).
      const holding = combat.carry.hand !== null;
      const mind = live && input.mouseDown(2) && (!!slot?.hold || holding);
      // Hold right click to aim (the preview shows what it will do); let go to cast, Esc to cancel.
      if (!slot?.hold && !holding) {
        const held = aimHold.update(live && input.mouseDown(2), !live || input.justPressed('Escape'), picked);
        if (held.release) spellBuffer.push(held.slot);
      } else aimHold.update(live && input.mouseDown(2), true, picked);
      showAim(hero, picked, dt);
      const buffered = spellBuffer.peek(dt);
      // The aim reaches as far as the spell about to be cast (a buffered one), else the picked one: Earthsplitter's
      // leap range must not stick to every aim after it (Telekinesis' grab, the other heroes).
      const { cast: act, aim: aimAct } = barActs(hero, buffered, picked);
      castRange = aimAct?.kind === 'spell' ? spellRange(SPELLS[hero][aimAct.slot].id) : AIM_RANGE;
      const castsBefore = combat.spellsCast;
      const swing = lmb.update(dt, live && input.mouseDown(0));
      combat.update(dt, {
        attack: swing.attack,
        heavyHeld: swing.heavyHeld,
        heavyRelease: swing.heavyRelease,
        skill: act?.kind === 'skill',
        spell: act?.kind === 'spell' ? act.slot : null,
        burst: act?.kind === 'burst',
        mind,
        dodge: live && input.justPressed('KeyR'),
        grab: live && input.justPressed('KeyG'),
      });
      if (combat.spellsCast !== castsBefore) spellBuffer.done();
      updateHeroCrown(dt);
      liftGlow.update(dt, live && !!slot?.hold && !combat.carry.mind ? combat.carry.glowTarget(dt) : null);
      // Telekinesis held: the beam from his hand to the hold.
      const held = combat.carry.holding();
      const cs = controller;
      mindBeam.update(dt, held ? { from: handAt.set(cs.pos.x + Math.cos(cs.yaw) * 0.5, cs.pos.y + 1.55, cs.pos.z + Math.sin(cs.yaw) * 0.5), to: held.to, r: held.r } : null);
      // (Winding up a heavy he stands; Wren walks slowly with her bow drawn: chargeMove.)
      const chargeK = chargeMove(party.active.id, combat.charging > 0, fungus.walking);
      // (Wren on her mushroom walk keeps going while she shoots.)
      const onTheMove = shootsOnTheMove(party.active.id, fungus.walking) && !combat.isDown;
      rideIce(dt);
      // (On the ice he is carried along it whatever the keys say: the stick steers the ribbon, rideIce.)
      const move = iceSurf.riding ? { x: iceSurf.dirX, z: iceSurf.dirZ } : live && (!combat.busy || onTheMove) && chargeK > 0 ? tpc.moveToWorld(input.moveAxis()) : { x: 0, z: 0 };
      const space = live && input.justPressed('Space');
      typoWave.update(dt);
      // (A bead of the spill far from the eye is drawn a letter's cell wide, or it would fall between the cells.)
      if (letterSpill.live > 0) letterSpill.sight(camera.position, cellAtMetre(camera.fov, renderer.gl.domElement.height, textCell(renderer.gl.getPixelRatio()).w));
      typoInfect.update(dt);
      // (While the typos are upon him, or their scene or their wave runs, the text world drains of its own colour:
      // the living, the infected and blood keep theirs. It comes back when they are dead or he has left them.)
      const typosAbout = typoMarks.sync(combat.enemies, controller.pos);
      textDrain = drainStep(textDrain, typosAbout > 0 || infectSeen(typoInfect.running, controller.pos) || typoWave.on, dt);
      renderer.setTextDrain(textDrain);
      adventures.update(dt);
      worldState.setShards(inventory.shards);
      worldState.setLevel(progress.level);
      worldState.setCompanions(companions.length);
      story.update(dt);
      storyProps();
      playTime += dt;
      shopClock += dt;
      if (shopClock >= 600) { shopClock = 0; shopLeft.clear(); }
      hoardGlints.update(dt);
      // (Not after an error: the world may be half-updated, and a save would keep it broken.)
      if (resumed && !game.faulted) save.tick(dt, snapshot);
      // (The ending's song owns the music until the after-party: no place's song replaces it.)
      audio.score.hold(ending.holdsMusic);
      if (live) { const z = placeZone(), d = placeDistrict(z); audio.score.zone(z, d); ambience.zone(d === 'frost' ? 'frost' : z, dt); }
      // (A dash cast on the ice keeps its own speed: scaled by the surf's it would carry him three times as far.)
      controller.speedScale = iceSurf.riding ? (combat.webbed > 0 ? 0 : controller.dashLeft > 0 ? 1 : SURF.speed / CONTROLLER.walkSpeed)
        : (combat.webbed > 0 ? 0 : combat.slowed > 0 ? 0.6 : combat.mired > 0 ? 0.55 : 1) * combat.carry.carrySlow * chargeK * (fungus.walking ? FUNGUS.run : 1);
      // Co-op: a friend's driving moves this carriage; both on the reins at once, the lower slot drives.
      CARRIAGE.share(mp?.cartDriver() ?? null, mp?.slot ?? 0, dt);
      if (adventures.riding) { if (space) adventures.leaveBoat(); }
      // Driving the carriage: W/S and A/D take the reins, Space climbs down.
      // Riding along beside a friend who drives (co-op): Space climbs down.
      else if (CARRIAGE.riding) {
        if (space) { CARRIAGE.riding = false; controller.vel.y = 5; controller.mode = 'air'; }
        else pinToCarriage();
      }
      else if (CARRIAGE.driving) {
        if (space) { CARRIAGE.driving = false; CARRIAGE.speed = 0; controller.vel.y = 5; controller.mode = 'air'; }
        else CARRIAGE.drive(live ? (input.isDown('KeyW') ? 1 : 0) - (input.isDown('KeyS') ? 1 : 0) : 0, live ? (input.isDown('KeyD') ? 1 : 0) - (input.isDown('KeyA') ? 1 : 0) : 0, dt);
        if (CARRIAGE.driving) pinToCarriage();
      }
      // In a giant's fist: no moving until thrown.
      else if (combat.held) { /* the combat system carries the hero */ }
      else {
      growShrooms(dt);
      // (On the fungus walk or the ice, Space, C and X steer it instead.)
      const steering = fungus.walking || iceSurf.riding;
      const held: ControllerInput = {
        move,
        sprint: !iceSurf.riding && (input.isDown('ShiftLeft') || input.isDown('ShiftRight')),
        jump: space && !combat.busy && !steering,
        jumpHeld: input.isDown('Space') && !steering,
        // Space again in the air takes off; hold Space to climb, C to dive, X to let go (Ctrl+W would close the tab).
        fly: space && !steering,
        ascend: input.isDown('Space') && !steering,
        descend: input.isDown('KeyC') && !steering,
        stopFly: live && input.justPressed('KeyX'),
        hold: combat.busy || combat.charging > 0,
      };
      // Downed (0 HP, waiting for a revive): no keys move the body; gravity takes it to the ground (2026-11-21).
      stepController(controller, combat.isDown ? downedInput(held) : held, world, dt);
      standOnShrooms();
      standOnIce();
      }
      // Bodies on foot stand their ground (CombatSystem.blockHero), after the step so no frame shows the hero inside one.
      if (!adventures.riding && !CARRIAGE.aboard) combat.blockHero(npcBodies());
      // A walled realm (the dream) holds the hero inside its wall: a throw, a dash or a carry past it used to leave the
      // whole realm hidden and the frame an empty navy fog (the playtest of 2026-11-18, round 4).
      keepInRealm(controller.pos, REALMS.find((r) => r.id === area.realm));
      // Off the edge of the world: nothing stops you walking off a cliff; the fog sets you back where you last stood.
      if (input.locked && !CARRIAGE.aboard) { // (Not `live`: a hero flung off the world during a flashback is still brought back.)
        const p = controller.pos;
        const under = area.ground.heightAt(p.x, p.z);
        safeClock -= dt;
        if (controller.mode === 'ground' && safeClock <= 0 && under > ABYSS_LINE) {
          safeClock = 0.4;
          const lip = [[3, 0], [-3, 0], [0, 3], [0, -3]].some(([dx, dz]) => area.ground.heightAt(p.x + dx, p.z + dz) < p.y - 3.5);
          if (!lip && Math.abs(p.y - world.heightAt(p.x, p.z, p.y + 1)) < 0.4) {
            safeStand.set(p.x, p.y, p.z);
            const zone = placeZone();
            if (!ARENA_ONLY_ZONES.has(zone)) lastOutside = { zone, x: p.x, y: p.y, z: p.z, yaw: controller.yaw };
          }
        }
        // (Only over the void: a drop off a mountain onto the land below is a fall, not a rescue; the playtest of 2026-11-21.)
        if (needsRecover({ y: p.y, mode: controller.mode, under: world.heightAt(p.x, p.z, p.y + 0.5), safeY: safeStand.y, abyss: ABYSS_LINE })) {
          teleport(safeStand.x, safeStand.y, safeStand.z, controller.yaw);
          combat.loseShare(0.08);
          hud.announce('The fog sets you back on solid ground', { seconds: 2.2 });
        }
      }
      // Feats of movement, once per entry: a take-off, a swim, a climb, a mushroom bounce, taking the carriage's reins.
      if (controller.mode !== lastMode && controller.mode === 'swim') audio.splash();
      if (controller.mode !== lastMode) { if (controller.mode === 'fly' || controller.mode === 'swim' || controller.mode === 'climb') events.emit({ kind: 'feat', what: controller.mode }); lastMode = controller.mode; }
      if (!!controller.bouncing !== wasBouncing) { if (controller.bouncing) events.emit({ kind: 'feat', what: 'bounce' }); wasBouncing = !!controller.bouncing; }
      if (CARRIAGE.driving !== wasDriving) { if (CARRIAGE.driving) events.emit({ kind: 'feat', what: 'carriage' }); wasDriving = CARRIAGE.driving; }
      // Portals: step into one to cross between the island and the realms.
      portalCooldown -= dt;
      const inPortal = area.portals.some((l) => Math.hypot(controller.pos.x - l.at.x, controller.pos.z - l.at.z) <= l.radius && Math.abs(controller.pos.y - l.at.y) <= l.height);
      if (inPortal && combat.inBossFight && portalCooldown <= 0) { portalCooldown = 3; hud.announce('The portal will not open while a boss fights you', { seconds: 2.5 }); }
      if (portalCooldown <= 0 && portalsOpen({ bossFight: combat.inBossFight, versus: !!mp?.versus, dream: adventures.dreamLeft > 0 })) {
        for (const l of area.portals) {
          if (Math.hypot(controller.pos.x - l.at.x, controller.pos.z - l.at.z) > l.radius || Math.abs(controller.pos.y - l.at.y) > l.height) continue;
          teleport(l.to.x, world.heightAt(l.to.x, l.to.z), l.to.z, l.to.yaw, l.name);
          tpc.yaw = l.to.cameraYaw;
          break;
        }
      }
      // Fallen out of the world: back on the island's spawn, or, out of a realm, back in the middle of that realm.
      const fell = fallenFrom(controller.pos, area.realm);
      if (fell) {
        const fallRealm = fell.realm;
        // (Into the Star Sea's lava: it burns, unless a blow has only just landed: the grace every hit gives.)
        if (fallRealm?.id === 'starsea') combat.hazard(STAR_SEA.burn);
        const to = fallRealm ? { x: fallRealm.x, z: fallRealm.z, y: world.heightAt(fallRealm.x, fallRealm.z, fallRealm.y + 60) } : SPAWN;
        teleport(to.x, to.y, to.z, controller.yaw);
        controller.flung = 0;
      }
      playerPos.set(controller.pos.x, controller.pos.y, controller.pos.z);
      const targets = companions.length && !mp?.versus ? combat.enemies.map((e) => ({ id: e.id, pos: e.pos, alive: e.alive, aggro: e.aggro })) : [];
      for (const c of companions) {
        // (Not in a PvP match: they wait out of sight.)
        c.rig.root.visible = !mp?.versus;
        if (mp?.versus) continue;
        const strike = c.update(dt, playerPos, controller.yaw, targets, combat.isDown);
        if (strike !== null) { combat.companionStrike(strike, c.def.hire!.atk); audio.swing(false); }
        // Knelt by the fallen hero long enough: up again (2026-11-21).
        if (c.takeRevive()) combat.companionRevive(c.def.name);
      }
      // Beaten down to 0 HP by the mobs, a companion leaves the fight and goes home.
      for (let i = companions.length - 1; i >= 0; i--) if (companions[i].down) dismiss(companions[i], true);
      hud.setStamina(controller.stamina, CONTROLLER.maxStamina);
      // The F prompt, ten times a second (pressing F looks again at once).
      interactIn -= dt;
      // Walked onto: a landed item is taken without F (the full pass of 2026-11-15: no F per bone).
      if (live && hud.panel === 'none' && !combat.isDown && !adventures.riding && !CARRIAGE.aboard) {
        for (const p of combat.loot.touching(interactAt.set(controller.pos.x, controller.pos.y, controller.pos.z))) takeItem(p);
      }
      if (interactIn <= 0) { interactIn = 0.1; const t = interactTarget(); hud.setInteract(t ? t.label : null); }
      // Online: the session's step (poses, mobs, the match), after the hero moved. Z pings where the crosshair is.
      if (mp) {
        if (live && mp.net && input.justPressed('KeyZ')) mp.net.ping(spellAim(60).at, 'go');
        mp.update(dt, { locked: live, reviveHeld: input.isDown(REVIVE_KEY), tabHeld: input.isDown('Tab'), enter: input.justPressed('Enter'), join: input.justPressed('KeyH'), next: input.justPressed('Space') && combat.isDown });
      }
}
game
  .add({
    render(alpha, dt) {
      // In a boat the river carries you even while a conversation pauses the game.
      adventures.pinToBoat();
      if (CARRIAGE.aboard) pinToCarriage();
      const rig = rigs[party.activeIndex];
      // Drawn between the last two fixed steps (smooth on 120/144 Hz screens); a jump of metres is a teleport.
      // The Endless Halls loop: walked off one edge, the hero (and the camera with them) is carried a whole span back
      // to the other, where the same halls stand (world/Backrooms.ts): seen from inside, nothing moves.
      // What is near them (a shade at their heels, a companion) crosses with them; whatever else walks over the seam on
      // its own comes back round too. (Co-op: a friend's own game carries them; here they jump 80 m: known.)
      if (inHalls(controller.pos.x, controller.pos.z)) {
        const [sx, sz] = hallsWrap(controller.pos.x, controller.pos.z);
        if (sx || sz) {
          carryAcross(controller.pos, sx, sz, [...combat.enemies, ...companions]);
          controller.pos.x += sx; controller.pos.z += sz; prevPos.x += sx; prevPos.z += sz; tpc.shift(sx, sz);
        }
        keepOnHalls(combat.enemies);
        keepOnHalls(companions);
      }
      drawPos.set(controller.pos.x, controller.pos.y, controller.pos.z);
      if (!adventures.riding && !CARRIAGE.aboard && !game.paused && drawPos.distanceToSquared(prevPos) < 16) drawPos.lerpVectors(prevPos, drawPos, Math.min(1, alpha));
      rig.root.position.copy(drawPos);
      rig.root.rotation.y = yawToRotation(controller.yaw);
      // On the ground the body tips with the slope and leans into turns (SlopeLean); flying, swimming, climbing, in a
      // boat or on the carriage's bench it eases upright.
      if (controller.mode === 'ground' && !adventures.riding && !CARRIAGE.aboard) {
        const e = 0.6, y = drawPos.y + 0.5;
        const gx = (world.heightAt(drawPos.x + e, drawPos.z, y) - world.heightAt(drawPos.x - e, drawPos.z, y)) / (2 * e);
        const gz = (world.heightAt(drawPos.x, drawPos.z + e, y) - world.heightAt(drawPos.x, drawPos.z - e, y)) / (2 * e);
        // (A step or a wall edge under one sample is not a slope: past 45° it is ignored.)
        if (Math.hypot(gx, gz) < 1) rig.slope(gx, gz, controller.yaw, Math.hypot(controller.vel.x, controller.vel.z), dt);
        else rig.slope(0, 0, controller.yaw, Math.hypot(controller.vel.x, controller.vel.z), dt);
      } else rig.slope(null, 0, controller.yaw, 0, dt);
      const airborne = controller.mode === 'air' || controller.mode === 'fly';
      if (wasAirborne && !airborne) { landedAt = performance.now() / 1000; if (controller.mode === 'ground') audio.land(-fallVy); }
      if (!wasAirborne && controller.mode === 'air' && controller.vel.y > 2) audio.jump();
      if (airborne) fallVy = controller.vel.y;
      wasAirborne = airborne;
      // Hit-stop freezes the bodies on the blow (the hero's and the enemies'); the world's effects keep real time.
      const animDt = game.hitStop > 0 ? 0 : dt;
      rig.animate({
        mode: controller.mode,
        speed: Math.hypot(controller.vel.x, controller.vel.z),
        attack: combat.attackProgress,
        attackKind: combat.attackKind,
        spellId: combat.castSpellId,
        attackDuration: combat.attackDuration,
        charging: combat.charging > 0,
        landed: performance.now() / 1000 - landedAt,
        burst: combat.burstState,
        climbRate: controller.mode === 'climb' && dt > 0 ? (controller.pos.y - lastClimbY) / dt + Math.hypot(controller.vel.x, controller.vel.z) * 0.5 * Math.sign(controller.pos.y - lastClimbY || 1) : 0,
        hurt: combat.hurtState,
        squeezed: combat.seizedFor ?? undefined,
        dodge: combat.dodgeState,
        dead: combat.dead,
        holding: combat.carry.hand ? Math.min(1, combat.carry.hand.t / 0.2) : 0,
        flick: combat.caster.handFlick() ?? undefined,
        pose: mp?.winnerPose()?.emote ?? undefined,
      }, animDt);
      { const lift = mp?.winnerPose()?.lift ?? 0; if (lift > 0) rig.root.position.y += lift; }
      // Each foot on its own ground across a slope or a step (FootIK).
      rig.plantFeet((x, z, y) => world.heightAt(x, z, y), animDt);
      lastClimbY = controller.pos.y;
      // Benched party members are hidden: no need to animate them (companions animate in the fixed step, which hit-stop pauses).
      combat.render(animDt);
      mp?.render(dt);
      lightBudget.update(playerPos, dt);
      ejecta.update(dt);
      billow.update(dt);
      // Footsteps: a recorded take for the ground under the foot (grass, stone, snow), one per stride.
      {
        const sp = Math.hypot(controller.vel.x, controller.vel.z);
        // A stroke through the water every second or so while swimming somewhere.
        swimWait -= dt;
        if (controller.mode === 'swim' && sp > 0.8 && swimWait <= 0) { audio.swim(); swimWait = 1.05 + Math.random() * 0.2; }
        if (stepClock.update(dt, sp, controller.mode === 'ground')) {
          const { x, z, y } = controller.pos;
          // Wading: a splash with each step where the water is over the foot.
          const water = world.waterAt?.(x, z) ?? null;
          const wading = water !== null && water > y + 0.05;
          const f = terrain.field;
          const ix = Math.round((x - f.s.x0) / f.s.cell), iz = Math.round((z - f.s.z0) / f.s.cell);
          const inside = ix >= 0 && iz >= 0 && ix <= f.n && iz <= f.n;
          const o = inside ? f.indexOf(ix, iz) * LAYER_COUNT : 0;
          const built = world.heightAt(x, z, y + 0.3) > terrain.heightAt(x, z) + 0.15;
          audio.footstep(wading ? 'water' : surfaceOf(inside ? f.layers.subarray(o, o + LAYER_COUNT) : null, built), Math.min(1, 0.5 + sp * 0.08));
        }
      }
      if (qualityMode === 'auto' && autoQuality.level === 'high' && autoQuality.update(dt, renderer.frameTime, renderer.atMinRatio) === 'low') {
        applyQuality();
        hud.announce('Quality lowered for a smoother frame rate (ESC to change)');
      }
      focus.set(drawPos.x, drawPos.y + 1.4, drawPos.z);
      // Out of a PvP round: the camera follows a friend's fight instead.
      { const w = mp?.watchFocus(); if (w) focus.set(w.x, w.y + 1.4, w.z); }
      if (!input.locked && hud.panel === 'none') {
        if (REALMS.some((r) => Math.hypot(drawPos.x - r.x, drawPos.z - r.z) < r.radius)) {
          // Inside a realm the island (and the causeway the dolly rides) is hidden: circle the hero slowly instead, on
          // the camera's own spring arm, so a room's walls pull it in rather than let it through them (the indoor
          // realms are smaller than the circle). It takes over from where the camera was and eases out to 6 m.
          if (!orbitFrom) orbitFrom = { pitch: tpc.pitch, distance: tpc.distance };
          const ease = Math.min(1, dt * 2);
          tpc.pitch += (ORBIT.pitch - tpc.pitch) * ease;
          tpc.yaw += ORBIT.rate * dt;
          // The arm's own look-ahead samples its length at half-metre steps, so as it eases out a thin solid (a cell of
          // the tavern's hearth wall) can slip between two of them and the floor clamp pops the camera onto it: march
          // the orbit line finely first and let the rig out only as far as it is clear (in at once, out eased).
          const cp = Math.cos(tpc.pitch), sp = Math.sin(tpc.pitch);
          const ox = Math.sin(tpc.yaw) * cp, oz = Math.cos(tpc.yaw) * cp;
          let clear = ORBIT.distance;
          for (let r = 0.3; r <= ORBIT.distance; r += 0.1) {
            const y = focus.y + sp * r;
            if (y < world.heightAt(focus.x + ox * r, focus.z + oz * r, y) + 0.5) { clear = Math.max(0.6, r - 0.4); break; }
          }
          tpc.distance = Math.min(clear, tpc.distance + (ORBIT.distance - tpc.distance) * ease);
          tpc.update(focus, dt);
        } else {
          endOrbit();
          cinematicT += dt;
          const u = (Math.sin(cinematicT * 0.045) + 1) / 2;
          camera.position.set(Math.sin(cinematicT * 0.1) * 2.5, 8.5 + u * 6, 150 - u * 95);
          camera.lookAt(HEAD_EYES.x, HEAD_EYES.y * 0.55, HEAD_EYES.z);
        }
        wasLocked = false;
      } else {
        if (!wasLocked) { endOrbit(); tpc.snapTo(focus); wasLocked = true; }
        // Locked on: the camera eases round to keep the hero and the target in frame (not during the plaza concert).
        if (ending.phase !== 'concert' && ending.phase !== 'awaken') tpc.update(focus, dt, combat.lockPoint(lockAt));
        // A gentle bob with each step on the ground (CameraBob).
        camera.position.y += cameraBob.step(dt, controller.mode === 'ground' && !combat.busy ? Math.hypot(controller.vel.x, controller.vel.z) : 0);
        // `?cam=x,y,z` (debug) pins the camera at a world position looking at the `face` point.
        if (camParam) { camera.position.set(camParam[0], camParam[1], camParam[2]); const fx = faceParam ? faceParam[0] : SPAWN.x; const fz = faceParam ? faceParam[1] : SPAWN.z; camera.lookAt(fx, world.heightAt(fx, fz) + 1.2, fz); }
        // Sizzlin' Slowness: the world leans a little and sways while the lean has hold of you.
        tilt += ((combat.slowed > 0 ? 0.07 + Math.sin(performance.now() / 700) * 0.025 : 0) - tilt) * Math.min(1, dt * 3);
        if (Math.abs(tilt) > 1e-4) camera.rotateZ(tilt);
      }
      // Whoever stands between the camera and the hero turns see-through (render/Occluders; the playtest of 2026-11-28).
      occluders.update(camera.position, focus, occluderBodies(), dt);
      // The winner's moment: every camera on them.
      mp?.cinematic(camera);
      // A flashback (v15, "Who We Were"): the camera on the memory stage, letterbox and subtitles over it.
      const fb = flashbacks.update(dt);
      if (fb.started) { void memoryStage.stage(fb.started.actors); audio.jackpot(); renderer.pulse(0.5); renderer.trip(0.35, 2.5); }
      if (fb.frame) {
        const f = fb.frame;
        camera.position.set(STAGE.x + f.pos[0], STAGE.y + f.pos[1], STAGE.z + f.pos[2]);
        camera.lookAt(STAGE.x + f.look[0], STAGE.y + f.look[1], STAGE.z + f.look[2]);
        hud.cinema(f.bars, f.line ? { who: f.line.who, text: f.line.text } : null, fb.title ?? null);
        combat.shelter(0.5);
        memoryStage.update(dt);
      }
      if (fb.ended) {
        // (The finale hands straight to the ending: nothing queued behind it plays, and the camera is home first.)
        if (fb.ended.onEnd) flashbacks.drop();
        if (!flashbacks.active) { memoryStage.clear(); hud.cinema(0, null, null); tpc.snapTo(focus); tpc.update(focus, 0); }
        fb.ended.onEnd?.();
      }
      // (Offline the world stands still while one plays: the mouse and the keys pressed meanwhile are let go, not saved up.)
      if (flashbacks.active && !mp?.playing) { input.takeMouseDelta(); input.endStep(); }
      playerPos.set(controller.pos.x, controller.pos.y, controller.pos.z);
      // The ground's level of detail follows the camera; its splat shader's clock runs with the frame.
      terrain.update(camera.position);
      GROUND_UNIFORMS.uTime.value += dt;
      audio.setListener(camera.position.x, camera.position.y, camera.position.z, tpc.yaw);
      emitters.update(camera.position, dt);
      ending.update(dt);
      sky.update(dt, camera.position);
      moonFace.update(dt);
      // (Strong over the church; full over the Dragon's Vale, where the reel's aurora hangs.)
      const inVale = Math.hypot(playerPos.x - VALE.x, playerPos.z - VALE.z) < VALE.radius;
      const auroraNear = inVale ? 1 : Math.max(0, 1 - Math.hypot(playerPos.x - area.auroraCentre.x, playerPos.z - area.auroraCentre.z) / 90);
      const kingNear = Math.max(0, Math.min(1, 1 - (Math.hypot(playerPos.x - 57, playerPos.z + 129) - 50) / 70));
      skyEvents.update(dt, camera.position, Math.max(auroraNear, endingAurora), kingNear);
      area.update(dt, camera.position, playerPos, talking);
      atmosphere.update(dt, playerPos, camera.position);
      // Realm fog and the sunken city's bubbles.
      const realm = REALMS.find((r) => r.id === area.realm);
      // The kingdom's quarters are moonlit night (the @returndark reels); its plaza and cups stay vaporwave.
      const district = realm?.id === 'galaxy' ? leanDistrict(playerPos.x, playerPos.z) : null;
      const air = district ? DISTRICT_AIR[district] : null;
      fogTarget.set(air ? air.fog : realm ? realm.fog.color : islandFog.color);
      // The frog's dream: the fog drifts through every hue.
      if (realm?.cycle) fogTarget.setHSL((performance.now() / 1000 * 0.035) % 1, 0.7, 0.24);
      fog.color.lerp(fogTarget, Math.min(1, dt * 3));
      fog.density += ((air ? air.density : realm ? realm.fog.density : islandFog.density) - fog.density) * Math.min(1, dt * 3);
      // (On the memory stage: a violet haze that swallows its edge.)
      if (flashbacks.active) { fog.color.set(0x120a2e); fog.density = 0.045; }
      kingdomNight.value += ((air?.night ?? 0) - kingdomNight.value) * Math.min(1, dt * 1.5);
      bubbles.group.visible = !!realm?.underwater;
      atmosphere.group.visible = !realm?.indoors;
      // Each world has its own grade (bloom, saturation, lift); the renderer blends toward it.
      renderer.setLook(frameLook(LOOKS[air?.look ?? realm?.id ?? 'island'] ?? LOOKS.island, cleave.active ? LOOKS.cleave : combat.spellLook ? LOOKS[combat.spellLook] : null));
      // (Right after a teleport the new sky is there at once: Sky.setPreset.)
      sky.setPreset(SKIES[realm?.id ?? 'island'] ?? SKIES.island);
      // A realm with a sky of its own (the kingdom, the frog's dream) hides the island's moon, stars and aurora; under
      // the lake the island dome shows only the lake's murk (SKIES.sunken) and none of the sky's apparitions show.
      sky.group.visible = !realm?.ownSky;
      skyEvents.group.visible = !realm?.ownSky && !realm?.underwater;
      // Its water and polished floors reflect the place's own sky (the kingdom's darkens with its night; the island's
      // is its dome's), the cloud sea lies at the place's own level in the place's own air (none under the lake or
      // indoors), and the map shows the place.
      const zone = (realm?.id ?? 'island') as Zone;
      const realmSky = zone === 'galaxy' ? kingdomSkyColors(kingdomNight.value) : REALM_SKY[zone] ?? null;
      sky.setReflection(realmSky);
      area.clouds.setLevel(CLOUD_LEVEL[zone]);
      area.clouds.setAir(realmSky?.horizon ?? null);
      minimap.setZone(realm ?? null, world);
      bubbles.update(dt, camera.position);
      if (weather.update(dt, playerPos, world.ceilingAt(playerPos.x, playerPos.z, playerPos.y) < playerPos.y + 40) > 0) sky.flash = 1;
      const zl = ZONE_LIGHT[district ? 'lean' : realm?.id ?? 'island'] ?? ZONE_LIGHT.island;
      const lk = Math.min(1, dt * 2);
      light.hemi += (zl.hemi - light.hemi) * lk;
      light.moon += (zl.moon - light.moon) * lk;
      light.fill += (zl.fill - light.fill) * lk;
      light.cameraFill += (zl.cameraFill - light.cameraFill) * lk;
      hemi.color.copy(lightSky.lerp(lightTo.set(zl.sky), lk));
      hemi.groundColor.copy(lightGround.lerp(lightTo.set(zl.ground), lk));
      fill.color.copy(lightFill.lerp(lightTo.set(zl.fillColor), lk));
      hemi.intensity = light.hemi + sky.flash * 2.2;
      // (On the memory stage the sky light turns violet and strong: the stage has no lights of its own. v15)
      if (flashbacks.active) { hemi.color.set(0xb8a0ff); hemi.groundColor.set(0x2a1a60); hemi.intensity = 2.2; }
      moon.intensity = light.moon + sky.flash * 1.5;
      moon.position.copy(playerPos).addScaledVector(sky.moonDir, 240);
      moon.target.position.copy(playerPos);
      fill.intensity = light.fill;
      // The fill from the south-east, or swung round to shine from just above the camera along its view.
      fillFixed.set(playerPos.x + 70, playerPos.y + 60, playerPos.z + 110);
      camera.getWorldDirection(fillAim);
      fillCam.copy(camera.position).addScaledVector(fillAim, -40);
      fillCam.y = camera.position.y + 18;
      fill.position.lerpVectors(fillFixed, fillCam, light.cameraFill);
      fill.target.position.copy(playerPos);
      hud.setLocked(input.locked);
      if (input.hold && !audio.suspended) {
        input.hold = false;
        const hasSave = save.has();
        hud.setPress(hasSave ? 'CLICK TO CONTINUE · N NEW GAME' : 'CLICK TO ENTER THE FOG');
        hud.setSavePresent(hasSave);
      }
      if (titleMusic && input.locked) { audio.title(false); titleMusic = false; }
      if (input.locked && !resumed && !debugAt) resume();
      // (Offline a flashback stops the world; in a session it runs on, and the hero is kept out of harm.)
      cleave.frame(dt);
      game.paused = !input.locked || (flashbacks.active && !mp?.playing) || (cleave.active && !mp?.playing);
      minimap.draw(controller.pos.x, controller.pos.z, tpc.yaw, combat.enemies.map((e) => ({ x: e.pos.x, z: e.pos.z, alive: e.alive, aggro: e.aggro, boss: !!e.def.boss })), inventory.reveals(), [...area.npcs.map((n) => ({ x: n.pos.x, z: n.pos.z })), ...(mp?.dots() ?? [])], objective());
      // The fight's effects run on real time (they keep moving through a hit-stop), after the camera has moved.
      combatFx.update(dt, camera);
      renderer.render(scene, camera);
    },
  });
game.start();

declare global {
  interface Window {
    __ginseng: {
      scene: Scene; camera: PerspectiveCamera; terrain: Terrain; world: World['heights']; area: World; sky: Sky; controller: typeof controller;
      party: Party<(typeof ROSTER)[number]>; tpc: ThirdPersonCamera; input: Input; game: Game; renderer: Renderer; combat: CombatSystem;
      /** The fight's pooled effects (live counts: `fx.live`). */
      fx: CombatFx;
      inventory: Inventory; hud: Hud; companions: Companion[]; audio: Audio; emitters: Emitters;
      /** The drawn ground alone, no colliders: what the audits must measure from. */
      groundOnly(x: number, z: number): number;
      /** The save, for the headless reload check. */
      loadSave(): boolean; snapshot(): SaveV1;
      /** Quests and side adventures; F and its current target (headless checks press F without pointer lock). */
      adventures: Adventures; pressF: () => void; interactTarget: typeof interactTarget;
      /** The typo wave's driver (headless checks knock on the church door and read its state). */
      typoWave: TypoWaveEvent;
      aimHold: AimHold;
      spellBuffer: SpellBuffer;
      /** The "Typos infect" scene's driver: start() forces one now, state() and t read it (headless checks). */
      typoInfect: TypoInfectScene;
      /** The party's bodies (bones, held props), in roster order. */
      rigs: typeof rigs;
      /** The event bus: what happened (kills, hurts, zones, talks, loot, trades, quests, feats). */
      events: Events;
      ending: Ending; save: Save; progress: Progress;
      /** The realms (id, centre, radius): the audits measure only what stands in the zone the hero is in. */
      realms: typeof REALMS;
      /** Headless play checks: the game's own move (portals, doors and the dream use it), the carriage, the world state, the story. */
      teleport: typeof teleport; carriage: typeof CARRIAGE; heroCrown: () => Object3D | null; worldState: WorldState; story: Story; memories: Memories; flashbacks: Flashbacks; memoryStage: MemoryStage; winMemory: typeof winMemory; cleave: CleaveSystem; iceSurf: IceSurf;
      /** Multiplayer: the lobby, the session, the loopback bots (?mpbots=N&mode=). */
      mp: Multiplayer;
      /** The model loader, for the headless character lineup (scripts/perf/anim/lineup.mjs). */
      models: { load: typeof loadModel; ModelRig: typeof ModelRig; MODELS: typeof MODELS };
    };
  }
}
window.__ginseng = { aimHold, spellBuffer, models: { load: loadModel, ModelRig, MODELS }, groundOnly: (x: number, z: number) => area.ground.heightAt(x, z), loadSave: () => { const s = save.load(); if (s) applySave(s); return !!s; }, snapshot, scene, camera, terrain, world, area, sky, controller, party, tpc, input, game, renderer, combat, fx: combatFx, inventory, hud, companions, audio, emitters, adventures, typoWave, typoInfect, pressF, interactTarget, rigs, events, ending, save, progress, realms: REALMS, teleport, carriage: CARRIAGE, heroCrown: () => heroCrown, worldState, story, memories, flashbacks, memoryStage, winMemory, cleave, iceSurf, mp: mp! };

/** Where the crosshair meets the ground, at most AIM_RANGE metres off (`far`: it was clamped to that edge). */
function spellAim(range = AIM_RANGE): { at: Vector3; far: boolean } {
  const dir = camera.getWorldDirection(new Vector3());
  const p = aimPoint(camera.position, dir, (x, z, y) => world.heightAt(x, z, y));
  const dx = p.x - controller.pos.x, dz = p.z - controller.pos.z, d = Math.hypot(dx, dz);
  let far = false;
  if (d > range) { far = true; p.x = controller.pos.x + (dx / d) * range; p.z = controller.pos.z + (dz / d) * range; p.y = world.heightAt(p.x, p.z, controller.pos.y + 3); }
  return { at: new Vector3(p.x, p.y, p.z), far: far || d > range - 0.5 };
}

/** Draws what the spell held on right click will do (AimPreview), or hides it. */
function showAim(hero: string, picked: number, dt: number): void {
  if (!aimPreview) { aimPreview = new AimPreview((x, z, y) => world.heightAt(x, z, y)); scene.add(aimPreview.group); }
  const wheel = input.takeWheel();
  // Something held (a mob in his fist, a building or a mob in Orlan's mind): the arc it will fly to the crosshair.
  const toss = combat.carry.throwPreview();
  if (toss) {
    aimPreview.show({ shape: { kind: 'arc', arc: toss.arc, radius: toss.r }, from: toss.from, to: toss.to, dir: { x: 0, z: 1 }, color: 0x9a7aff, far: false }, dt);
    return;
  }
  const act = BAR[hero][picked]?.action;
  // Orlan's Starfall (key 1) is aimed too: the ring where its stars will fall.
  const star = SKILLS[hero]?.attack.shape;
  if (aimHold.aiming && act?.kind === 'skill' && star?.kind === 'starfall') {
    const { at, far } = spellAim(star.range);
    const c = controller;
    aimPreview.show({ shape: aimShape('starfall', star.spread + star.radius), from: new Vector3(c.pos.x, c.pos.y, c.pos.z), to: at, dir: { x: Math.cos(c.yaw), z: Math.sin(c.yaw) }, color: 0xffd36a, far, yaw: c.yaw }, dt);
    return;
  }
  if (!aimHold.aiming || act?.kind !== 'spell') { aimPreview.hide(); holeWheel = 0; return; }
  const s = SPELLS[hero][act.slot];
  const { at, far } = spellAim(spellRange(s.id));
  const c = controller;
  const dx = at.x - c.pos.x, dz = at.z - c.pos.z, l = Math.hypot(dx, dz) || 1;
  const dir = { x: dx / l, z: dz / l };
  const hand = new Vector3(c.pos.x + Math.cos(c.yaw) * 0.6, c.pos.y + 1.5, c.pos.z + Math.sin(c.yaw) * 0.6);
  const shape = aimShape(s.id, s.radius);
  // Lanes, cones and tornado paths start at his feet (the fire tornado 2.5 m ahead); shots from his hand.
  const from = shape.kind === 'arc' ? hand
    : s.id === 'fire-tornado' ? new Vector3(c.pos.x + dir.x * 2.5, c.pos.y, c.pos.z + dir.z * 2.5)
    : s.id === 'storm-tornado' ? at.clone() : new Vector3(c.pos.x, c.pos.y, c.pos.z);
  let lift: number | undefined;
  if (s.id === 'black-hole') {
    // Aimed at a building it opens inside it; the wheel takes it up into the sky or down into the ground.
    holeWheel -= wheel;
    const onBuilding = world.heightAt(at.x, at.z, at.y + 1) - area.ground.heightAt(at.x, at.z) > 1.5;
    lift = holeLift(holeWheel, onBuilding);
    combat.caster.holeLift = lift;
  }
  const gale = s.id === 'gale-shot' || s.id === 'wrecking-charge';
  aimPreview.show({ shape, from, to: at, dir: gale ? { x: Math.cos(c.yaw), z: Math.sin(c.yaw) } : dir, color: s.color, far, lift, yaw: c.yaw }, dt);
}

