/* 비밀의 식물원 — 1단계: 맵·이동·인물 대화 뼈대
   구조: 상태(S) · 기록(log) · 3D 세계 · 조작 · 대화 · 진행(quest) */
{
const $ = id => document.getElementById(id);

/* ---------- 상태와 행동 기록 ---------- */
// 학생이 고른 예상 흙에 따라 '자료상 가장 좋은 흙'과 '원장님·다수가 미는 흙'이 한 칸씩 돈다 (문항안 표)
const SOILS = { blue: {ko:'파란 흙', hex:0x3f7fe6, css:'#3f7fe6'}, red: {ko:'빨간 흙', hex:0xe0503f, css:'#e0503f'}, yellow: {ko:'노란 흙', hex:0xf2c230, css:'#f2c230'} };
const VERSION = { blue:{best:'red', third:'yellow'}, red:{best:'yellow', third:'blue'}, yellow:{best:'blue', third:'red'} };

let S = { name:'', started:false, step:'meetTeacher', predict:null, met:{}, pos:{x:0,z:7}, room:'garden', t0:0, log:[], pages:[], page:'mission', cells:{}, data:{}, answers:{}, tasks:{} };
const G = window.G = {};
const VER = 'v1.5.2-read (2026-12-22)';
Object.defineProperty(G, 'S', { get: () => S });
const now = () => S.t0 ? Math.round(performance.now() - S.t0 + (S.elapsedBefore||0)) : 0;
// 모든 기록에 시간(t: 시작 후 ms), 실제 시각, 그때의 진행 단계와 열려 있던 문항을 붙인다
function log(type, data={}) {
  const e = { t: now(), at: new Date().toISOString(), type, step: S.step, ...data };
  if (G.curItem && !('item' in data)) e.item = G.curItem;
  S.log.push(e); return e;
}

/* ---------- 3D 기본 ---------- */
if (!window.THREE) { $('err').textContent = '3D 엔진을 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.'; throw new Error('no three'); }
const canvas = $('c');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias:true }); }
catch(e) { $('err').textContent = '이 기기에서는 3D를 쓸 수 없어요. 최신 Chrome이나 Safari로 열어 주세요.'; throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputEncoding = THREE.sRGBEncoding;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x2b2a5a);
scene.fog = new THREE.Fog(0x1d2f3a, 26, 46);
scene.background = new THREE.Color(0x1d2f3a);
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);

scene.add(new THREE.HemisphereLight(0xffd7b0, 0x2b3a5c, 0.85));
const sun = new THREE.DirectionalLight(0xffc89a, 0.9);
sun.position.set(-18, 26, 14); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left:-20, right:20, top:20, bottom:-20, near:1, far:80 });
scene.add(sun); scene.add(sun.target);

const M = (color, o={}) => new THREE.MeshLambertMaterial({ color, ...o });
function mesh(geo, mat, x=0, y=0, z=0, cast=true) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
  m.castShadow = cast; m.receiveShadow = true; return m;
}
function add(o, parent=scene) { parent.add(o); return o; }

/* 글자 표지판 (캔버스 텍스처) */
function signTexture(text, bg='#1f5c50', fg='#fdf6e0', w=512, h=160) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  g.fillStyle = bg; roundRect(g, 6, 6, w-12, h-12, 36); g.fill();
  g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 6; g.stroke();
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  let fs = Math.round(h*0.42);
  g.font = `${fs}px Jua, "Gowun Dodum", sans-serif`;
  while (fs > 12 && g.measureText(text).width > w - 64) { fs -= 2; g.font = `${fs}px Jua, "Gowun Dodum", sans-serif`; }   // 글자가 판 밖으로 나가지 않게 줄이기
  g.fillText(text, w/2, h/2 + 4);
  const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t;
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x+r, y); g.arcTo(x+w, y, x+w, y+h, r); g.arcTo(x+w, y+h, x, y+h, r); g.arcTo(x, y+h, x, y, r); g.arcTo(x, y, x+w, y, r); g.closePath(); }

/* ---------- 식물원 만들기: 가운데 '루미풀 정원'과 문으로 들어가는 방 4개 ----------
   방들은 서로 멀리 떨어진 곳에 지어 두고, 문 앞 빛나는 발판을 밟으면 장면이 바뀌며 그 방으로 옮겨 간다. */
const blockers = [];                        // 충돌용 원 {x,z,r}
const block = (x, z, r) => blockers.push({ x, z, r });
const glows = [];                           // 반짝이는 루미풀 꽃
const ROOMS = {
  garden:  { name:'루미풀 정원', ox:0,   hw:12, hd:9 },
  office:  { name:'원장실',     ox:70,  hw:7,  hd:6 },
  storage: { name:'흙 창고',    ox:140, hw:7,  hd:6 },
  lab:     { name:'실험실',     ox:210, hw:9,  hd:7 },
  hall:    { name:'발표회장',   ox:280, hw:9,  hd:7 },
  outside: { name:'바깥 정원',   ox:-90, hw:16, hd:11 },
};
const roomOf = x => Object.keys(ROOMS).find(k => Math.abs(x - ROOMS[k].ox) < 35) || 'garden';
const portals = [];
const mats = [];

// 바깥 바닥 (방 밖은 어둡게)
add(mesh(new THREE.PlaneGeometry(800, 200).rotateX(-Math.PI/2), M(0x1d2f3a), 140, -0.03, 0, false));

const brass = M(0xb88a4a), glass = new THREE.MeshLambertMaterial({ color:0xc6ecff, transparent:true, opacity:.16, depthWrite:false, side:THREE.DoubleSide });

// 바닥 + 벽 (북·서·동은 높게, 카메라 쪽 남쪽은 낮은 턱)
function shell(R, { floor, line, wall, H=3.6, glassy=false }) {
  const { ox, hw, hd } = R;
  add(mesh(new THREE.PlaneGeometry(hw*2, hd*2).rotateX(-Math.PI/2), M(floor), ox, 0, 0, false));
  if (line) {
    for (let x = -hw + 2; x < hw; x += 2) add(mesh(new THREE.BoxGeometry(.05, .01, hd*2), M(line), ox + x, .006, 0, false));
    for (let z = -hd + 2; z < hd; z += 2) add(mesh(new THREE.BoxGeometry(hw*2, .01, .05), M(line), ox, .006, z, false));
  }
  const run = (x1, z1, x2, z2) => {
    const len = Math.hypot(x2-x1, z2-z1), cx = (x1+x2)/2, cz = (z1+z2)/2, ang = Math.atan2(z2-z1, x2-x1);
    if (glassy) {
      const n = Math.round(len / 4);
      for (let i = 0; i <= n; i++) add(mesh(new THREE.BoxGeometry(.22, H, .22), brass, x1 + (x2-x1)*i/n, H/2, z1 + (z2-z1)*i/n));
      const pane = mesh(new THREE.PlaneGeometry(len, H), glass, cx, H/2, cz, false); pane.rotation.y = -ang; add(pane);
      const rail = mesh(new THREE.BoxGeometry(len, .18, .18), brass, cx, H, cz); rail.rotation.y = -ang; add(rail);
    } else {
      const w = mesh(new THREE.BoxGeometry(len, H, .3), M(wall), cx, H/2, cz); w.rotation.y = -ang; add(w);
      const tr = mesh(new THREE.BoxGeometry(len, .25, .34), M(0x5a3f2a), cx, .12, cz); tr.rotation.y = -ang; add(tr);
    }
  };
  run(ox - hw, -hd, ox + hw, -hd); run(ox - hw, -hd, ox - hw, hd); run(ox + hw, -hd, ox + hw, hd);
  add(mesh(new THREE.BoxGeometry(hw*2, .5, .3), M(glassy ? 0x6d4c3a : 0x5a3f2a), ox, .25, hd));
  for (const x of [-hw, hw]) add(mesh(new THREE.BoxGeometry(.3, 1.2, .3), glassy ? brass : M(0x5a3f2a), ox + x, .6, hd));
}

// 벽에 붙은 글자판
const signs = [];
function plaque(text, x, y, z, rotY=0, bg='#1f5c50', w=2.6, h=.8) {
  const mat = new THREE.MeshBasicMaterial({ color:0xffffff });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.y = rotY; add(m);
  signs.push({ mat, text, bg }); return m;
}
function sign(text, x, z, rotY=0, h=2.2, bg) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = rotY;
  add(mesh(new THREE.CylinderGeometry(.07, .07, h, 6), M(0x7a5a3a), 0, h/2, 0), grp); add(grp);
  const p = plaque(text, 0, h, .05, 0, bg, 2.4, .75); grp.add(p);
}
function paintSigns() { for (const s of signs) { s.mat.map = signTexture(s.text, s.bg); s.mat.needsUpdate = true; } }

// 문: side N/W/E/S, pos = 벽을 따라 가운데에서의 거리
function door(roomId, side, pos, to, color='#2d4f80') {
  const R = ROOMS[roomId], { ox, hw, hd } = R;
  let x, z, rot, mx, mz;
  if (side === 'N') { x = ox + pos; z = -hd + .17; rot = 0;          mx = x; mz = z + 1.3; }
  if (side === 'S') { x = ox + pos; z = hd - .17;  rot = Math.PI;    mx = x; mz = z - 1.3; }
  if (side === 'W') { x = ox - hw + .17; z = pos;  rot = Math.PI/2;  mx = x + 1.3; mz = z; }
  if (side === 'E') { x = ox + hw - .17; z = pos;  rot = -Math.PI/2; mx = x - 1.3; mz = z; }
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; add(g);
  const low = side === 'S';
  if (!low) add(mesh(new THREE.PlaneGeometry(1.9, 2.7), new THREE.MeshLambertMaterial({ color:new THREE.Color(color).multiplyScalar(.55) }), 0, 1.35, .02, false), g);
  if (!low) {
    for (const dx of [-1.05, 1.05]) add(mesh(new THREE.BoxGeometry(.22, 2.9, .3), M(0x8a6a3a), dx, 1.45, 0), g);
    add(mesh(new THREE.BoxGeometry(2.5, .26, .32), M(0x8a6a3a), 0, 2.95, 0), g);
    g.add(plaque(ROOMS[to].name, 0, 3.55, .12, 0, color, 2.4, .7));
  } else {   // 카메라 쪽 출구: 시야를 가리지 않게 낮은 안내판만
    add(mesh(new THREE.BoxGeometry(.1, .9, .1), M(0x8a6a3a), 1.6, .45, .35), g); g.add(plaque('나가기: ' + ROOMS[to].name, 1.6, 1.15, .42, Math.PI, color, 2.4, .6));
  }
  const mat = new THREE.Mesh(new THREE.CircleGeometry(.95, 28).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({ color:0x63e6c3, transparent:true, opacity:.55 }));
  mat.position.set(mx, .02, mz); add(mat); mats.push(mat);
  const P = { room:roomId, to, x:mx, z:mz, r:.85, side, name:ROOMS[to].name };
  portals.push(P); return P;
}
// 두 문을 서로 잇기: 들어가면 상대 문 발판 앞(방 안쪽으로 1.7)에서 나온다
function link(a, b) {
  const inward = p => ({ N:[0, 1.7], S:[0, -1.7], W:[1.7, 0], E:[-1.7, 0] })[p.side];
  a.spawn = [b.x + inward(b)[0], b.z + inward(b)[1]]; b.spawn = [a.x + inward(a)[0], a.z + inward(a)[1]];
}

