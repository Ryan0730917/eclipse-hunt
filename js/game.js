/* =========================================================
   月蝕狩獵 — 原創肉鴿割草遊戲
   純 HTML / CSS / JavaScript，Canvas 繪圖，支援 RWD
   ========================================================= */
'use strict';
{
  // ---------- 小工具 ----------
  const $ = id => document.getElementById(id);
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const TAU = Math.PI * 2;
  const fmtTime = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 無法儲存也沒關係 */ } },
  };

  const canvas = $('game');
  const ctx = canvas.getContext('2d');

  // ---------- RWD：畫布尺寸與視野縮放 ----------
  // VIEW = 世界座標 → 螢幕 CSS px 的倍率。
  // 讓手機與桌機看到的「世界面積」接近，小螢幕自動拉遠鏡頭。
  let W = 0, H = 0, DPR = 1, VIEW = 1;
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    VIEW = clamp(Math.sqrt(W * H) / Math.sqrt(1280 * 760), 0.6, 1.25);
  }
  window.addEventListener('resize', resize);
  resize();

  const isTouch = window.matchMedia('(pointer: coarse)').matches;
  $('howText').textContent = isTouch
    ? '按住螢幕任一處拖曳移動，武器會自動攻擊。撿起寶石升級，挑選強化。'
    : '用 WASD 或方向鍵移動（也可用滑鼠拖曳），武器會自動攻擊。撿起寶石升級，挑選強化。';

  // ---------- 輸入：鍵盤 ----------
  const keys = new Set();
  addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    keys.add(k);
    if (k === 'escape' || k === 'p') togglePause();
    if (G.state === 'levelup' && ['1', '2', '3'].includes(k)) {
      const btn = $('cards').children[+k - 1];
      if (btn) btn.click();
    }
  });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());

  // ---------- 輸入：虛擬搖桿（觸控 / 滑鼠拖曳） ----------
  const joy = { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0 };
  const joyEl = $('joystick'), stickEl = $('stick');
  const JOY_R = 50;
  canvas.addEventListener('pointerdown', e => {
    if (G.state !== 'play' || joy.active) return;
    joy.active = true; joy.id = e.pointerId;
    joy.ox = e.clientX; joy.oy = e.clientY; joy.x = joy.y = 0;
    canvas.setPointerCapture(e.pointerId);
    joyEl.style.left = e.clientX + 'px';
    joyEl.style.top = e.clientY + 'px';
    stickEl.style.transform = 'translate(-50%, -50%)';
    joyEl.classList.add('show');
  });
  canvas.addEventListener('pointermove', e => {
    if (!joy.active || e.pointerId !== joy.id) return;
    let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy;
    const d = Math.hypot(dx, dy);
    if (d > JOY_R) { dx *= JOY_R / d; dy *= JOY_R / d; }
    joy.x = dx / JOY_R; joy.y = dy / JOY_R;
    stickEl.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  });
  function endJoy(e) {
    if (e && e.pointerId !== joy.id) return;
    joy.active = false; joy.id = null; joy.x = joy.y = 0;
    joyEl.classList.remove('show');
  }
  canvas.addEventListener('pointerup', endJoy);
  canvas.addEventListener('pointercancel', endJoy);

  // ---------- 圖示（SVG） ----------
  const ICON = {
    bolt: '<circle cx="24" cy="24" r="21" fill="#132c36"/><path d="M24 7l5 12 12 5-12 5-5 12-5-12-12-5 12-5z" fill="#7dd3fc"/><circle cx="24" cy="24" r="4" fill="#e0f7ff"/>',
    orbit: '<circle cx="24" cy="24" r="21" fill="#1f2a2e"/><circle cx="24" cy="24" r="13" fill="none" stroke="#9fb0ab" stroke-dasharray="3 4"/><path d="M24 4l4 7-4 4-4-4z M24 44l-4-7 4-4 4 4z" fill="#e8eef0"/><circle cx="24" cy="24" r="5" fill="#5b8ff9"/>',
    aura: '<circle cx="24" cy="24" r="21" fill="#2d2614"/><circle cx="24" cy="24" r="16" fill="#ffd166" opacity=".25"/><circle cx="24" cy="24" r="10" fill="#ffd166" opacity=".5"/><circle cx="24" cy="24" r="5" fill="#fff4d1"/>',
    thunder: '<circle cx="24" cy="24" r="21" fill="#25233a"/><path d="M27 5L13 27h9l-3 16 15-23h-9z" fill="#fde047"/>',
    might: '<circle cx="24" cy="24" r="21" fill="#3a1712"/><path d="M33 9l6 0 0 6-17 17-6-6z" fill="#f3ede2"/><path d="M12 28l8 8-3 3-3-1-4 4-3-3 4-4-1-3z" fill="#ff5a3c"/>',
    haste: '<circle cx="24" cy="24" r="21" fill="#132c36"/><circle cx="24" cy="25" r="13" fill="none" stroke="#7dd3fc" stroke-width="3"/><path d="M24 25V16M24 25l6 4" stroke="#e0f7ff" stroke-width="3" stroke-linecap="round"/><rect x="20" y="6" width="8" height="4" rx="1" fill="#7dd3fc"/>',
    swift: '<circle cx="24" cy="24" r="21" fill="#173026"/><path d="M10 16h14M6 24h18M10 32h14" stroke="#86efac" stroke-width="3" stroke-linecap="round"/><path d="M26 12l12 12-12 12z" fill="#86efac"/>',
    vital: '<circle cx="24" cy="24" r="21" fill="#3a1712"/><path d="M24 38S9 29 9 19a7.5 7.5 0 0115-3 7.5 7.5 0 0115 3c0 10-15 19-15 19z" fill="#ff5a3c"/>',
    magnet: '<circle cx="24" cy="24" r="21" fill="#2a1f33"/><path d="M14 12v12a10 10 0 0020 0V12h-6v12a4 4 0 01-8 0V12z" fill="#f87171"/><path d="M14 12h6v5h-6zM28 12h6v5h-6z" fill="#e5e7eb"/>',
    regen: '<circle cx="24" cy="24" r="21" fill="#173026"/><path d="M20 10h8v10h10v8H28v10h-8V28H10v-8h10z" fill="#4ade80"/>',
    armor: '<circle cx="24" cy="24" r="21" fill="#1f2a2e"/><path d="M24 7l14 5v10c0 9-6 16-14 19-8-3-14-10-14-19V12z" fill="#94a3b8"/><path d="M24 12l9 3v7c0 6-4 11-9 13z" fill="#cbd5e1"/>',
    heal: '<circle cx="24" cy="24" r="21" fill="#3a1712"/><path d="M24 38S9 29 9 19a7.5 7.5 0 0115-3 7.5 7.5 0 0115 3c0 10-15 19-15 19z" fill="#fb7185"/><path d="M22 18h4v4h4v4h-4v4h-4v-4h-4v-4h4z" fill="#fff"/>',
  };
  const svg = id => `<svg viewBox="0 0 48 48" aria-hidden="true">${ICON[id]}</svg>`;

  // ---------- 武器資料（每級數值） ----------
  const WEAPONS = {
    bolt: {
      name: '魔法飛彈',
      levels: [
        { dmg: 12, cd: 0.9, count: 1, pierce: 1 },
        { dmg: 14, cd: 0.8, count: 2, pierce: 1 },
        { dmg: 18, cd: 0.75, count: 2, pierce: 2 },
        { dmg: 22, cd: 0.65, count: 3, pierce: 2 },
        { dmg: 28, cd: 0.55, count: 4, pierce: 3 },
      ],
      desc: ['朝最近的敵人發射飛彈', '飛彈 +1，冷卻縮短', '傷害提升，可穿透敵人', '飛彈 +1，冷卻縮短', '飛彈 +1，全面強化'],
    },
    orbit: {
      name: '守護刀刃',
      levels: [
        { dmg: 10, n: 2, r: 70, spd: 3 },
        { dmg: 12, n: 3, r: 75, spd: 3.2 },
        { dmg: 15, n: 3, r: 88, spd: 3.6 },
        { dmg: 18, n: 4, r: 92, spd: 3.8 },
        { dmg: 24, n: 5, r: 104, spd: 4.2 },
      ],
      desc: ['刀刃環繞身邊，切割靠近的敵人', '刀刃 +1', '傷害、範圍與轉速提升', '刀刃 +1', '刀刃 +1，全面強化'],
    },
    aura: {
      name: '聖光領域',
      levels: [
        { dmg: 4, r: 70 },
        { dmg: 6, r: 85 },
        { dmg: 8, r: 100 },
        { dmg: 11, r: 115 },
        { dmg: 15, r: 135 },
      ],
      desc: ['持續灼燒周圍敵人並使其減速', '範圍與傷害提升', '範圍與傷害提升', '範圍與傷害提升', '領域大幅擴張'],
    },
    thunder: {
      name: '天降落雷',
      levels: [
        { dmg: 30, n: 1, cd: 2.0, r: 45 },
        { dmg: 35, n: 2, cd: 1.9, r: 50 },
        { dmg: 45, n: 2, cd: 1.7, r: 55 },
        { dmg: 55, n: 3, cd: 1.5, r: 60 },
        { dmg: 75, n: 4, cd: 1.3, r: 70 },
      ],
      desc: ['隨機對畫面中的敵人降下落雷', '落雷 +1', '傷害與範圍提升', '落雷 +1，冷卻縮短', '落雷 +1，全面強化'],
    },
  };

  // ---------- 被動強化 ----------
  const PASSIVES = {
    might: { name: '力量', desc: '所有傷害 +15%' },
    haste: { name: '急速', desc: '武器冷卻 -10%' },
    swift: { name: '疾風', desc: '移動速度 +10%' },
    vital: { name: '體魄', desc: '最大生命 +25 並回復' },
    magnet: { name: '磁力', desc: '拾取範圍 +35%' },
    regen: { name: '再生', desc: '每秒回復 0.6 生命' },
    armor: { name: '護甲', desc: '受到的傷害 -1' },
  };
  const MAX_LV = 5;

  // ---------- 敵人資料 ----------
  const ENEMY = {
    slime: { hp: 12, speed: 62, dmg: 8, r: 13, xp: 1, color: '#5fcf7f', dark: '#2c6b40' },
    bat: { hp: 7, speed: 118, dmg: 5, r: 10, xp: 1, color: '#b48ad8', dark: '#5b3b7a' },
    skull: { hp: 45, speed: 52, dmg: 12, r: 16, xp: 3, color: '#e9e4d8', dark: '#8a8475' },
    // 遠程：保持距離，吐出幽火彈
    caster: { hp: 20, speed: 55, dmg: 6, r: 13, xp: 2, color: '#5eead4', dark: '#1f6b62', ranged: { range: 300, cd: 2.4, dmg: 10, speed: 190 } },
    brute: { hp: 140, speed: 42, dmg: 20, r: 24, xp: 8, color: '#e0604f', dark: '#7a2a20' },
    boss: { hp: 1000, speed: 60, dmg: 30, r: 46, xp: 60, color: '#ff8a3d', dark: '#8a3a10', boss: true },
  };

  // ---------- 遊戲狀態 ----------
  const G = { state: 'menu' };

  function newGame() {
    Object.assign(G, {
      state: 'play',
      time: 0,
      kills: 0,
      enemies: [],
      bullets: [],
      ebullets: [],   // 敵人的子彈
      gems: [],
      hearts: [],
      parts: [],
      texts: [],
      strikes: [],
      spawnT: 0,
      nextBoss: 120,
      nextSwarm: 60,
      pending: 0,
      shake: 0,
      hurt: 0,
      bossRef: null,
      p: {
        x: 0, y: 0, r: 14, face: 0, walk: 0,
        hp: 100, maxHp: 100, speed: 170, pickup: 80,
        dmgMul: 1, cdMul: 1, regen: 0, armor: 0, invuln: 0,
        level: 1, xp: 0, xpNext: xpFor(1),
        weapons: { bolt: 1 },
        passives: {},
        wt: { bolt: 0, thunder: 0.5, aura: 0, orbitA: 0 },
      },
    });
    recalc();
    endJoy();
    showScreen(null);
    $('hud').hidden = false;
    renderBuild();
  }

  const xpFor = lv => Math.floor(5 + lv * 4 + lv * lv * 0.35);

  function recalc() {
    const p = G.p, L = p.passives;
    p.dmgMul = 1 + 0.15 * (L.might || 0);
    p.cdMul = Math.pow(0.9, L.haste || 0);
    p.speed = 170 * (1 + 0.1 * (L.swift || 0));
    const oldMax = p.maxHp;
    p.maxHp = 100 + 25 * (L.vital || 0);
    if (p.maxHp > oldMax) p.hp += p.maxHp - oldMax;
    p.pickup = 80 * (1 + 0.35 * (L.magnet || 0));
    p.regen = 0.6 * (L.regen || 0);
    p.armor = L.armor || 0;
  }

  // ---------- 空間網格（加速碰撞查詢） ----------
  const CELL = 64;
  const grid = new Map();
  const cellKey = (cx, cy) => cx * 131072 + cy;
  function buildGrid() {
    grid.clear();
    for (const e of G.enemies) {
      const k = cellKey(Math.floor(e.x / CELL), Math.floor(e.y / CELL));
      let a = grid.get(k);
      if (!a) grid.set(k, (a = []));
      a.push(e);
    }
  }
  function query(x, y, r, fn) {
    const x0 = Math.floor((x - r - 50) / CELL), x1 = Math.floor((x + r + 50) / CELL);
    const y0 = Math.floor((y - r - 50) / CELL), y1 = Math.floor((y + r + 50) / CELL);
    for (let cx = x0; cx <= x1; cx++)
      for (let cy = y0; cy <= y1; cy++) {
        const a = grid.get(cellKey(cx, cy));
        if (!a) continue;
        for (const e of a) {
          if (e.dead) continue;
          const rr = r + e.r;
          const dx = e.x - x, dy = e.y - y;
          if (dx * dx + dy * dy < rr * rr) fn(e);
        }
      }
  }

  // ---------- 生成敵人 ----------
  function halfView() { return { hw: W / 2 / VIEW, hh: H / 2 / VIEW }; }

  function spawnEnemy(type, x, y) {
    const t = ENEMY[type];
    const hpMul = 1 + (G.time / 45) * 0.4;
    const hp = type === 'boss' ? t.hp * (1 + G.time / 180) : t.hp * hpMul;
    const e = {
      type, x, y, r: t.r, hp, maxHp: hp, speed: t.speed * rand(0.9, 1.1),
      dmg: t.dmg, xp: t.xp, color: t.color, dark: t.dark, boss: !!t.boss,
      kx: 0, ky: 0, flash: 0, orbitCd: 0, wob: Math.random() * TAU, dead: false,
      ranged: t.ranged || null,
      shootT: t.ranged ? rand(1, t.ranged.cd) : t.boss ? 3 : 0,
    };
    G.enemies.push(e);
    return e;
  }

  function spawnAround(type) {
    const { hw, hh } = halfView();
    const dist = Math.hypot(hw, hh) + 40;
    const a = Math.random() * TAU;
    return spawnEnemy(type, G.p.x + Math.cos(a) * dist, G.p.y + Math.sin(a) * dist);
  }

  function pickType(t) {
    const r = Math.random();
    if (t > 150 && r < 0.08) return 'brute';
    if (t > 75 && r < 0.25) return 'skull';
    if (t > 30 && r < 0.5) return 'bat';
    if (t > 45 && r < 0.62) return 'caster';
    return 'slime';
  }

  function updateSpawning(dt) {
    G.spawnT -= dt;
    if (G.spawnT <= 0 && G.enemies.length < 320) {
      G.spawnT = Math.max(0.18, 1.0 - G.time / 220);
      const n = 1 + Math.floor(G.time / 60);
      for (let i = 0; i < n; i++) spawnAround(pickType(G.time));
    }
    // 每分鐘一次包圍潮
    if (G.time >= G.nextSwarm) {
      G.nextSwarm += 60;
      const { hw, hh } = halfView();
      const dist = Math.hypot(hw, hh) * 0.75;
      const type = G.time > 120 ? 'bat' : 'slime';
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * TAU;
        spawnEnemy(type, G.p.x + Math.cos(a) * dist, G.p.y + Math.sin(a) * dist);
      }
      floatText(G.p.x, G.p.y - 60, '包圍來襲！', '#ffd166', 20);
    }
    // 每兩分鐘一隻頭目
    if (G.time >= G.nextBoss) {
      G.nextBoss += 120;
      G.bossRef = spawnAround('boss');
      G.shake = 0.5;
      floatText(G.p.x, G.p.y - 70, '月蝕巨獸出現！', '#ff5a3c', 22);
    }
  }

  // ---------- 傷害與掉落 ----------
  function floatText(x, y, txt, color = '#fff', size = 14) {
    if (G.texts.length > 70) G.texts.shift();
    G.texts.push({ x, y, txt, color, size, life: 0.8 });
  }

  function hitEnemy(e, base, fromX, fromY, kb = 120) {
    if (e.dead) return;
    const dmg = Math.round(base * G.p.dmgMul);
    e.hp -= dmg;
    e.flash = 0.1;
    if (!e.boss) {
      const dx = e.x - fromX, dy = e.y - fromY, d = Math.hypot(dx, dy) || 1;
      e.kx += (dx / d) * kb;
      e.ky += (dy / d) * kb;
    }
    floatText(e.x + rand(-6, 6), e.y - e.r, dmg, e.boss ? '#ffd166' : '#fff');
    if (e.hp <= 0) killEnemy(e);
  }

  function killEnemy(e) {
    e.dead = true;
    G.kills++;
    burst(e.x, e.y, e.color, e.boss ? 40 : 8);
    dropGem(e.x, e.y, e.xp);
    if (e.boss) {
      G.shake = 0.4;
      for (let i = 0; i < 12; i++) dropGem(e.x + rand(-40, 40), e.y + rand(-40, 40), 5);
      G.hearts.push({ x: e.x, y: e.y });
      if (G.bossRef === e) G.bossRef = null;
    } else if (Math.random() < 0.012) {
      G.hearts.push({ x: e.x, y: e.y });
    }
  }

  function dropGem(x, y, v) {
    if (G.gems.length > 400) {
      // 寶石太多時合併到一顆舊寶石，避免卡頓
      G.gems[Math.floor(Math.random() * G.gems.length)].v += v;
      return;
    }
    G.gems.push({ x, y, v, mag: false });
  }

  function burst(x, y, color, n) {
    for (let i = 0; i < n && G.parts.length < 350; i++) {
      const a = Math.random() * TAU, s = rand(40, 180);
      G.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.3, 0.6), color, r: rand(2, 4) });
    }
  }

  function shootAt(x, y, a, speed, dmg, r) {
    if (G.ebullets.length > 200) return;
    G.ebullets.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, dmg, r, life: 3.5 });
  }

  function hurtPlayer(dmg) {
    const p = G.p;
    if (p.invuln > 0) return;
    const d = Math.max(1, dmg - p.armor);
    p.hp -= d;
    p.invuln = 0.45;
    G.hurt = 0.25;
    G.shake = Math.max(G.shake, 0.15);
    if (p.hp <= 0) { p.hp = 0; gameOver(); }
  }

  function gainXp(v) {
    const p = G.p;
    p.xp += v;
    while (p.xp >= p.xpNext) {
      p.xp -= p.xpNext;
      p.level++;
      p.xpNext = xpFor(p.level);
      G.pending++;
    }
  }

  // ---------- 武器邏輯 ----------
  function updateWeapons(dt) {
    const p = G.p, W8 = p.weapons, wt = p.wt;

    // 魔法飛彈
    if (W8.bolt) {
      const s = WEAPONS.bolt.levels[W8.bolt - 1];
      wt.bolt -= dt;
      if (wt.bolt <= 0) {
        const near = G.enemies
          .filter(e => !e.dead)
          .map(e => ({ e, d: (e.x - p.x) ** 2 + (e.y - p.y) ** 2 }))
          .filter(o => o.d < 650 * 650)
          .sort((a, b) => a.d - b.d)
          .slice(0, s.count);
        if (near.length) {
          wt.bolt = s.cd * p.cdMul;
          for (let i = 0; i < s.count; i++) {
            const tgt = near[i % near.length].e;
            const spread = i >= near.length ? (i - near.length + 1) * 0.18 * (i % 2 ? 1 : -1) : 0;
            const a = Math.atan2(tgt.y - p.y, tgt.x - p.x) + spread;
            G.bullets.push({ x: p.x, y: p.y, vx: Math.cos(a) * 460, vy: Math.sin(a) * 460, dmg: s.dmg, pierce: s.pierce, life: 1.4, hit: new Set() });
            p.face = a;
          }
        }
      }
    }

    // 守護刀刃
    if (W8.orbit) {
      const s = WEAPONS.orbit.levels[W8.orbit - 1];
      wt.orbitA += s.spd * dt;
      for (let i = 0; i < s.n; i++) {
        const a = wt.orbitA + (i / s.n) * TAU;
        const bx = p.x + Math.cos(a) * s.r, by = p.y + Math.sin(a) * s.r;
        query(bx, by, 14, e => {
          if (e.orbitCd <= 0) { e.orbitCd = 0.35; hitEnemy(e, s.dmg, p.x, p.y, 160); }
        });
      }
    }

    // 聖光領域
    if (W8.aura) {
      const s = WEAPONS.aura.levels[W8.aura - 1];
      wt.aura -= dt;
      if (wt.aura <= 0) {
        wt.aura = 0.4;
        query(p.x, p.y, s.r, e => hitEnemy(e, s.dmg, p.x, p.y, 20));
      }
    }

    // 天降落雷
    if (W8.thunder) {
      const s = WEAPONS.thunder.levels[W8.thunder - 1];
      wt.thunder -= dt;
      if (wt.thunder <= 0) {
        const { hw, hh } = halfView();
        const onScreen = G.enemies.filter(e => !e.dead && Math.abs(e.x - p.x) < hw && Math.abs(e.y - p.y) < hh);
        if (onScreen.length) {
          wt.thunder = s.cd * p.cdMul;
          for (let i = 0; i < s.n; i++) {
            const t = onScreen[Math.floor(Math.random() * onScreen.length)];
            const x = t.x, y = t.y;
            G.strikes.push({ x, y, r: s.r, life: 0.3 });
            query(x, y, s.r, e => hitEnemy(e, s.dmg, x, y, 200));
          }
          G.shake = Math.max(G.shake, 0.08);
        }
      }
    }
  }

  // ---------- 主更新 ----------
  function update(dt) {
    const p = G.p;
    G.time += dt;

    // 移動
    let mx = joy.x, my = joy.y;
    if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
    if (keys.has('d') || keys.has('arrowright')) mx += 1;
    if (keys.has('w') || keys.has('arrowup')) my -= 1;
    if (keys.has('s') || keys.has('arrowdown')) my += 1;
    const ml = Math.hypot(mx, my);
    if (ml > 1) { mx /= ml; my /= ml; }
    p.x += mx * p.speed * dt;
    p.y += my * p.speed * dt;
    if (ml > 0.1) { p.walk += dt * 10; if (!G.enemies.length) p.face = Math.atan2(my, mx); }

    p.invuln -= dt;
    p.hp = Math.min(p.maxHp, p.hp + p.regen * dt);

    updateSpawning(dt);
    buildGrid();
    updateWeapons(dt);

    // 敵人
    const aura = p.weapons.aura ? WEAPONS.aura.levels[p.weapons.aura - 1].r : 0;
    const { hw: vw, hh: vh } = halfView();
    const farDist = Math.max(1600, Math.hypot(vw, vh) + 400);
    for (const e of G.enemies) {
      if (e.dead) continue;
      const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
      let sp = e.speed;
      if (aura && d < aura + e.r) sp *= 0.6;
      // 遠程敵人：太近就後退、在射程內停下、太遠才靠近
      if (e.ranged) {
        const R = e.ranged.range;
        sp *= d < R * 0.65 ? -0.7 : d < R ? 0 : 1;
      }
      e.x += (dx / d) * sp * dt + e.kx * dt;
      e.y += (dy / d) * sp * dt + e.ky * dt;
      e.kx *= Math.pow(0.002, dt);
      e.ky *= Math.pow(0.002, dt);
      e.flash -= dt;
      e.orbitCd -= dt;
      e.wob += dt * 6;
      if (d < e.r + p.r) hurtPlayer(e.dmg);
      // 射擊
      if (e.ranged && d < e.ranged.range * 1.15) {
        e.shootT -= dt;
        if (e.shootT <= 0) {
          e.shootT = e.ranged.cd * rand(0.85, 1.15);
          const a = Math.atan2(dy, dx);
          shootAt(e.x, e.y, a, e.ranged.speed, e.ranged.dmg, 7);
        }
      }
      // 頭目：每隔一段時間放出一圈彈幕
      if (e.boss && d < 700) {
        e.shootT -= dt;
        if (e.shootT <= 0) {
          e.shootT = 3.2;
          const n = 14, off = Math.random() * TAU;
          for (let i = 0; i < n; i++) shootAt(e.x, e.y, off + (i / n) * TAU, 150, 14, 9);
        }
      }
      // 太遠的普通敵人重新生成到附近，避免被甩掉後清空畫面
      if (!e.boss && d > farDist) { const n = spawnAround(e.type); n.hp = e.hp; n.maxHp = e.maxHp; e.dead = true; }
    }
    // 互相推開，避免全部疊在一起
    for (const e of G.enemies) {
      if (e.dead) continue;
      query(e.x, e.y, e.r * 0.6, o => {
        if (o === e) return;
        const dx = e.x - o.x, dy = e.y - o.y, d = Math.hypot(dx, dy) || 0.01;
        const push = (e.r + o.r - d) * 0.25;
        if (push > 0) {
          const w = o.boss ? 1 : e.boss ? 0 : 0.5;
          e.x += (dx / d) * push * w;
          e.y += (dy / d) * push * w;
        }
      });
    }

    // 飛彈
    for (const b of G.bullets) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (b.pierce <= 0) continue;
      query(b.x, b.y, 6, e => {
        if (b.pierce <= 0 || b.hit.has(e)) return;
        b.hit.add(e);
        b.pierce--;
        hitEnemy(e, b.dmg, b.x - b.vx, b.y - b.vy, 140);
      });
    }
    G.bullets = G.bullets.filter(b => b.life > 0 && b.pierce > 0);

    // 敵人子彈：碰到玩家造成傷害；守護刀刃可以擋掉子彈
    const blades = [];
    if (p.weapons.orbit) {
      const s = WEAPONS.orbit.levels[p.weapons.orbit - 1];
      for (let i = 0; i < s.n; i++) {
        const a = p.wt.orbitA + (i / s.n) * TAU;
        blades.push([p.x + Math.cos(a) * s.r, p.y + Math.sin(a) * s.r]);
      }
    }
    for (const b of G.ebullets) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (Math.hypot(b.x - p.x, b.y - p.y) < b.r + p.r - 3) {
        b.life = 0;
        hurtPlayer(b.dmg);
        continue;
      }
      for (const [bx, by] of blades) {
        if (Math.hypot(b.x - bx, b.y - by) < b.r + 14) { b.life = 0; burst(b.x, b.y, '#ff7a5c', 4); break; }
      }
    }
    G.ebullets = G.ebullets.filter(b => b.life > 0);
    G.enemies = G.enemies.filter(e => !e.dead);

    // 寶石
    const pk = p.pickup;
    for (const g of G.gems) {
      const dx = p.x - g.x, dy = p.y - g.y, d = Math.hypot(dx, dy) || 1;
      if (d < pk) g.mag = true;
      if (g.mag) {
        const s = 380 + (pk - Math.min(d, pk)) * 3;
        g.x += (dx / d) * s * dt;
        g.y += (dy / d) * s * dt;
      }
      if (d < p.r + 8) { g.got = true; gainXp(g.v); }
    }
    G.gems = G.gems.filter(g => !g.got);

    // 回血愛心
    for (const h of G.hearts) {
      if (Math.hypot(p.x - h.x, p.y - h.y) < p.r + 14) {
        h.got = true;
        p.hp = Math.min(p.maxHp, p.hp + 30);
        floatText(p.x, p.y - 30, '+30', '#4ade80', 18);
      }
    }
    G.hearts = G.hearts.filter(h => !h.got);

    // 特效
    for (const q of G.parts) { q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.9; q.vy *= 0.9; q.life -= dt; }
    G.parts = G.parts.filter(q => q.life > 0);
    for (const t of G.texts) { t.y -= 40 * dt; t.life -= dt; }
    G.texts = G.texts.filter(t => t.life > 0);
    for (const s of G.strikes) s.life -= dt;
    G.strikes = G.strikes.filter(s => s.life > 0);
    G.shake = Math.max(0, G.shake - dt);
    G.hurt = Math.max(0, G.hurt - dt);

    if (G.state === 'play' && G.pending > 0) openLevelUp();
  }

  // ---------- 繪圖 ----------
  // 用座標雜湊在地面放裝飾（草叢、石頭、小花），無限地圖不必存資料
  function hash(x, y) {
    let h = (x * 374761393 + y * 668265263) | 0;
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function drawGround(cx, cy, hw, hh) {
    ctx.fillStyle = '#16211f';
    ctx.fillRect(cx - hw, cy - hh, hw * 2, hh * 2);
    const T = 96;
    const x0 = Math.floor((cx - hw) / T) - 1, x1 = Math.floor((cx + hw) / T) + 1;
    const y0 = Math.floor((cy - hh) / T) - 1, y1 = Math.floor((cy + hh) / T) + 1;
    for (let gx = x0; gx <= x1; gx++)
      for (let gy = y0; gy <= y1; gy++) {
        const h = hash(gx, gy);
        const x = gx * T + hash(gy, gx) * T, y = gy * T + h * T;
        if (h < 0.18) {
          // 深色苔蘚斑
          ctx.fillStyle = '#1b2a26';
          ctx.beginPath(); ctx.ellipse(x, y, 40 + h * 80, 20 + h * 40, h * 3, 0, TAU); ctx.fill();
        } else if (h < 0.45) {
          // 草叢
          ctx.strokeStyle = '#2f4a44'; ctx.lineWidth = 2; ctx.beginPath();
          for (let i = -2; i <= 2; i++) { ctx.moveTo(x + i * 4, y); ctx.lineTo(x + i * 6, y - 10 + Math.abs(i) * 2); }
          ctx.stroke();
        } else if (h < 0.52) {
          // 石頭
          ctx.fillStyle = '#2a3533';
          ctx.beginPath(); ctx.ellipse(x, y, 10, 7, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = '#3a4744';
          ctx.beginPath(); ctx.ellipse(x - 2, y - 2, 6, 4, 0, 0, TAU); ctx.fill();
        } else if (h < 0.56) {
          // 紅色小花（呼應血月）
          ctx.fillStyle = '#c2412d';
          ctx.beginPath(); ctx.arc(x, y, 3, 0, TAU); ctx.fill();
        }
      }
  }

  function drawEnemy(e, p) {
    const bob = Math.sin(e.wob) * (e.type === 'bat' ? 3 : 1.5);
    const x = e.x, y = e.y + bob, r = e.r;
    // 影子
    ctx.fillStyle = 'rgba(0,0,0,.3)';
    ctx.beginPath(); ctx.ellipse(e.x, e.y + r * 0.9, r * 0.9, r * 0.3, 0, 0, TAU); ctx.fill();

    const body = e.flash > 0 ? '#ffffff' : e.color;
    if (e.type === 'bat') {
      const flap = Math.sin(e.wob * 2) * 6;
      ctx.fillStyle = e.flash > 0 ? '#fff' : e.dark;
      ctx.beginPath();
      ctx.moveTo(x - r * 0.4, y); ctx.lineTo(x - r * 2.2, y - 6 - flap); ctx.lineTo(x - r * 1.4, y + 4); ctx.closePath();
      ctx.moveTo(x + r * 0.4, y); ctx.lineTo(x + r * 2.2, y - 6 - flap); ctx.lineTo(x + r * 1.4, y + 4); ctx.closePath();
      ctx.fill();
    }
    if (e.boss) {
      // 頭目的尖角
      ctx.fillStyle = e.flash > 0 ? '#fff' : e.dark;
      for (let i = -2; i <= 2; i++) {
        const a = -Math.PI / 2 + i * 0.4;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a - 0.15) * r * 0.9, y + Math.sin(a - 0.15) * r * 0.9);
        ctx.lineTo(x + Math.cos(a) * r * 1.45, y + Math.sin(a) * r * 1.45);
        ctx.lineTo(x + Math.cos(a + 0.15) * r * 0.9, y + Math.sin(a + 0.15) * r * 0.9);
        ctx.fill();
      }
    }
    ctx.fillStyle = e.flash > 0 ? '#fff' : e.dark;
    ctx.beginPath();
    if (e.type === 'slime') ctx.ellipse(x, y + 2, r * 1.05, r * 0.9, 0, 0, TAU);
    else ctx.arc(x, y + 2, r, 0, TAU);
    ctx.fill();
    ctx.fillStyle = body;
    ctx.beginPath();
    if (e.type === 'slime') ctx.ellipse(x, y, r, r * 0.85, 0, 0, TAU);
    else ctx.arc(x, y, r * 0.92, 0, TAU);
    ctx.fill();

    // 幽火術士：頭上的鬼火；快要射擊時發亮提示
    if (e.type === 'caster') {
      const warn = e.shootT < 0.45;
      const fl = Math.sin(e.wob * 2) * 2;
      ctx.fillStyle = warn ? 'rgba(255,122,92,.35)' : 'rgba(94,234,212,.25)';
      ctx.beginPath(); ctx.arc(x, y - r - 6, warn ? 11 : 8, 0, TAU); ctx.fill();
      ctx.fillStyle = warn ? '#ff7a5c' : '#a7f3d0';
      ctx.beginPath();
      ctx.moveTo(x, y - r - 14 - fl); ctx.quadraticCurveTo(x + 6, y - r - 4, x, y - r - 1);
      ctx.quadraticCurveTo(x - 6, y - r - 4, x, y - r - 14 - fl);
      ctx.fill();
    }

    // 眼睛看向玩家
    const a = Math.atan2(p.y - y, p.x - x);
    const ex = Math.cos(a) * r * 0.25, ey = Math.sin(a) * r * 0.2;
    const eyeC = e.type === 'caster' ? '#0b3b35' : e.type === 'skull' ? '#1a1a1a' : e.boss || e.type === 'brute' ? '#ffd166' : '#fff';
    const s = r * 0.22;
    ctx.fillStyle = eyeC;
    ctx.beginPath();
    ctx.arc(x - r * 0.35 + ex, y - r * 0.15 + ey, s, 0, TAU);
    ctx.arc(x + r * 0.35 + ex, y - r * 0.15 + ey, s, 0, TAU);
    ctx.fill();
    if (eyeC === '#fff') {
      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.arc(x - r * 0.35 + ex * 1.5, y - r * 0.15 + ey * 1.5, s * 0.5, 0, TAU);
      ctx.arc(x + r * 0.35 + ex * 1.5, y - r * 0.15 + ey * 1.5, s * 0.5, 0, TAU);
      ctx.fill();
    }
    // 小怪的血條（受傷才顯示）
    if (!e.boss && e.hp < e.maxHp && e.maxHp > 30) {
      ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - r, y - r - 9, r * 2, 4);
      ctx.fillStyle = '#ff5a3c'; ctx.fillRect(x - r, y - r - 9, (r * 2 * e.hp) / e.maxHp, 4);
    }
  }

  function drawPlayer(p) {
    const blink = p.invuln > 0 && Math.floor(p.invuln * 20) % 2 === 0;
    if (blink) return;
    const step = Math.sin(p.walk) * 2;
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 15, 14, 5, 0, 0, TAU); ctx.fill();
    // 斗篷
    ctx.fillStyle = '#28344a';
    ctx.beginPath();
    ctx.moveTo(p.x - 13, p.y + 14 + step); ctx.lineTo(p.x, p.y - 12); ctx.lineTo(p.x + 13, p.y + 14 - step);
    ctx.closePath(); ctx.fill();
    // 身體
    ctx.fillStyle = '#3d5a80';
    ctx.beginPath(); ctx.arc(p.x, p.y, 11, 0, TAU); ctx.fill();
    // 兜帽
    ctx.fillStyle = '#1f2a3c';
    ctx.beginPath(); ctx.arc(p.x, p.y - 6, 10, Math.PI, 0); ctx.fill();
    // 發光的雙眼看向面向
    const fx = Math.cos(p.face) * 3, fy = Math.sin(p.face) * 2;
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(p.x - 4 + fx, p.y - 3 + fy, 2, 0, TAU);
    ctx.arc(p.x + 4 + fx, p.y - 3 + fy, 2, 0, TAU);
    ctx.fill();
    // 法杖寶珠
    const ox = p.x + Math.cos(p.face) * 18, oy = p.y + Math.sin(p.face) * 18;
    ctx.fillStyle = 'rgba(125,211,252,.3)';
    ctx.beginPath(); ctx.arc(ox, oy, 7, 0, TAU); ctx.fill();
    ctx.fillStyle = '#7dd3fc';
    ctx.beginPath(); ctx.arc(ox, oy, 3.5, 0, TAU); ctx.fill();
  }

  function drawMoon() {
    // 血月固定在螢幕右上（螢幕座標）
    const R = Math.min(W, H) * 0.12;
    const mx = W - R * 1.6, my = R * 2.1;
    const g = ctx.createRadialGradient(mx, my, R * 0.6, mx, my, R * 3);
    g.addColorStop(0, 'rgba(255,90,60,.22)');
    g.addColorStop(1, 'rgba(255,90,60,0)');
    ctx.fillStyle = g;
    ctx.fillRect(mx - R * 3, my - R * 3, R * 6, R * 6);
    ctx.fillStyle = '#c8402a';
    ctx.beginPath(); ctx.arc(mx, my, R, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.beginPath(); ctx.arc(mx + R * 0.35, my - R * 0.1, R * 0.9, 0, TAU); ctx.fill();
  }

  function render() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = '#0d1417';
    ctx.fillRect(0, 0, W, H);

    const playing = G.p && G.state !== 'menu';
    const p = playing ? G.p : { x: performance.now() / 30, y: 0, face: 0 };
    const sx = G.shake > 0 ? rand(-6, 6) * G.shake * 4 : 0;
    const sy = G.shake > 0 ? rand(-6, 6) * G.shake * 4 : 0;
    const hw = W / 2 / VIEW, hh = H / 2 / VIEW;

    ctx.setTransform(DPR * VIEW, 0, 0, DPR * VIEW, DPR * (W / 2 - p.x * VIEW + sx), DPR * (H / 2 - p.y * VIEW + sy));
    drawGround(p.x, p.y, hw, hh);

    if (playing) {
      const inView = (x, y, m = 60) => Math.abs(x - p.x) < hw + m && Math.abs(y - p.y) < hh + m;

      // 聖光領域
      if (p.weapons.aura) {
        const r = WEAPONS.aura.levels[p.weapons.aura - 1].r;
        const pulse = 1 + Math.sin(G.time * 4) * 0.03;
        ctx.fillStyle = 'rgba(255,209,102,.10)';
        ctx.beginPath(); ctx.arc(p.x, p.y, r * pulse, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(255,209,102,.35)'; ctx.lineWidth = 2; ctx.stroke();
      }

      // 寶石
      for (const g of G.gems) {
        if (!inView(g.x, g.y)) continue;
        const c = g.v >= 10 ? '#ffd166' : g.v >= 3 ? '#4ade80' : '#7dd3fc';
        const s = g.v >= 10 ? 8 : g.v >= 3 ? 6.5 : 5;
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.moveTo(g.x, g.y - s); ctx.lineTo(g.x + s * 0.7, g.y); ctx.lineTo(g.x, g.y + s); ctx.lineTo(g.x - s * 0.7, g.y);
        ctx.fill();
      }
      // 愛心
      for (const h of G.hearts) {
        if (!inView(h.x, h.y)) continue;
        const b = Math.sin(G.time * 5) * 2;
        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.moveTo(h.x, h.y + 9 + b);
        ctx.bezierCurveTo(h.x - 14, h.y + b, h.x - 8, h.y - 11 + b, h.x, h.y - 4 + b);
        ctx.bezierCurveTo(h.x + 8, h.y - 11 + b, h.x + 14, h.y + b, h.x, h.y + 9 + b);
        ctx.fill();
      }

      // 敵人（由上到下排序，前後遮擋才自然）
      const vis = G.enemies.filter(e => inView(e.x, e.y, e.r + 40)).sort((a, b) => a.y - b.y);
      for (const e of vis) drawEnemy(e, p);

      drawPlayer(p);

      // 刀刃
      if (p.weapons.orbit) {
        const s = WEAPONS.orbit.levels[p.weapons.orbit - 1];
        for (let i = 0; i < s.n; i++) {
          const a = p.wt.orbitA + (i / s.n) * TAU;
          const bx = p.x + Math.cos(a) * s.r, by = p.y + Math.sin(a) * s.r;
          ctx.save();
          ctx.translate(bx, by); ctx.rotate(a + Math.PI / 2);
          ctx.fillStyle = '#e8eef0';
          ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(6, 0); ctx.lineTo(0, 16); ctx.lineTo(-6, 0); ctx.fill();
          ctx.fillStyle = '#5b8ff9';
          ctx.beginPath(); ctx.arc(0, 0, 3, 0, TAU); ctx.fill();
          ctx.restore();
        }
      }

      // 飛彈
      for (const b of G.bullets) {
        ctx.fillStyle = 'rgba(125,211,252,.3)';
        ctx.beginPath(); ctx.arc(b.x, b.y, 9, 0, TAU); ctx.fill();
        ctx.fillStyle = '#e0f7ff';
        ctx.beginPath(); ctx.arc(b.x, b.y, 4.5, 0, TAU); ctx.fill();
      }

      // 敵人子彈（紅橘色，跟自己的藍色飛彈區分）
      for (const b of G.ebullets) {
        if (!inView(b.x, b.y)) continue;
        ctx.fillStyle = 'rgba(255,90,60,.35)';
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 1.8, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ffb199';
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill();
      }

      // 落雷
      for (const s of G.strikes) {
        const k = s.life / 0.3;
        ctx.strokeStyle = `rgba(253,224,71,${k})`;
        ctx.lineWidth = 4 * k + 1;
        ctx.beginPath();
        let lx = s.x, ly = s.y - hh * 1.2;
        ctx.moveTo(lx, ly);
        for (let i = 1; i <= 8; i++) { lx = s.x + (i < 8 ? rand(-18, 18) : 0); ly = s.y - hh * 1.2 + (hh * 1.2 * i) / 8; ctx.lineTo(lx, ly); }
        ctx.stroke();
        ctx.fillStyle = `rgba(253,224,71,${0.35 * k})`;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r * (1.2 - k * 0.2), 0, TAU); ctx.fill();
      }

      // 粒子
      for (const q of G.parts) {
        ctx.globalAlpha = clamp(q.life * 2, 0, 1);
        ctx.fillStyle = q.color;
        ctx.fillRect(q.x - q.r / 2, q.y - q.r / 2, q.r, q.r);
      }
      ctx.globalAlpha = 1;

      // 傷害數字
      ctx.textAlign = 'center';
      for (const t of G.texts) {
        ctx.globalAlpha = clamp(t.life * 2, 0, 1);
        ctx.font = `900 ${t.size}px "Noto Sans TC", sans-serif`;
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.7)';
        ctx.strokeText(t.txt, t.x, t.y);
        ctx.fillStyle = t.color;
        ctx.fillText(t.txt, t.x, t.y);
      }
      ctx.globalAlpha = 1;
    }

    // ---- 螢幕座標層 ----
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    // 夜色暗角
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.6)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
    if (!playing) drawMoon();

    if (playing) {
      if (G.hurt > 0) {
        ctx.fillStyle = `rgba(255,40,20,${G.hurt * 0.8})`;
        ctx.fillRect(0, 0, W, H);
      }
      // 頭目血條
      const b = G.bossRef;
      if (b && !b.dead) {
        const bw = Math.min(W - 40, 520), bx = (W - bw) / 2, by = H - 48;
        ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(bx, by, bw, 14);
        ctx.fillStyle = '#ff5a3c'; ctx.fillRect(bx, by, (bw * b.hp) / b.maxHp, 14);
        ctx.strokeStyle = 'rgba(243,237,226,.4)'; ctx.strokeRect(bx, by, bw, 14);
        ctx.font = '700 13px "Noto Sans TC", sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = '#f3ede2'; ctx.fillText('月蝕巨獸', W / 2, by - 6);
      }
    }
  }

  // ---------- HUD ----------
  const hud = { hp: $('hpFill'), hpT: $('hpText'), xp: $('xpFill'), lv: $('lvText'), time: $('timer'), kills: $('kills') };
  let last = {};
  function updateHud() {
    const p = G.p;
    const v = {
      hp: Math.ceil(p.hp), max: p.maxHp, xp: Math.floor((p.xp / p.xpNext) * 100),
      lv: p.level, t: Math.floor(G.time), k: G.kills,
    };
    if (v.hp !== last.hp || v.max !== last.max) {
      hud.hp.style.width = (100 * p.hp) / p.maxHp + '%';
      hud.hpT.textContent = `${v.hp}/${v.max}`;
    }
    if (v.xp !== last.xp) hud.xp.style.width = v.xp + '%';
    if (v.lv !== last.lv) hud.lv.textContent = `Lv ${v.lv}`;
    if (v.t !== last.t) hud.time.textContent = fmtTime(G.time);
    if (v.k !== last.k) hud.kills.textContent = v.k;
    last = v;
  }

  function buildChips() {
    const p = G.p;
    const w = Object.entries(p.weapons).map(([id, lv]) => `<span class="chip" title="${WEAPONS[id].name}">${svg(id)}${lv}</span>`);
    const s = Object.entries(p.passives).map(([id, lv]) => `<span class="chip" title="${PASSIVES[id].name}">${svg(id)}${lv}</span>`);
    return w.concat(s).join('');
  }
  function renderBuild() { $('build').innerHTML = buildChips(); }

  // ---------- 畫面切換 ----------
  const screens = ['menu', 'levelup', 'pause', 'over'];
  function showScreen(id) {
    for (const s of screens) $(s).classList.toggle('show', s === id);
  }

  // ---------- 升級選單 ----------
  function makeOptions() {
    const p = G.p, pool = [];
    for (const id in WEAPONS) { const lv = p.weapons[id] || 0; if (lv < MAX_LV) pool.push({ kind: 'w', id, lv }); }
    for (const id in PASSIVES) { const lv = p.passives[id] || 0; if (lv < MAX_LV) pool.push({ kind: 'p', id, lv }); }
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const opts = pool.slice(0, 3);
    while (opts.length < 3) opts.push({ kind: 'heal', id: 'heal', lv: 0 });
    return opts;
  }

  function openLevelUp() {
    G.state = 'levelup';
    endJoy();
    const opts = makeOptions();
    const cards = $('cards');
    cards.innerHTML = opts.map((o, i) => {
      let name, desc, lvTxt, isNew = false;
      if (o.kind === 'w') {
        name = WEAPONS[o.id].name; desc = WEAPONS[o.id].desc[o.lv];
        isNew = o.lv === 0; lvTxt = isNew ? '新武器' : `Lv ${o.lv} → ${o.lv + 1}`;
      } else if (o.kind === 'p') {
        name = PASSIVES[o.id].name; desc = PASSIVES[o.id].desc;
        isNew = o.lv === 0; lvTxt = isNew ? '新能力' : `Lv ${o.lv} → ${o.lv + 1}`;
      } else {
        name = '月光治療'; desc = '回復 50 生命'; lvTxt = '恢復';
      }
      return `<button class="card" data-i="${i}">${svg(o.id)}<span class="name">${name}</span><span class="lv${isNew ? ' new' : ''}">${lvTxt}</span><span class="desc">${desc}</span><span class="key">按 ${i + 1}</span></button>`;
    }).join('');
    [...cards.children].forEach((btn, i) => btn.addEventListener('click', () => choose(opts[i]), { once: true }));
    showScreen('levelup');
    setTimeout(() => cards.children[0] && cards.children[0].focus({ preventScroll: true }), 50);
  }

  function choose(o) {
    const p = G.p;
    if (o.kind === 'w') {
      p.weapons[o.id] = (p.weapons[o.id] || 0) + 1;
    } else if (o.kind === 'p') {
      p.passives[o.id] = (p.passives[o.id] || 0) + 1;
      recalc();
      if (o.id === 'vital') p.hp = Math.min(p.maxHp, p.hp + 25);
    } else {
      p.hp = Math.min(p.maxHp, p.hp + 50);
    }
    G.pending--;
    renderBuild();
    p.invuln = Math.max(p.invuln, 0.6);   // 剛選完給一點無敵時間
    if (G.pending > 0) openLevelUp();
    else { G.state = 'play'; showScreen(null); }
  }

  // ---------- 暫停 / 結束 ----------
  function togglePause() {
    if (G.state === 'play') {
      G.state = 'pause';
      endJoy();
      $('pauseBuild').innerHTML = buildChips();
      showScreen('pause');
    } else if (G.state === 'pause') {
      G.state = 'play';
      showScreen(null);
    }
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'play') togglePause(); });

  function gameOver() {
    G.state = 'over';
    endJoy();
    const best = store.get('eclipse-best', { time: 0, kills: 0, level: 0 });
    const isBest = G.time > best.time;
    if (isBest) store.set('eclipse-best', { time: G.time, kills: G.kills, level: G.p.level });
    $('overTitle').textContent = isBest ? '新紀錄！' : '你倒下了';
    $('sTime').textContent = fmtTime(G.time);
    $('sLv').textContent = G.p.level;
    $('sKills').textContent = G.kills;
    $('sBest').textContent = isBest ? '這是你存活最久的一次' : `最佳紀錄：${fmtTime(best.time)}`;
    setTimeout(() => showScreen('over'), 400);
  }

  function toMenu() {
    G.state = 'menu';
    $('hud').hidden = true;
    const best = store.get('eclipse-best', null);
    $('bestText').textContent = best ? `最佳紀錄：存活 ${fmtTime(best.time)}・Lv ${best.level}・擊殺 ${best.kills}` : '';
    showScreen('menu');
  }

  $('startBtn').addEventListener('click', newGame);
  $('retryBtn').addEventListener('click', newGame);
  $('menuBtn').addEventListener('click', toMenu);
  $('pauseBtn').addEventListener('click', togglePause);
  $('resumeBtn').addEventListener('click', togglePause);
  $('quitBtn').addEventListener('click', () => { G.state = 'pause'; G.p.hp = 0; gameOver(); });

  // ---------- 主迴圈 ----------
  let prev = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    if (G.state === 'play') update(dt);
    render();
    if (G.p && G.state !== 'menu') updateHud();
    requestAnimationFrame(frame);
  }

  toMenu();
  requestAnimationFrame(frame);
}
