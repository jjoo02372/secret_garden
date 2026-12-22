/* 효과음: 은영 님이 준 효과음 6종 + 나레이션 '또독' 소리.
   Web Audio로 미리 불러 두고 G.sfx(이름)으로 낸다. 첫 클릭(시작 버튼) 때 소리를 깨운다.
   🔊 버튼으로 끄고 켤 수 있고, 그 설정은 이 기기에 기억한다. */
{
const G = window.G, $ = id => document.getElementById(id);
const FILES = { button:'01-button-wood', page:'03-notebook-page', robot:'04-sproutbot', water:'05-watering', mission:'06-mission-complete', tick1:'tick1', tick2:'tick2' };
const VOL = { button:.55, step:.28, page:.7, robot:.7, water:.6, mission:.8, tick1:.45, tick2:.45 };
const AC = window.AudioContext || window.webkitAudioContext;
let ctx = null, master = null; const buf = {};
let on = localStorage.getItem('secret-garden-sound') !== 'off';
function init() {
  if (ctx || !AC) return;
  try { ctx = new AC(); } catch (e) { return; } master = ctx.createGain(); master.gain.value = on ? 1 : 0; master.connect(ctx.destination);
  for (const [k, f] of Object.entries(FILES)) fetch(`sounds/${f}.wav`).then(r => r.arrayBuffer()).then(b => new Promise((res, rej) => ctx.decodeAudioData(b, res, rej))).then(d => { buf[k] = d; }).catch(() => {});
}
const last = {};
G.sfx = (name, { rate = 1, vol = 1 } = {}) => {
  if (!ctx || !on || !buf[name]) return;
  if (ctx.state === 'suspended') ctx.resume();
  const t = performance.now(); if (name !== 'tick1' && name !== 'tick2' && last[name] && t - last[name] < 40) return; last[name] = t;   // 같은 소리 겹침 막기 (또독은 제외)
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf[name]; s.playbackRate.value = rate; g.gain.value = (VOL[name] || .6) * vol;
  s.connect(g); g.connect(master); s.start();
};
// 대화창 글이 한 글자씩 나올 때: 4글자마다 '또독' (두 소리를 번갈아, 높낮이 살짝 다르게)
let tk = 0;
G.sfxTick = () => { tk++; G.sfx(tk % 2 ? 'tick1' : 'tick2', { rate: .95 + Math.random() * .12 }); };

// 소리는 페이지가 열릴 때 미리 불러 두고, 첫 사용자 동작 때 깨운다 (브라우저 규칙)
init();
const wake = () => { init(); if (ctx && ctx.state === 'suspended') ctx.resume(); };
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, wake, { capture:true });

// 버튼 누르기: 나무 '딸깍'. 자기 소리가 따로 있는 버튼은 빼기
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  if (b.id === 'noteBtn' || b.id === 'soundBtn' || b.classList.contains('nbTab') || b.dataset.k === 'ask' || b.dataset.k === 'note') return;
  G.sfx('button');
}, true);
document.addEventListener('change', e => { if (e.target.tagName === 'SELECT') { if (e.target.dataset.v === 'water') G.sfx('water'); else G.sfx('button'); } }, true);

// 소리 켜기·끄기 버튼
const btn = document.createElement('button'); btn.className = 'tbtn'; btn.id = 'soundBtn';
const paint = () => { btn.innerHTML = `<span style="font-size:20px">${on ? '🔊' : '🔇'}</span><span class="jua">소리</span>`; btn.setAttribute('aria-label', on ? '소리 끄기' : '소리 켜기'); btn.setAttribute('aria-pressed', String(on)); };
paint(); $('tools').prepend(btn);
btn.addEventListener('click', () => { wake(); on = !on; localStorage.setItem('secret-garden-sound', on ? 'on' : 'off'); if (master) master.gain.value = on ? 1 : 0; paint(); G.log('sound_toggle', { on }); if (on) G.sfx('button'); });
G.soundOn = () => on;

// 엔딩 빵빠레: 나팔 소리를 합성 (도-미-솔-높은 도, 그리고 화음)
// 빵빠레는 합성음이라 그대로 두면 다른 효과음보다 훨씬 크다 → 다른 효과음과 비슷한 크기로 줄임
let fan = null;
const fanBus = () => { if (!fan) { fan = ctx.createGain(); fan.gain.value = .15; fan.connect(master); } return fan; };
function horn(f, t, d, v = .22) {
  const o = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
  o.type = 'sawtooth'; o2.type = 'square'; o.frequency.value = f; o2.frequency.value = f * 1.003; lp.type = 'lowpass'; lp.frequency.value = 2400;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .03); g.gain.setValueAtTime(v * .85, t + d - .06); g.gain.linearRampToValueAtTime(0, t + d);
  o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(fanBus()); o.start(t); o2.start(t); o.stop(t + d + .02); o2.stop(t + d + .02);
}
G.fanfare = () => {
  if (!ctx || !on) return; if (ctx.state === 'suspended') ctx.resume();
  const t = ctx.currentTime + .05, N = [523.25, 659.25, 783.99];
  horn(N[0], t, .14); horn(N[1], t + .16, .14); horn(N[2], t + .32, .14); horn(1046.5, t + .48, .3);
  horn(783.99, t + .82, .12); horn(1046.5, t + .96, 1.1, .2); horn(659.25, t + .96, 1.1, .12); horn(523.25, t + .96, 1.1, .12);
};
// 폭죽 '펑' (잡음을 짧게)
G.boom = (vol = .2) => {
  if (!ctx || !on) return;
  const n = ctx.sampleRate * .5, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
  const s = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = b; lp.type = 'lowpass'; lp.frequency.value = 900 + Math.random() * 600; g.gain.value = vol;
  s.connect(lp); lp.connect(g); g.connect(master); s.start();
};
}