function lamp(x, z, y=3.2, power=.8, color=0xffc27a) {
  const l = new THREE.Mesh(new THREE.SphereGeometry(.28, 12, 10), new THREE.MeshBasicMaterial({ color:0xffe2b0 })); l.position.set(x, y, z); add(l);
  const pl = new THREE.PointLight(color, power, 16, 2); pl.position.set(x, y - .3, z); add(pl);
}

// 루미풀 한 포기
function lumipul(x, z, s=1, hue=0x8ff5dc, parent=scene) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s);
  add(mesh(new THREE.CylinderGeometry(.05, .07, 1.1, 5), M(0x3f8f6b), 0, .55, 0), g);
  for (const r of [0, 2.1, 4.2]) {
    const leaf = mesh(new THREE.SphereGeometry(.28, 6, 4), M(0x4fb383), Math.cos(r)*.22, .45, Math.sin(r)*.22);
    leaf.scale.set(1, .25, .55); leaf.rotation.y = -r; add(leaf, g);
  }
  const fl = new THREE.Mesh(new THREE.IcosahedronGeometry(.22, 0), new THREE.MeshBasicMaterial({ color:hue }));
  fl.position.y = 1.18; add(fl, g); glows.push({ m:fl, ph:Math.random()*6.28, base:hue });
  add(g, parent); return g;
}
function bed(x, z, w, d, n) {
  add(mesh(new THREE.BoxGeometry(w, .6, d), M(0x8a5d3b), x, .3, z));
  add(mesh(new THREE.BoxGeometry(w-.3, .05, d-.3), M(0x4a3426), x, .61, z, false));
  for (let i = 0; i < n; i++) lumipul(x - w/2 + .6 + (i % Math.ceil(n/2)) * ((w-1.2)/Math.max(1,Math.ceil(n/2)-1)), z + (i < n/2 ? -d/4 : d/4), .8 + Math.random()*.3, [0x8ff5dc,0xc8a8ff,0xffb3dd][i%3]).position.y = .6;
  for (let xx = x - w/2 + .8; xx <= x + w/2 - .7; xx += 1.4) block(xx, z, d/2 + .35);
}
function bush(x, z, s=1) { add(mesh(new THREE.IcosahedronGeometry(.9*s, 0), M(0x3e8a5e), x, .7*s, z)); block(x, z, .9*s); }
function box(w, h, d, color, x, y, z, b) { const m = add(mesh(new THREE.BoxGeometry(w, h, d), M(color), x, y, z)); if (b) block(x, z, b); return m; }

/* 1) 루미풀 정원: 유리 온실, 분수, 화단 */
{
  const R = ROOMS.garden;
  shell(R, { floor:0xc98b62, line:0xa86c4a, glassy:true, H:4.6 });
  add(mesh(new THREE.PlaneGeometry(3, R.hd*2).rotateX(-Math.PI/2), M(0x7fa36a), 0, .012, 0, false));
  add(mesh(new THREE.PlaneGeometry(R.hw*2, 3).rotateX(-Math.PI/2), M(0x7fa36a), 0, .011, 0, false));
  for (let z = -R.hd; z <= R.hd - 3; z += 4.5) { const rib = mesh(new THREE.TorusGeometry(R.hw, .12, 6, 40, Math.PI), brass, 0, 4.6, z, false); rib.scale.set(1, .32, 1); add(rib); }
  add(mesh(new THREE.CylinderGeometry(2.2, 2.4, .6, 24), M(0x9aa3b5), 0, .3, -1));
  add(mesh(new THREE.CylinderGeometry(1.95, 1.95, .05, 24), new THREE.MeshLambertMaterial({ color:0x58c9d8, emissive:0x1a4f5a }), 0, .58, -1, false));
  add(mesh(new THREE.CylinderGeometry(.25, .35, 1.6, 10), M(0x9aa3b5), 0, .8, -1));
  lumipul(0, -1, 1.3, 0xbdfbe9).position.y = 1.4; block(0, -1, 2.6);
  bed(7.5, -6.6, 4, 1.4, 4); bed(-7.5, 5, 4.5, 1.6, 4);
  // 서쪽 연못
  add(mesh(new THREE.CylinderGeometry(1.8, 1.9, .3, 24), M(0x8a8f9a), -8.4, .15, -3.6)); add(mesh(new THREE.CylinderGeometry(1.6, 1.6, .05, 24), new THREE.MeshLambertMaterial({ color:0x58c9d8, emissive:0x15404a }), -8.4, .31, -3.6, false)); block(-8.4, -3.6, 2.1);
  // 설계 탁자 (정원 지도)
  box(2.6, .15, 1.6, 0x8a6a4a, 3.4, 1.0, -5.2); for (const [dx, dz] of [[-1.1,-.6],[1.1,-.6],[-1.1,.6],[1.1,.6]]) box(.14, 1, .14, 0x5a3f2a, 3.4 + dx, .5, -5.2 + dz);
  add(mesh(new THREE.BoxGeometry(2.2, .02, 1.3), M(0xe9f2d8), 3.4, 1.09, -5.2, false)); block(3.4, -5.2, 1.4); block(2.4, -5.2, .9); block(4.4, -5.2, .9);
  // 자리 표지판 (빛 시간)
  sign('북쪽 구석 ☀4시간', -10, -7.4, .4, 1.6, '#3b4a6b'); sign('동쪽 창가 ☀12시간', 10.6, -3.2, -.6, 1.6, '#7a5a1a');
  sign('남쪽 창 아래 ☀15시간', -6.5, 8.2, 0, 1.4, '#8a3a2a'); sign('서쪽 연못가 ☀8시간', -10.2, -1.2, .6, 1.6, '#1f5c70');
  bush(-10.8, -7.8, 1); bush(10.8, -7.8, 1); bush(10.8, 7.6, .9); bush(-10.8, 7.8, .9);
  add(mesh(new THREE.CylinderGeometry(.3, .35, .55, 12), M(0x6aa7c9), -3.4, .28, 6.6));          // 물뿌리개
  add(mesh(new THREE.CylinderGeometry(.04, .07, .8, 6), M(0x6aa7c9), -3.0, .55, 6.6)).rotation.z = -.9;
  lamp(0, -1, 5.2, .6); lamp(-7, 0, 4.6, .4); lamp(7, 0, 4.6, .4);
}
const dOffice = door('garden', 'N', -5, 'office', '#5a3f7a');
const dHall   = door('garden', 'N', 5, 'hall', '#2a3b5f');
const dLab    = door('garden', 'E', 0, 'lab', '#2d5f80');

/* 2) 원장실: 나무 바닥, 책상, 식물 도감 서가 */
{
  const R = ROOMS.office, o = R.ox;
  shell(R, { floor:0xa77750, line:0x8c6140, wall:0xe9dcbf });
  add(mesh(new THREE.PlaneGeometry(5, 3.4).rotateX(-Math.PI/2), M(0x7a3b4a), o, .01, -.6, false));   // 양탄자
  box(3.4, .18, 1.5, 0x6b4630, o, 1.0, -3.6, 2);
  for (const [dx, dz] of [[-1.5,-.6],[1.5,-.6],[-1.5,.6],[1.5,.6]]) box(.14, 1, .14, 0x4e3322, o + dx, .5, -3.6 + dz);
  box(.6, .45, .45, 0x2f6b9a, o - 1, 1.32, -3.7);
  add(mesh(new THREE.CylinderGeometry(.18, .14, .35, 10), M(0xe8e0cc), o + 1.1, 1.27, -3.5));
  // 서가 (서쪽 벽)
  box(.8, 3, 4.2, 0x5d3b26, o - 6.4, 1.5, -1); block(o - 6.3, -2.6, 1); block(o - 6.3, -1, 1); block(o - 6.3, .6, 1);
  const bc = [0x2f6b9a, 0x9a3b3b, 0x3b8a5a, 0xc29a3b, 0x6b4a9a];
  for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) add(mesh(new THREE.BoxGeometry(.5, .7, .3), M(bc[(i + r) % 5]), o - 5.95, .55 + r * .95, -2.6 + i * .4, false));
  plaque('식물 자료', o - 5.9, 3.3, -1, Math.PI/2, '#4a2f6b', 2.2, .6);
  lumipul(o + 5.6, -4.6, 1.1); lumipul(o + 5.6, 4.4, 1.1, 0xc8a8ff);
  lamp(o, -1, 3.3, 1.0);
}
const dOfficeOut = door('office', 'S', 0, 'garden', '#1f5c50');

/* 3) 흙 창고: 돌바닥, 선반, 흙 주머니 */
const sacks = {};
{
  const R = ROOMS.storage, o = R.ox;
  shell(R, { floor:0x8d877b, line:0x77716a, wall:0x7a6552 });
  box(R.hw * 2 - 1, .12, 1.2, 0x9c6b46, o, 1.4, -5.2); box(R.hw * 2 - 1, .12, 1.2, 0x9c6b46, o, 2.5, -5.2);
  for (let i = 0; i < 6; i++) box(.7, .6, .6, [0x9c7a56, 0xb08a60][i % 2], o - 5 + i * 2, 1.76, -5.2);
  block(o - 4, -5.2, 1); block(o, -5.2, 1); block(o + 4, -5.2, 1);
  box(1.2, 1, 1.2, 0x9c7a56, o + 5.4, .5, 3.6, .9); box(1, .8, 1, 0xb08a60, o + 5.6, 1.4, 3.6);
  ['blue','red','yellow'].forEach((k, i) => {
    const g = new THREE.Group(); g.position.set(o - 2.4 + i * 2.4, 0, -2.2);
    const body = mesh(new THREE.SphereGeometry(.75, 14, 10), M(0xd8c4a0), 0, .7, 0); body.scale.set(1, 1.15, .9); add(body, g);
    const band = mesh(new THREE.CylinderGeometry(.8, .8, .4, 14), M(SOILS[k].hex), 0, .75, 0); band.scale.set(1, 1, .92); add(band, g);
    add(mesh(new THREE.ConeGeometry(.35, .45, 10), M(0xc4ad84), 0, 1.6, 0), g);
    const soil = mesh(new THREE.SphereGeometry(.45, 10, 6, 0, 6.28, 0, 1.2), M(SOILS[k].hex), 0, 0, .95); soil.scale.y = .5; add(soil, g);
    add(g); sacks[k] = g; block(o - 2.4 + i * 2.4, -2.2, .9);
  });
  lamp(o, -1, 3.3, 1.1, 0xffb070);
}

/* 4) 실험실: 흰 타일, 화분 탁자, 작업대 */
{
  const R = ROOMS.lab, o = R.ox;
  shell(R, { floor:0xe4ecee, line:0xc9d6da, wall:0xd6e4e8 });
  for (const cx of [o - 3.2, o + 3.2]) {
    box(5, .15, 1.6, 0xf4f4f0, cx, .95, -4.6);
    for (const dx of [-2.3, 2.3]) box(.12, .95, 1.4, 0x9aa3b5, cx + dx, .47, -4.6);
    for (let i = 0; i < 4; i++) {
      const px = cx - 1.8 + i * 1.2;
      add(mesh(new THREE.CylinderGeometry(.32, .24, .5, 12), M(0xb9643e), px, 1.27, -4.6));
      add(mesh(new THREE.CylinderGeometry(.29, .29, .04, 12), M(0x4a3426), px, 1.5, -4.6, false));
      lumipul(px, -4.6, .55, 0x8ff5dc).position.y = 1.5;
    }
    for (let xx = cx - 2; xx <= cx + 2.1; xx += 1.3) block(xx, -4.6, 1);
  }
  plaque('실험 화분', o, 3.1, -6.8, 0, '#2d4f80', 2.4, .6);
  // 작업대
  box(3.2, .2, 1.8, 0xa0703f, o + 5.6, 1.0, 1.4); for (const [dx, dz] of [[-1.4,-.7],[1.4,-.7],[-1.4,.7],[1.4,.7]]) box(.18, 1, .18, 0x6b4630, o + 5.6 + dx, .5, 1.4 + dz);
  add(mesh(new THREE.BoxGeometry(.9, .04, .6), M(0xf3ecd6), o + 5, 1.12, 1.2, false)); add(mesh(new THREE.BoxGeometry(.9, .04, .6), M(0xf3ecd6), o + 6.2, 1.12, 1.5, false));
  block(o + 5.6, 1.4, 1.6); block(o + 4.4, 1.4, 1.1); block(o + 6.8, 1.4, 1.1);
  sign('작업대', o + 8, 3.4, -.5, 2.2, '#7a4a20');
  lamp(o - 3, -1, 3.3, .8, 0xfff2dd); lamp(o + 3, -1, 3.3, .8, 0xfff2dd);
}
const dLabOut = door('lab', 'S', -3, 'garden', '#1f5c50');

/* 5) 발표회장: 무대와 투표판, 객석 */
{
  const R = ROOMS.hall, o = R.ox;
  shell(R, { floor:0xb07a4a, line:0x956238, wall:0x2a3b5f });
  box(10, .5, 3, 0x8a5d3b, o, .25, -5.3);
  box(4.4, 2.6, .2, 0x2a3b5f, o, 2.1, -6.1); add(mesh(new THREE.BoxGeometry(4, 2.2, .05), M(0xf3ecd6), o, 2.1, -5.98, false));
  for (let i = 0; i < 18; i++) add(mesh(new THREE.CircleGeometry(.12, 10), new THREE.MeshBasicMaterial({ color:0xf2c230 }), o - 1.6 + (i % 9) * .4, 2.6 - Math.floor(i / 9) * .35, -5.94, false));
  for (let i = 0; i < 6; i++) { const sx = (i % 2 ? 1 : -1) * (3 + Math.floor(i / 2) * 1.6); box(1.1, .5, .9, 0x6b2a3a, o + sx, .25, 2.4, .7); }
  block(o - 4, -5.3, 1.6); block(o, -5.3, 1.6); block(o + 4, -5.3, 1.6);
  plaque('루미풀 발표회', o, 3.2, -6.8, 0, '#b0304a', 3, .7);
  lamp(o - 3, -3, 3.3, .9, 0xffe0b0); lamp(o + 3, -3, 3.3, .9, 0xffe0b0);
  box(1.4, .9, 1.1, 0xb08a60, o - 4, .45, 2.4, 1); add(mesh(new THREE.BoxGeometry(1.5, .1, 1.2), M(0x8a6a3a), o - 4, .95, 2.4));   // 새 식물 상자
}
const dHallOut = door('hall', 'S', 0, 'garden', '#1f5c50');
link(dOffice, dOfficeOut); link(dHall, dHallOut); link(dLab, dLabOut);

/* ---------- 인물 ---------- */
function person({ coat, skin=0xf1c9a5, hair=0x3b2a20, hat, accent=0xffffff, scale=1 }) {
  const g = new THREE.Group();
  const body = mesh(new THREE.CylinderGeometry(.34, .46, 1.1, 12), M(coat), 0, .85, 0); add(body, g);
  add(mesh(new THREE.SphereGeometry(.34, 12, 10), M(coat), 0, 1.38, 0), g);
  const head = mesh(new THREE.SphereGeometry(.38, 16, 12), M(skin), 0, 1.86, 0); add(head, g);
  add(mesh(new THREE.SphereGeometry(.4, 16, 10, 0, 6.28, 0, 1.4), M(hair), 0, 1.92, -.02), g);
  for (const dx of [-.13, .13]) add(mesh(new THREE.SphereGeometry(.045, 6, 6), M(0x1d1d2b), dx, 1.88, .34, false), g);
  add(mesh(new THREE.BoxGeometry(.5, .08, .1), M(accent), 0, 1.36, .3, false), g);
  for (const dx of [-.16, .16]) add(mesh(new THREE.CylinderGeometry(.1, .1, .35, 8), M(0x3a3348), dx, .18, 0), g);
  if (hat === 'wide') { add(mesh(new THREE.CylinderGeometry(.7, .7, .05, 20), M(0x6b4f2a), 0, 2.16, 0), g); add(mesh(new THREE.CylinderGeometry(.32, .36, .3, 16), M(0x6b4f2a), 0, 2.3, 0), g); }
  if (hat === 'cap') { add(mesh(new THREE.SphereGeometry(.4, 12, 8, 0, 6.28, 0, 1.3), M(accent), 0, 2.0, 0), g); add(mesh(new THREE.BoxGeometry(.5, .05, .3), M(accent), 0, 2.02, .35), g); }
  if (hat === 'bun') add(mesh(new THREE.SphereGeometry(.18, 10, 8), M(hair), 0, 2.3, -.15), g);
  if (hat === 'goggles') add(mesh(new THREE.TorusGeometry(.38, .05, 6, 20), M(accent), 0, 2.08, 0), g).rotation.x = Math.PI/2;
  g.scale.setScalar(scale); g.userData.body = body;
  return g;
}
const player = person({ coat:0xf4f1ea, hair:0x2b1e18, accent:0x63e6c3, hat:'goggles' });
player.position.set(S.pos.x, 0, S.pos.z); player.rotation.y = Math.PI; add(player);

/* AI 로봇 피코: 학생을 따라다니는 도우미 */
const robot = new THREE.Group();
{ const white = M(0xeef4f6), teal = M(0x2fb59a);
  const bodyR = mesh(new THREE.CylinderGeometry(.32, .38, .6, 16), white, 0, .9, 0); robot.add(bodyR);
  const ring = mesh(new THREE.TorusGeometry(.34, .05, 6, 20), teal, 0, .72, 0); ring.rotation.x = Math.PI/2; robot.add(ring);
  const headR = mesh(new THREE.SphereGeometry(.36, 18, 14), white, 0, 1.45, 0); headR.scale.set(1.15, .9, 1); robot.add(headR);
  const face = new THREE.Mesh(new THREE.CircleGeometry(.26, 20), new THREE.MeshBasicMaterial({ color:0x1d2b3a })); face.position.set(0, 1.45, .32); robot.add(face);
  const eyeM = new THREE.MeshBasicMaterial({ color:0x63e6c3 });
  for (const dx of [-.09, .09]) { const e = new THREE.Mesh(new THREE.CircleGeometry(.05, 12), eyeM); e.position.set(dx, 1.48, .335); robot.add(e); }
  robot.add(mesh(new THREE.CylinderGeometry(.02, .02, .3, 6), teal, 0, 1.85, 0));
  const tip = new THREE.Mesh(new THREE.SphereGeometry(.07, 10, 8), eyeM); tip.position.y = 2.02; robot.add(tip);
  robot.userData = { eyeM, tip };
}
robot.position.set(70.8, 0, -3.6); robot.scale.setScalar(.9); add(robot);
const robotIt = { id:'robot', kind:'npc', name:'🤖 피코', obj:robot, x:robot.position.x, z:robot.position.z, r:1.8, label:'피코에게 말 걸기' };
G.robot = {
  off:false,
  join(silent) { S.robotJoined = true; if (!silent) { log('ai_join'); G.sfx?.('robot'); } refreshBadge(); },
  setOff(v) { if (this.off && !v) G.sfx?.('robot'); this.off = !!v; robot.userData.eyeM.color.setHex(v ? 0x555b66 : 0x63e6c3); log('ai_state', { on:!v }); refreshBadge(); },
};
function updateRobot(dt, t) {
  if (S.robotJoined) {
    const p = player.position, a = player.rotation.y;
    const tx = p.x - Math.sin(a) * 1.3 + Math.cos(a) * 1.1, tz = p.z - Math.cos(a) * 1.3 - Math.sin(a) * 1.1;
    if (Math.abs(robot.position.x - p.x) > 30) robot.position.set(tx, 0, tz);
    robot.position.x += (tx - robot.position.x) * Math.min(1, dt * 3); robot.position.z += (tz - robot.position.z) * Math.min(1, dt * 3);
    const dx = p.x - robot.position.x, dz = p.z - robot.position.z; if (Math.hypot(dx, dz) > .3) robot.rotation.y = Math.atan2(dx, dz);
  }
  robot.position.y = .15 + Math.sin(t * 2.4) * .08;
  robotIt.x = robot.position.x; robotIt.z = robot.position.z; robotIt.room = roomOf(robotIt.x);
  robot.userData.tip.visible = !G.robot.off || Math.sin(t * 4) > 0;
}

const NPCS = {
  teacher:  { name:'원장님', look:{ coat:0x3f5f8a, hair:0x2a1d18, hat:'bun', accent:0xffc861 }, pos:[70, -2.2], face:0 },
  keeper:   { name:'관리인 솔', look:{ coat:0x4f7a3a, hair:0x6b4a2a, hat:'cap', accent:0xe2a043 }, pos:[-4.6, 6.2], face:.6 },
  friend:   { name:'하늘', look:{ coat:0xf4f1ea, hair:0x1d1d2b, accent:0x7fb3ff, scale:.92 }, pos:[4.4, 3.8], face:-2.4 },
  leader:   { name:'도윤', look:{ coat:0xf4f1ea, hair:0x6b3a1a, accent:0xffc861, hat:'goggles', scale:.94 }, pos:[7, 5.4], face:-2.2 },
  visitor:  { name:'방문객', look:{ coat:0xc0607a, hair:0x5a3a2a, hat:'wide', accent:0xffffff }, pos:[284.5, 2.6], face:-.6 },
};
const EXTRAS = [
  { name:'방문객', look:{ coat:0x6a8ac0, hair:0x8a5a2a, accent:0xa0e070 }, pos:[274.5, -1.2], face:.4 },
  { name:'방문객', look:{ coat:0xe0a050, hair:0x2a2a2a, accent:0xe07070, hat:'bun' }, pos:[286, -1.6], face:-.4 },
];
const interactables = [];
for (const [id, n] of Object.entries(NPCS)) {
  const g = person(n.look); g.position.set(n.pos[0], 0, n.pos[1]); g.rotation.y = n.face; add(g);
  n.obj = g; n.id = id; block(n.pos[0], n.pos[1], .7);
  interactables.push({ id, kind:'npc', name:n.name, obj:g, x:n.pos[0], z:n.pos[1], r:2.3, label:'말 걸기' });
}
EXTRAS.forEach((n, i) => {
  const g = person(n.look); g.position.set(n.pos[0], 0, n.pos[1]); g.rotation.y = n.face; add(g);
  block(n.pos[0], n.pos[1], .7);
  interactables.push({ id:'extra'+i, kind:'npc', name:n.name, obj:g, x:n.pos[0], z:n.pos[1], r:2.1, label:'말 걸기' });
});
interactables.push({ id:'lab', kind:'thing', name:'실험 화분', x:210, z:-3.2, r:2.5, label:'화분 살펴보기' });
interactables.push({ id:'design', kind:'thing', name:'설계 탁자', x:3.4, z:-5.2, r:2.4, label:'설계 탁자 살펴보기' });
interactables.push({ id:'shelf', kind:'thing', name:'자료 서가', x:64.4, z:-1, r:2.4, label:'자료 살펴보기' });
interactables.push({ id:'board', kind:'thing', name:'설명판', x:280, z:-3.2, r:2.6, label:'설명판 살펴보기' });
interactables.push({ id:'newplant', kind:'thing', name:'새 식물 상자', x:276, z:2.4, r:2.2, label:'상자 살펴보기' });
interactables.push({ id:'fountain', kind:'thing', name:'분수', x:0, z:-1, r:3.3, label:'분수 살펴보기' });
interactables.push(robotIt);
for (const it of interactables) it.room = roomOf(it.x);

/* 이름표 (HTML) */
const labelsEl = $('labels');
const nameTags = interactables.filter(i => i.kind === 'npc').map(i => {
  const el = document.createElement('div'); el.className = 'nm'; el.textContent = i.name; labelsEl.appendChild(el); return { i, el };
});
const thingMark = document.createElement('div'); thingMark.className = 'nm'; thingMark.style.display = 'none'; labelsEl.appendChild(thingMark);

/* 갈 곳 안내 화살표: 3D 화살표 + 화면 밖이면 가장자리 화살표 */
const arrow = new THREE.Group();
{ const am = new THREE.MeshBasicMaterial({ color:0xffc861 });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(.45, .9, 4), am); cone.rotation.x = Math.PI; arrow.add(cone);
  const stem = new THREE.Mesh(new THREE.BoxGeometry(.28, .7, .28), am); stem.position.y = .75; arrow.add(stem); }
arrow.visible = false; add(arrow);
const edgeArrow = $('edgeArrow');

/* ---------- 조작 ---------- */
const keys = {};
let joyVec = { x:0, z:0 }, joyId = null, joyStart = null;
addEventListener('keydown', e => {
  if (!S.started || e.target.tagName === 'INPUT' || !document.getElementById('restartPop')?.classList.contains('hidden')) return;
  keys[e.code] = true;
  if ((e.code === 'Space' || e.code === 'Enter') && !panelOpen() && !G.flow?.busy()) { e.preventDefault(); onAction(); }
  if (e.code === 'KeyN' && !dlgOpen()) togglePanel();
  if (e.code === 'Escape') closePanel();
  if (dlgOpen() && /^Digit[1-4]$/.test(e.code)) { const b = $('choices').children[+e.code.slice(5) - 1]; if (b) b.click(); }
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

const joyEl = $('joy'), joyKnob = joyEl.firstElementChild;
canvas.addEventListener('pointerdown', e => {
  if (!S.started || dlgOpen()) { if (dlgOpen()) onAction(); return; }
  if (e.pointerType === 'mouse' || e.clientX > innerWidth * .6) return;
  joyId = e.pointerId; joyStart = { x:e.clientX, y:e.clientY };
  joyEl.style.left = e.clientX + 'px'; joyEl.style.top = e.clientY + 'px'; joyEl.classList.remove('hidden');
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerId !== joyId) return;
  let dx = e.clientX - joyStart.x, dy = e.clientY - joyStart.y; const d = Math.hypot(dx, dy), max = 50;
  if (d > max) { dx *= max/d; dy *= max/d; }
  joyKnob.style.transform = `translate(${dx}px,${dy}px)`;
  joyVec = { x: dx / max, z: dy / max };
});
const joyEnd = e => { if (e.pointerId !== joyId) return; joyId = null; joyVec = { x:0, z:0 }; joyEl.classList.add('hidden'); joyKnob.style.transform = ''; };
canvas.addEventListener('pointerup', joyEnd); canvas.addEventListener('pointercancel', joyEnd);
// 데스크톱: 마우스로 바닥 클릭은 쓰지 않음 (키보드 이동)
$('act').addEventListener('click', onAction);

/* ---------- 대화 ---------- */
const dlg = $('dlg'), dlgText = $('dlgText'), dlgWho = $('dlgWho'), choicesEl = $('choices');
let queue = [], typing = null, cur = null, onDone = null;
const dlgOpen = () => !dlg.classList.contains('hidden');
function say(lines, done) { queue = lines.slice(); onDone = done || null; dlg.classList.remove('hidden'); $('hint').classList.add('hidden'); $('act').classList.add('hidden'); next(); }
function next() {
  if (typing) { finishTyping(); return; }
  if (cur && cur.choices) return;                 // 선택지를 골라야 넘어감
  cur = queue.shift();
  if (!cur) { dlg.classList.add('hidden'); const d = onDone; onDone = null; d && d(); return; }
  if (typeof cur === 'function') { const r = cur(); cur = null; if (Array.isArray(r)) queue.unshift(...r); next(); return; }
  dlgWho.textContent = cur.who || ''; dlgWho.style.display = cur.who ? '' : 'none';
  log('line', { who: cur.who || '설명', text: cur.text.replace(/\{name\}/g, '').slice(0, 40) });
  choicesEl.innerHTML = ''; $('dlgNext').style.visibility = 'hidden';
  const text = cur.text.replace(/\{name\}/g, S.name); let i = 0;
  dlgText.textContent = '';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // 글자는 초등학생이 읽는 속도로 한 글자씩(약 0.12초), 쉼표·마침표 뒤에는 잠깐 쉼. 글자가 나올 때마다 '또독'
  const CHAR_MS = 120, PAUSE = { ',':220, '.':380, '!':380, '?':380, '…':380 };
  const step = () => {
    i += 1; const ch = text[i - 1]; dlgText.textContent = text.slice(0, i);
    if (ch && !/[\s.,!?…~'"“”‘’()]/.test(ch)) G.sfxTick?.();
    if (i >= text.length) { finishTyping(); return; }
    typing.timer = setTimeout(step, reduce ? 1 : CHAR_MS + (PAUSE[ch] || 0));
  };
  typing = { text, timer: setTimeout(step, reduce ? 1 : 60) };
}
function finishTyping() {
  clearTimeout(typing.timer); dlgText.textContent = typing.text; typing = null;
  if (cur && cur.choices) {
    cur.choices.forEach((c, k) => {
      const b = document.createElement('button'); b.className = 'choice'; b.id = 'choice' + k;
      if (c.sw) { const sw = document.createElement('span'); sw.className = 'sw'; sw.style.background = c.sw; b.appendChild(sw); }
      b.appendChild(document.createTextNode(c.label));
      b.addEventListener('click', ev => { ev.stopPropagation(); const pick = cur; cur = null; choicesEl.innerHTML = ''; const r = c.then && c.then(); if (Array.isArray(r)) queue.unshift(...r); next(); });
      choicesEl.appendChild(b);
    });
  } else $('dlgNext').style.visibility = 'visible';
}
dlg.addEventListener('click', () => next());

/* ---------- 진행 (1단계 범위) ---------- */
const QUEST = { meetTeacher: '원장실에서 원장님 만나기' };
function setStep(step) { S.step = step; log('step', { step }); refreshQuest(); }
function refreshQuest() { const q = QUEST[S.step] ?? (S.step === 'done' ? '정원을 둘러보며 내가 키운 식물을 살펴보세요' : G.flow?.questText() ?? ''); $('questText').textContent = typeof q === 'function' ? q() : q; renderTodo(); }

/* 할 일 목록: 미션마다 새 목록이 생기고, 끝낸 일은 체크된 뒤 사라진다 */
const MISSION_NAME = { 1:'실험 꾸미기', 2:'실험 결과 보기', 3:'정원 꾸미기', 4:'발표회 준비' };
function todoGroup() {
  if (S.step === 'done') return { key:'done', badge:'자유 시간', items:[{ id:'done', text:'정원에서 내가 키운 식물 살펴보기' }] };
  if (QUEST[S.step]) return { key:S.step, badge:'시작', items:[{ id:S.step, text:QUEST[S.step] }] };
  const steps = G.flow?.STEPS || [], cur = steps.find(x => x.id === S.step);
  if (!cur) return null;
  if (!cur.mission) return { key:cur.id, badge:'마무리', items:[{ id:cur.id, text:cur.quest }] };
  return { key:'m' + cur.mission, badge:`미션 ${cur.mission} · ${MISSION_NAME[cur.mission]}`, items:steps.filter(x => x.mission === cur.mission).map(x => ({ id:x.id, text:x.quest })) };
}
let todoKey = null, todoTimer = 0;
function todoLi(it) { const li = document.createElement('li'); li.dataset.id = it.id; li.innerHTML = '<i aria-hidden="true"></i><span></span>'; li.querySelector('span').textContent = it.text; return li; }
function todoCheck(li) { if (li.classList.contains('done')) return; li.classList.add('done'); li.setAttribute('aria-label', li.textContent + ' (완료)'); setTimeout(() => li.classList.add('gone'), 1100); setTimeout(() => li.remove(), 1600); }
function renderTodo() {
  const g = todoGroup(), list = $('todoList'); if (!g || !list) return;
  const idx = g.items.findIndex(x => x.id === S.step);
  const mark = () => list.querySelectorAll('li').forEach(li => { const i = g.items.findIndex(x => x.id === li.dataset.id); li.classList.toggle('now', i === idx); if (i > -1 && i < idx) todoCheck(li); });
  if (g.key === todoKey) { mark(); return; }
  const first = todoKey === null; todoKey = g.key; clearTimeout(todoTimer);
  list.querySelectorAll('li').forEach(todoCheck);               // 이전 미션 할 일은 모두 체크하고 사라짐
  todoTimer = setTimeout(() => {
    list.innerHTML = ''; $('todoBadge').textContent = g.badge;
    g.items.forEach((it, i) => { if (i < idx) return; const li = todoLi(it); li.classList.add('new'); li.style.animationDelay = `${(i - Math.max(idx, 0)) * 120}ms`; list.appendChild(li); });
    mark(); $('quest').classList.remove('pop'); void $('quest').offsetWidth; $('quest').classList.add('pop');
  }, first ? 0 : 1300);
}

/* 식물 보관함: 식물 키우기에 성공할 때마다 하나씩 들어온다 */
const PLANT_BOX = [
  { id:'moonbean', name:'달빛콩', icon:'🌱', after:'s6', desc:'실험실 화분에서 키워 결과까지 확인한 달빛콩이에요.' },
  { id:'mossstar', name:'이끼별', icon:'🌿', after:'s8', desc:'정원에 자리를 정해 심은 이끼별이에요.' },
  { id:'droplet',  name:'물방울초', icon:'🪴', after:'s9', desc:'정원에 자리를 정해 심은 물방울초예요.' },
  { id:'starflower', name:'별꽃', icon:'🌼', after:'s11', desc:'발표회장에 새로 들어온 상자에서 살펴본 별꽃이에요.' },
];
function renderPlantBox(newId) {
  const box = $('plantSlots'); if (!box) return; S.plants = S.plants || [];
  box.innerHTML = '';
  PLANT_BOX.forEach(p => {
    const has = S.plants.includes(p.id), b = document.createElement('button');
    b.className = 'pslot' + (has ? '' : ' empty') + (p.id === newId ? ' got' : '');
    b.innerHTML = `<span>${has ? p.icon : '?'}</span><small>${has ? p.name : '???'}</small>`;
    b.setAttribute('aria-label', has ? `${p.name} 보기` : '아직 키우지 않은 식물');
    b.addEventListener('click', () => { G.sfx?.('button'); if (!has) { toast('아직 비어 있어요. 미션을 하며 식물을 키워 보세요!'); return; } log('plant_view', { plant:p.name }); toast(`${p.icon} ${p.name}: ${p.desc}`); });
    box.appendChild(b);
  });
  $('plantBox').classList.toggle('hidden', !S.started);
}
function plantAfter(stepId) {
  const p = PLANT_BOX.find(x => x.after === stepId); S.plants = S.plants || [];
  if (!p || S.plants.includes(p.id)) return;
  S.plants.push(p.id); log('plant_get', { plant:p.name }); renderPlantBox(p.id);
  setTimeout(() => { G.sfx?.('robot'); toast(`${p.icon} ${p.name} 키우기 성공! 식물 보관함에 넣었어요.`); }, 900);
}
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.remove('hidden'); t.style.opacity = 1; clearTimeout(toast.h); toast.h = setTimeout(() => { t.style.opacity = 0; setTimeout(() => t.classList.add('hidden'), 300); }, 2600); }

const D = NPCS;
function talk(it) {
  log('interact', { target: it.id });
  if (G.flow && G.flow.talk(it)) return;
  if (it.say) return say([{ text: it.say }]);
  if (it.id === 'teacher') {
    if (S.step === 'meetTeacher') return say([
      { who:'원장님', text:'어서 와요, {name} 연구원! 이 오래된 온실을 멋진 식물원으로 바꿔 보려고 해요.' },
      { who:'원장님', text:'첫 식물은 달빛콩이에요. 우리 학교 온실에서만 자라는 콩이라, 빛·물·비료를 얼마나 줘야 잘 자라는지 아직 아무도 몰라요.' },
      { who:'원장님', text:'혼자 하기 힘들 테니 도우미를 붙여 줄게요. AI 로봇 피코예요.' },
      () => { G.robot.join(); return []; },
      { who:'🤖 피코', text:'안녕하세요! 저는 AI 로봇 피코예요. 함께 다니면서 도와드릴게요. 궁금하면 언제든 저에게 말을 걸어 주세요.' },
      { who:'원장님', text:'정원 동쪽 문으로 가면 실험실이에요. 미션 1부터 시작해 볼까요?' },
    ], () => G.flow.start());
    return say([{ who:'원장님', text:`지금 할 일: ${$('questText').textContent}` }]);
  }
  if (it.id === 'robot') {
    if (G.robot.off) { log('ai_request', { off:true, context:'free' }); return say([{ text:'피코는 충전 중이에요.' }]); }
    log('ai_request', { context:'free' });
    return say([{ who:'🤖 피코', text:`지금은 '${$('questText').textContent}' 차례예요. 노란 화살표를 따라가요!` }]);
  }
  if (it.id === 'shelf') { log('info_view', { what:'자료 서가' }); G.note.unlock('map'); return say([{ text:'식물 자료와 정원 지도가 꽂혀 있어요. 기록장에 정원 지도를 붙였어요.' }]); }
  const lines = {
    keeper:  [{ who:D.keeper.name, text:'정원 문단속이랑 물 주기는 내가 맡고 있어요. 식물원이 되면 정말 예쁘겠네요.' }],
    friend:  [{ who:D.friend.name, text:'{name}! 나는 하늘이야. 우리 반 식물원, 멋지게 만들어 보자!' }],
    leader:  [{ who:D.leader.name, text:'나는 도윤이야. 실험 결과는 기록장에 꼼꼼히 남기자.' }],
  };
  if (lines[it.id]) {
    if (S.step === 'meetTeacher') return say([{ who:it.name, text:'원장님이 원장실에서 기다리고 계세요. 노란 화살표를 따라가 보세요.' }]);
    return say(lines[it.id]);
  }
  if (it.id.startsWith('extra') || it.id === 'visitor') return say([{ who:it.name, text:'식물원이 문을 열면 꼭 구경하러 올게요!' }]);
  const things = {
    lab:      '달빛콩 화분이 줄지어 놓여 있어요.',
    design:   '정원 지도가 펼쳐진 설계 탁자예요.',
    board:    '설명판을 세울 자리예요.',
    newplant: '새 식물이 들어올 상자 자리예요.',
    fountain: '오래된 분수예요. 물이 다시 흐르기 시작했어요.',
  };
  if (things[it.id]) say([{ text: things[it.id] }]);
}
function refreshBadge() { const b = $('predBadge'); if (!S.robotJoined) { b.classList.add('hidden'); return; } b.classList.remove('hidden'); b.querySelector('i').style.background = G.robot.off ? '#777' : '#63e6c3'; b.querySelector('b').textContent = G.robot.off ? '피코 충전 중' : '피코와 함께'; }

/* ---------- 엔딩: 정원으로 나가 내가 자리를 정한 식물이 자란 모습 보기 ----------
   미션 3에서 고른 자리(S7 달빛콩, S8 이끼별, S9 물방울초)에 식물이 자라고, 정원 곳곳에 꽃이 핀다.
   잘 골랐는지 맞고 틀림은 보여 주지 않는다(모든 식물이 똑같이 핀다). */
const SPOT_AT = { south:[-4.8, 7.0], east:[9.2, -2.4], center:[3.4, 1.4], pond:[-6.0, -4.6], north:[-8.6, -6.2] };
const SPOT_KO = { south:'남쪽 유리창 아래', east:'동쪽 창가', center:'가운데 화단', pond:'서쪽 연못가', north:'북쪽 구석' };
const MY_PLANTS = [
  { item:'s7', name:'달빛콩',   dflt:'east',  stem:0x4f9a5a, leaf:0x6cc47a, flower:0xfff1a8, glow:0xfff7c9 },
  { item:'s8', name:'이끼별',   dflt:'north', stem:0x3f7a4a, leaf:0x5fae6a, flower:0xc8f7ff, glow:0xe6fbff, low:true },
  { item:'s9', name:'물방울초', dflt:'pond',  stem:0x3f8f7b, leaf:0x5bb8a0, flower:0x7fc8ff, glow:0xbfe6ff },
];
function myPlant(p) {
  const g = new THREE.Group();
  add(mesh(new THREE.CylinderGeometry(.55, .45, .5, 16), M(0xb9643e), 0, .25, 0), g);              // 화분
  add(mesh(new THREE.CylinderGeometry(.5, .5, .04, 16), M(0x4a3426), 0, .5, 0, false), g);
  const h = p.low ? .9 : 1.7;
  add(mesh(new THREE.CylinderGeometry(.06, .09, h, 6), M(p.stem), 0, .5 + h / 2, 0), g);
  for (let k = 0; k < (p.low ? 7 : 6); k++) {
    const a = k * 2.4, y = .6 + (p.low ? .15 : k * .22);
    const leaf = mesh(new THREE.SphereGeometry(.34, 8, 5), M(p.leaf), Math.cos(a) * .32, y, Math.sin(a) * .32);
    leaf.scale.set(1, .22, .55); leaf.rotation.y = -a; add(leaf, g);
  }
  for (let k = 0; k < 3; k++) {
    const fl = new THREE.Mesh(new THREE.IcosahedronGeometry(.2, 0), new THREE.MeshBasicMaterial({ color:p.flower }));
    fl.position.set(Math.cos(k * 2.1) * .28, .5 + h + (k ? -.18 : .05), Math.sin(k * 2.1) * .28); g.add(fl); glows.push({ m:fl, ph:Math.random() * 6.28, base:p.flower });
  }
  const pl = new THREE.PointLight(p.glow, .7, 5, 2); pl.position.y = .6 + h; g.add(pl);
  return g;
}
let finaleBuilt = false;
/* 엔딩용 바깥 정원: 온실 밖 하늘 아래 큰 정원 (마지막에만 감) */
const OX = ROOMS.outside.ox;
function buildOutside() {
  const R = ROOMS.outside, gw = R.hw * 2 + 30, gd = R.hd * 2 + 24;
  add(mesh(new THREE.PlaneGeometry(gw, gd).rotateX(-Math.PI/2), M(0x7cc96a), OX, -0.01, 0, false));
  for (let k = 0; k < 140; k++) { const x = OX + (Math.random() - .5) * gw, z = (Math.random() - .5) * gd; add(mesh(new THREE.ConeGeometry(.08, .35, 3), M(0x5fae55), x, .17, z, false)); }
  // 흙길 (+자)
  add(mesh(new THREE.PlaneGeometry(3, R.hd * 2).rotateX(-Math.PI/2), M(0xe3c79a), OX, .005, 0, false));
  add(mesh(new THREE.PlaneGeometry(R.hw * 2, 2.4).rotateX(-Math.PI/2), M(0xe3c79a), OX, .006, 1.4, false));
  // 하얀 울타리
  const fence = (x1, z1, x2, z2) => { const len = Math.hypot(x2 - x1, z2 - z1), n = Math.ceil(len / 1.2);
    for (let i = 0; i <= n; i++) { const t = i / n; add(mesh(new THREE.BoxGeometry(.18, 1, .18), M(0xfaf6ee), x1 + (x2 - x1) * t, .5, z1 + (z2 - z1) * t)); }
    const rail = mesh(new THREE.BoxGeometry(len, .1, .08), M(0xfaf6ee), (x1 + x2) / 2, .75, (z1 + z2) / 2); rail.rotation.y = -Math.atan2(z2 - z1, x2 - x1); add(rail);
    const rail2 = rail.clone(); rail2.position.y = .4; add(rail2); };
  const L = OX - R.hw, Rr = OX + R.hw;
  fence(L, -R.hd, Rr, -R.hd); fence(L, -R.hd, L, R.hd); fence(Rr, -R.hd, Rr, R.hd); fence(L, R.hd, OX - 2, R.hd); fence(OX + 2, R.hd, Rr, R.hd);
  // 정원 문 아치
  for (const s of [-1.9, 1.9]) add(mesh(new THREE.BoxGeometry(.3, 3.2, .3), M(0xfaf6ee), OX + s, 1.6, R.hd));
  const arch = mesh(new THREE.TorusGeometry(1.9, .14, 8, 24, Math.PI), M(0xfaf6ee), OX, 3.2, R.hd); add(arch);
  for (let k = 0; k < 10; k++) { const a = k / 9 * Math.PI; add(mesh(new THREE.SphereGeometry(.22, 6, 4), M([0xff8fb8, 0xffd36b, 0xffffff][k % 3]), OX + Math.cos(a) * 1.9, 3.2 + Math.sin(a) * 1.9, R.hd + .1, false)); }
  // 둥근 나무
  const tree = (x, z, s = 1) => { add(mesh(new THREE.CylinderGeometry(.22 * s, .3 * s, 1.6 * s, 7), M(0x8a5d3b), x, .8 * s, z)); add(mesh(new THREE.IcosahedronGeometry(1.3 * s, 1), M(0x4caf6a), x, 2.3 * s, z)); add(mesh(new THREE.IcosahedronGeometry(.9 * s, 1), M(0x6cc47a), x + .5 * s, 2.9 * s, z + .3 * s)); block(x, z, .5 * s); };
  [[-14, -9], [-9, -9.6], [9, -9.4], [14, -8.6], [-14.6, 2], [14.6, 3], [-14, 9], [14, 9.2]].forEach(([x, z], k) => tree(OX + x, z, k % 2 ? 1.1 : 1.3));
  // 무지개 꽃밭
  const cols = [0xff6f91, 0xffb347, 0xffe66b, 0x8ee67a, 0x6fc3ff, 0xb68cff];
  for (const [bx, bz] of [[-10, -5.5], [10, -5.5], [-10, 6.5], [10, 6.5]]) {
    add(mesh(new THREE.CylinderGeometry(2.4, 2.6, .35, 20), M(0x8a5d3b), OX + bx, .17, bz)); block(OX + bx, bz, 2.5);
    for (let k = 0; k < 16; k++) { const a = k * 2.4, r = .4 + (k % 4) * .5; const f = new THREE.Group(); f.position.set(OX + bx + Math.cos(a) * r, .35, bz + Math.sin(a) * r);
      add(mesh(new THREE.CylinderGeometry(.03, .03, .5, 4), M(0x3f8f6b), 0, .25, 0), f); const h = new THREE.Mesh(new THREE.SphereGeometry(.17, 6, 5), new THREE.MeshBasicMaterial({ color:cols[k % 6] })); h.position.y = .55; f.add(h); add(f); }
  }
  // 분수
  add(mesh(new THREE.CylinderGeometry(1.7, 1.9, .5, 24), M(0xd9d4c7), OX, .25, -3)); add(mesh(new THREE.CylinderGeometry(1.45, 1.45, .06, 24), new THREE.MeshLambertMaterial({ color:0x6fc3ff }), OX, .5, -3, false));
  add(mesh(new THREE.CylinderGeometry(.18, .25, 1.4, 10), M(0xd9d4c7), OX, 1, -3)); add(mesh(new THREE.SphereGeometry(.4, 10, 6), new THREE.MeshLambertMaterial({ color:0xaee3ff, transparent:true, opacity:.8 }), OX, 1.85, -3)); block(OX, -3, 2);
  sign('🎉 비밀의 식물원', OX - 4.2, -6.4, 0, 2.6, '#c0392b');
  // 풍선
  for (let k = 0; k < 9; k++) { const x = OX + (k - 4) * 3.2, z = -10.2 + (k % 2) * .6; add(mesh(new THREE.SphereGeometry(.45, 10, 8), M(cols[k % 6]), x, 3.4 + (k % 3) * .4, z, false)); add(mesh(new THREE.CylinderGeometry(.01, .01, 2.6, 3), M(0xffffff), x, 1.8 + (k % 3) * .4, z, false)); }
}
G.finale = (done, instant) => {
  const build = () => {
    if (finaleBuilt) return; finaleBuilt = true;
    buildOutside();
    S.room = 'outside'; player.position.set(OX, 0, 8.6); player.rotation.y = Math.PI; robot.position.set(OX + 1.4, 0, 9.2);
    // 원장님과 방문객들도 정원으로
    const move = (obj, x, z, face) => { x += OX; obj.position.set(x, 0, z); obj.rotation.y = face; block(x, z, .7); const it = interactables.find(i => i.obj === obj); if (it) { it.x = x; it.z = z; it.room = 'outside'; } };
    move(NPCS.teacher.obj, -1.8, 3.4, .3); NPCS.teacher.pos = [OX - 1.8, 3.4]; NPCS.teacher.face = .3;
    move(NPCS.visitor.obj, 6.2, 1.8, -1.2); NPCS.visitor.pos = [OX + 6.2, 1.8]; NPCS.visitor.face = -1.2;
    EXTRAS.forEach((n, k) => { const o = interactables.find(i => i.id === 'extra' + k).obj; move(o, [-3.6, 8.6][k], [0.6, 2.4][k], [.8, -1.6][k]); });
    // 내가 자리를 정한 식물
    const used = {};
    for (const p of MY_PLANTS) {
      const spot = S.answers[p.item]?.choice || p.dflt, base = SPOT_AT[spot] || SPOT_AT[p.dflt], n = used[spot] = (used[spot] || 0) + 1;
      const x = OX + base[0] + (n - 1) * 2.4, z = base[1] + (n - 1) * 1.2;   // 같은 자리를 고르면 옆으로 비켜 심기
      const g = myPlant(p); g.position.set(x, 0, z); g.scale.setScalar(instant ? 1 : .01); add(g); block(x, z, .7);
      const say = `${SPOT_KO[spot]}에서 자라고 있는 ${p.name}이에요. 미션 3에서 내가 정한 자리예요.`;
      const it = { id:'my_' + p.item, kind:'thing', name:`🌱 ${p.name}`, x, z, r:2.2, label:`${p.name} 살펴보기`, room:'outside', say, obj:g };
      interactables.push(it);
      const el = document.createElement('div'); el.className = 'nm plant'; el.textContent = `🌱 내 ${p.name}`; labelsEl.appendChild(el);
      nameTags.push({ i:{ id:it.id, obj:{ position:g.position, scale:{ y:.95 } } }, el });
      if (!instant) growLater(g, 600 + MY_PLANTS.indexOf(p) * 700, 1);
    }
    // 정원 곳곳에 꽃 피우기
    const extra = [[-11,-4],[-11,3],[11,1],[11,5.5],[-3,-7.8],[3,-7.8],[-8.5,2],[8.4,-6.8],[6,7.6],[-1.5,7.8],[1.8,-4.4],[-4.4,-4.6]];
    extra.forEach(([x, z], k) => { const f = lumipul(OX + x, z, 1.1, [0xffb3dd, 0xc8a8ff, 0x8ff5dc, 0xfff1a8][k % 4]); if (!instant) { f.scale.setScalar(.01); growLater(f, 2200 + k * 120, 1.1); } });
    updateCamera(0, true);
  };
  function growLater(o, delay, to) { setTimeout(() => { const t0 = performance.now(); const step = () => { const k = Math.min(1, (performance.now() - t0) / 1200); o.scale.setScalar(.01 + (to - .01) * (1 - Math.pow(1 - k, 3)) * (1 + Math.sin(k * Math.PI) * .12)); if (k < 1) requestAnimationFrame(step); }; step(); }, delay); }
  if (instant) { build(); done && done(); return; }
  const f = $('fade'); f.querySelector('b').textContent = '온실 문이 활짝 열렸어요! 바깥 정원으로 나가요'; f.classList.remove('hidden');
  setTimeout(() => { build(); log('room_enter', { room:'outside', from:'finale' }); log('ending_garden');
    setTimeout(() => { f.classList.add('hidden'); setTimeout(() => done && done(), 2600); }, 500); }, 1200);
};

/* 기록장: notebook.js 가 G.note 를 채움 */
const panelOpen = () => !$('panel').classList.contains('hidden');
function togglePanel() { G.note && G.note.toggle(); }
function closePanel() { G.note && G.note.close(); }
$('noteBtn').addEventListener('click', togglePanel);

/* 처음부터 다시 하기: 확인 창을 띄우고, 지금까지 기록은 보내고(net.js)·이 기기에 모아 둔 뒤 새로 시작 */
{
  const rb = document.createElement('button'); rb.className = 'tbtn'; rb.id = 'restartBtn'; rb.setAttribute('aria-label', '처음부터 다시 하기');
  rb.innerHTML = '<span style="font-size:19px">↺</span><span class="jua">처음부터</span>';
  $('tools').prepend(rb);
  const pop = document.createElement('div'); pop.id = 'restartPop'; pop.className = 'hidden'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-modal', 'true');
  pop.innerHTML = '<div class="popc"><h2 class="jua">처음부터 다시 할까요?</h2><p>지금까지 한 것은 저장되고, 시작 화면으로 돌아가요.</p><div class="row"><button class="tb ghost" data-k="no">계속하기</button><button class="tb" data-k="yes">처음부터 다시 하기</button></div></div>';
  document.body.appendChild(pop);
  const open = () => { if (!S.started) return; pop.classList.remove('hidden'); pop.querySelector('[data-k=no]').focus(); log('restart_ask'); };
  rb.addEventListener('click', open);
  $('endRestart')?.addEventListener('click', open);
  pop.addEventListener('click', e => {
    const k = e.target.closest('button')?.dataset.k;
    if (e.target === pop || k === 'no') { pop.classList.add('hidden'); log('restart_cancel'); return; }
    if (k === 'yes') {
      log('restart', { step:S.step });
      try { G.exporter?.archiveCurrent(); } catch (err) {}
      G.onRestart?.();
      try { window.claude?.hot?.snapshot?.(() => ({})); } catch (err) {}
      setTimeout(() => location.reload(), 700);   // 보낼 기록이 나갈 시간을 조금 줌 (못 보낸 것은 기기에 남아 다음에 보냄)
    }
  });
}

/* ---------- 근처 물건·인물 찾기와 행동 ---------- */
let near = null;
function onAction() {
  if (!S.started) return;
  if (panelOpen() || G.flow?.busy()) return;
  if (dlgOpen()) { next(); return; }
  if (near) talk(near);
}
function findNear() {
  let best = null, bd = 1e9;
  // 지금 할 일 대상이 닿는 거리에 있으면 그것을 먼저, 피코는 다른 것이 없을 때만
  const goal = S.step === 'meetTeacher' ? 'teacher' : G.flow?.target();
  for (const it of interactables) {
    const d = Math.hypot(it.x - player.position.x, it.z - player.position.z); if (d >= it.r) continue;
    const w = d + (it.id === goal ? -10 : 0) + (it.id === 'robot' ? 5 : 0);
    if (w < bd) { bd = w; best = it; }
  }
  return best;
}

/* ---------- 이동·충돌 ---------- */
const SPEED = 5.2, BODY = .45;
function move(dt) {
  if (dlgOpen() || panelOpen() || G.flow?.busy()) return false;
  let x = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + joyVec.x;
  let z = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0) + joyVec.z;
  const len = Math.hypot(x, z); if (len < .08) return false;
  if (len > 1) { x /= len; z /= len; }
  const p = player.position;
  let nx = p.x + x * SPEED * dt, nz = p.z + z * SPEED * dt;
  const RM = ROOMS[S.room] || ROOMS.garden;
  nx = Math.max(RM.ox - RM.hw + .7, Math.min(RM.ox + RM.hw - .7, nx)); nz = Math.max(-RM.hd + .7, Math.min(RM.hd - .7, nz));
  // 사람·물건(둥근 장애물)은 통과하지 못하고 밀려난다 (두 번 돌려 겹친 장애물도 처리)
  for (let k = 0; k < 2; k++) for (const b of blockers) {
    const dx = nx - b.x, dz = nz - b.z, d = Math.hypot(dx, dz), min = b.r + BODY;
    if (d < min && d > 1e-4) { nx = b.x + dx / d * min; nz = b.z + dz / d * min; }
  }
  p.x = nx; p.z = nz;
  const target = Math.atan2(x, z);
  let diff = target - player.rotation.y; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  player.rotation.y += diff * Math.min(1, dt * 12);
  return true;
}

/* ---------- 화면 크기·카메라 ---------- */
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.fov = w < h ? 60 : 45; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();
const camOff = new THREE.Vector3(0, 10.5, 12.5), camPos = new THREE.Vector3(), look = new THREE.Vector3();
function updateCamera(dt, snap) {
  const p = player.position;
  camPos.set(p.x + camOff.x, camOff.y, p.z + camOff.z);
  if (snap) camera.position.copy(camPos); else camera.position.lerp(camPos, Math.min(1, dt * 5));
  look.set(camera.position.x, 1.2, camera.position.z - camOff.z);
  camera.lookAt(look);
}

/* ---------- 구역·멈춤·화면 숨김 기록 ---------- */
let zoneNow = null, lastInput = performance.now(), idle = false;
function trackZone() {
  const id = ROOMS[S.room].name;
  if (id !== zoneNow) { if (S.started) log('zone', { zone:id, from:zoneNow }); zoneNow = id; }
}
const IDLE_MS = 20000;
for (const ev of ['keydown', 'pointerdown', 'input']) addEventListener(ev, () => { if (idle) { log('idle_end', { ms: Math.round(performance.now() - idleSince) }); idle = false; } lastInput = performance.now(); }, true);
let idleSince = 0;
function trackIdle() { if (S.started && !idle && !S.finished && performance.now() - lastInput > IDLE_MS) { idle = true; idleSince = lastInput; log('idle_start', { after: IDLE_MS }); } }
document.addEventListener('visibilitychange', () => { if (S.started) log(document.hidden ? 'hidden' : 'visible'); });

/* ---------- 매 프레임 ---------- */
/* ---------- 문 지나가기 ---------- */
let portalLock = 0;
function checkPortal() {
  if (dlgOpen() || panelOpen() || G.flow?.busy() || performance.now() < portalLock) return;
  const p = player.position;
  const P = portals.find(q => q.room === S.room && Math.hypot(q.x - p.x, q.z - p.z) < q.r);
  if (!P) return;
  portalLock = performance.now() + 1400;
  const f = $('fade'); f.querySelector('b').textContent = P.name; f.classList.remove('hidden'); f.classList.add('quick');
  for (const k in keys) keys[k] = false;
  setTimeout(() => {
    const from = S.room; S.room = P.to;
    const Q = portals.find(q => q.room === P.to && q.to === P.room);
    player.position.set(P.spawn[0], 0, P.spawn[1]); player.rotation.y = Math.atan2(P.spawn[0] - Q.x, P.spawn[1] - Q.z);
    updateCamera(0, true); log('room_enter', { room:P.to, from });
    setTimeout(() => { f.classList.add('hidden'); f.classList.remove('quick'); }, 350);
  }, 350);
}

/* ---------- 갈 곳 고르기: 같은 방이면 그 대상, 아니면 그 방으로 가는 문 ---------- */
function guideTarget() {
  const id = S.step === 'meetTeacher' ? 'teacher' : G.flow?.target();
  const it = interactables.find(i => i.id === id); if (!it) return null;
  if (it.room === S.room) return { x:it.x, z:it.z, y:it.kind === 'npc' ? 3.8 * (it.obj?.scale.y || 1) : 2.6, it };
  const P = S.room === 'garden' ? portals.find(q => q.room === 'garden' && q.to === it.room) : portals.find(q => q.room === S.room);
  return P ? { x:P.x, z:P.z, y:1.9, door:P, it } : null;
}
const clock = new THREE.Clock(); const v = new THREE.Vector3();
let walkT = 0;
let skyOn = false;
function frame() {
  const dt = Math.min(clock.getDelta(), .05), t = clock.elapsedTime;
  const moving = S.started && move(dt);
  walkT = moving ? walkT + dt * 10 : 0;
  player.userData.body.position.y = .85 + (moving ? Math.abs(Math.sin(walkT)) * .08 : 0);
  player.children[2].position.y = 1.86 + (moving ? Math.abs(Math.sin(walkT)) * .08 : 0);
  S.pos = { x:+player.position.x.toFixed(2), z:+player.position.z.toFixed(2) };
  updateCamera(dt);
  if (S.started) { trackZone(); trackIdle(); checkPortal(); }
  updateRobot(dt, t);
  if (S.room === 'outside' && !skyOn) { skyOn = true; scene.background = new THREE.Color(0x9fdcff); scene.fog.color.setHex(0xbfe8ff); scene.fog.near = 30; scene.fog.far = 70; }
  sun.position.set(player.position.x - 18, 26, player.position.z + 14); sun.target.position.set(player.position.x, 0, player.position.z);
  for (const m of mats) m.material.opacity = .4 + Math.sin(t * 3) * .18;
  for (const gl of glows) { const k = .75 + Math.sin(t * 1.6 + gl.ph) * .25; gl.m.material.color.setHex(gl.base).multiplyScalar(k + .15); gl.m.rotation.y = t * .4 + gl.ph; }
  // 인물이 가까이 온 학생 쪽을 봄
  for (const n of Object.values(NPCS)) {
    const d = Math.hypot(n.obj.position.x - player.position.x, n.obj.position.z - player.position.z);
    const want = d < 4 ? Math.atan2(player.position.x - n.obj.position.x, player.position.z - n.obj.position.z) : n.face;
    let df = want - n.obj.rotation.y; df = Math.atan2(Math.sin(df), Math.cos(df)); n.obj.rotation.y += df * Math.min(1, dt * 4);
    n.obj.children[2].position.y = 1.86 + Math.sin(t * 2 + n.pos[0]) * .02;
  }
  // 상호작용 안내
  if (S.started) {
    near = dlgOpen() || G.flow?.busy() ? null : findNear();
    const show = near && !panelOpen();
    $('hint').classList.toggle('hidden', !show); $('act').classList.toggle('hidden', !show);
    if (show) { $('hintText').textContent = near.label; $('act').innerHTML = near.kind === 'npc' ? '말<br>걸기' : '살펴<br>보기'; }
  }
  // 이름표 위치
  const W2 = innerWidth / 2, H2 = innerHeight / 2;
  const gt = S.started && !S.finished ? guideTarget() : null, tgt = gt && !gt.door ? gt.it.id : null;
  arrow.visible = !!gt;
  if (gt) {
    arrow.position.set(gt.x, gt.y + Math.sin(t * 4) * .22, gt.z); arrow.rotation.y = t * 1.5;
    v.set(gt.x, gt.y, gt.z).project(camera);
    const off = v.z > 1 || Math.abs(v.x) > .92 || Math.abs(v.y) > .88;
    edgeArrow.classList.toggle('hidden', !off || dlgOpen() || panelOpen() || !!G.flow?.busy());
    if (off) {
      let ex = v.x, ey = v.y; if (v.z > 1) { ex = -ex; ey = -ey; }
      const k = 1 / Math.max(Math.abs(ex) / .86, Math.abs(ey) / .8, 1e-3);
      const sx = ex * k * W2 + W2, sy = -ey * k * H2 + H2;
      edgeArrow.style.left = sx + 'px'; edgeArrow.style.top = sy + 'px';
      edgeArrow.firstElementChild.style.transform = `rotate(${Math.atan2(-ey, ex)}rad)`;
    }
    $('questWhere').textContent = gt.door ? `${gt.door.name} 문으로 가세요 → ${ROOMS[gt.it.room].name}` : `${ROOMS[gt.it.room].name}에 있어요`;
  } else { edgeArrow.classList.add('hidden'); if (S.finished) $('questWhere').textContent = '바깥 정원'; }
  for (const { i, el } of nameTags) {
    v.set(i.obj.position.x, 2.75 * i.obj.scale.y, i.obj.position.z).project(camera);
    const vis = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 && S.started;
    el.style.display = vis ? '' : 'none';
    if (vis) { el.style.left = (v.x * W2 + W2) + 'px'; el.style.top = (-v.y * H2 + H2) + 'px'; }
    el.classList.toggle('q', i.id === tgt);
  }
  // 물건 위 '지금 할 일' 표시
  const ti = interactables.find(i => i.id === tgt && i.kind === 'thing');
  if (ti && S.started) {
    v.set(ti.x, 2.0, ti.z).project(camera);
    thingMark.textContent = ti.name; thingMark.style.display = v.z < 1 ? '' : 'none';
    thingMark.style.left = (v.x * W2 + W2) + 'px'; thingMark.style.top = (-v.y * H2 + H2) + 'px';
  } else thingMark.style.display = 'none';
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

/* ---------- 시작 ---------- */
const nameIn = $('nameIn'), startBtn = $('startBtn');
// 학년·반·번호·이름을 모두 써야 시작 (숫자 칸은 숫자만)
const whoIns = ['gradeIn', 'classIn', 'numIn'].map($).filter(Boolean);
const picks = {};
document.querySelectorAll('.pick button, .aiQ button').forEach(b => { b.setAttribute('aria-pressed', 'false'); b.addEventListener('click', () => {
  picks[b.dataset.g] = b.dataset.v; document.querySelectorAll(`button[data-g="${b.dataset.g}"]`).forEach(x => x.setAttribute('aria-pressed', String(x === b))); startBtn.disabled = !filled(); }); });
const filled1 = () => !!nameIn.value.trim() && whoIns.every(i => i.value.trim());
const filled = () => filled1() && !!(picks.gender && picks.sci && picks.ai);
// 입장 화면 두 쪽: 1쪽 학년·반·번호·이름 → 2쪽 성별·과학 실력·AI 사용 경험
const nextBtn = $('nextBtn'), backBtn = $('backBtn');
const showStep = n => { $('step1').classList.toggle('hidden', n !== 1); $('step2').classList.toggle('hidden', n !== 2); };
// '다음'은 늘 누를 수 있게 두고, 누를 때 빈칸을 확인한다 (한글 입력 조합 중이거나 브라우저마다 input 이벤트가 늦어도 막히지 않게)
const err1 = msg => { const e = $('err'); if (e) e.textContent = msg; };
nextBtn.addEventListener('click', () => { if (filled1()) { err1(''); showStep(2); startBtn.disabled = !filled(); } else err1('학년, 반, 번호, 이름을 모두 써 주세요.'); });
backBtn.addEventListener('click', () => showStep(1));
for (const el of [...whoIns, nameIn]) {
  const upd = () => { if (el !== nameIn) el.value = el.value.replace(/\D/g, ''); nextBtn.classList.toggle('ready', filled1()); startBtn.disabled = !filled(); };
  for (const ev of ['input', 'keyup', 'change', 'compositionend']) el.addEventListener(ev, upd);
  el.addEventListener('keydown', e => { if (e.key === 'Enter' && filled1()) nextBtn.click(); });
}
startBtn.addEventListener('click', () => {
  if (S.started) return; startBtn.blur();
  S.name = nameIn.value.trim().slice(0, 12); [S.grade, S.cls, S.num] = whoIns.map(i => i.value.trim()); S.gender = picks.gender || ''; S.sci = picks.sci || ''; S.aiUse = picks.ai || ''; S.student = whoIns.length ? `${S.grade}학년 ${S.cls}반 ${S.num}번 ${S.name}` : S.name; S.started = true; S.t0 = performance.now();
  S.sid = S.sid || (Date.now().toString(36) + Math.random().toString(36).slice(2, 7));
  S.form = S.form || (Math.random() < 0.5 ? 'A' : 'B'); // 반분형: A형 S6 피코 틀림·S7 꺼짐, B형 반대
  log('start', { form:S.form, name:S.name, grade:S.grade, cls:S.cls, num:S.num, gender:S.gender, sciLevel:S.sci, aiUse:S.aiUse, sid:S.sid, game:VER, ua: navigator.userAgent.slice(0, 120), screen:`${innerWidth}x${innerHeight}`, touch: matchMedia('(pointer:coarse)').matches });
  begin(true);
});
function begin(fresh) {
  $('start').classList.add('hidden'); $('top').classList.remove('hidden');
  player.position.set(S.pos.x, 0, S.pos.z); S.room = roomOf(S.pos.x); updateCamera(0, true); refreshQuest(); refreshBadge(); renderPlantBox();
  if (fresh) { G.note.unlock('mission'); say([{ text:'학교 뒤뜰의 오래된 유리 온실이에요. 원장님이 원장실에서 기다리고 있어요.' }, { text:'머리 위 노란 화살표가 갈 곳을 알려 줘요. 빛나는 발판을 밟으면 문 안으로 들어가요.' }]); }
  if (S.robotJoined) G.robot.join(true);
  if (S.finished) { G.finale(null, true); $('ending').classList.add('hidden'); }
}

// 새 버전이 올라와 페이지가 다시 열려도 진행 상황을 이어 감
window.claude?.hot?.snapshot?.(() => ({ ...S, elapsedBefore: now(), t0: 0 }));
const boot = data => {
  if (data && data.started) { S = { ...S, ...data }; S.t0 = performance.now(); begin(false); log('resume'); }
};
document.fonts?.ready.then(paintSigns); paintSigns();
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data ?? {});

// 개발·검토용: 콘솔에서 상태와 로그 확인
Object.assign(G, { plantAfter, renderPlantBox, refreshBadge, ROOMS, VER, log, toast, say, SOILS, VERSION, refreshQuest, setStep, get name() { return S.name; } });
window.__garden = { get state() { return S; }, log, at:id=>{ const it=interactables.find(i=>i.id===id); return [it.x,it.z]; }, tp:(x,z)=>{ player.position.set(x,0,z); S.room = roomOf(x); updateCamera(0,true); } };
requestAnimationFrame(frame);
}
