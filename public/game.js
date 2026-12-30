/* Star Brawl — Realistic 3D-Shaded Mini Militia-Style Space Arena Client */
(() => {
  const $ = (id) => document.getElementById(id);
  const canvas = $('c');
  const ctx = canvas.getContext('2d');
  const radarCanvas = $('radar');
  const rctx = radarCanvas.getContext('2d');
  const previewCanvas = $('previewCanvas');
  const pctx = previewCanvas.getContext('2d');

  // Logical arena coordinates (matches server.js)
  const W = 960;
  const H = 540;

  const COLORS = [
    '#38e8ff', // 0 Cyan
    '#ff4fa3', // 1 Plasma Pink
    '#58ff8a', // 2 Neon Emerald
    '#ffd24a', // 3 Solar Gold
    '#b27cff', // 4 Quantum Violet
    '#ff8838', // 5 Nova Orange
    '#ff4d5a', // 6 Crimson
    '#e4f0ff', // 7 Chrome White
  ];

  const WEAPON_META = {
    laser:  { name: 'PULSE LASER', icon: '✦', color: '#ff5264' },
    spread: { name: 'SPREAD CANNON', icon: '⋮', color: '#ffd24a' },
    rocket: { name: 'NOVA ROCKET', icon: '🚀', color: '#ff7a36' },
    rail:   { name: 'RAILGUN', icon: '⚡', color: '#b27cff' },
  };

  const PICKUP_META = {
    spread: { color: '#ffd24a', label: 'W', name: 'Spread' },
    rocket: { color: '#ff7a36', label: 'R', name: 'Rocket' },
    rail:   { color: '#b27cff', label: 'L', name: 'Rail' },
    heal:   { color: '#58ff8a', label: '+', name: 'Repair' },
    shield: { color: '#38e8ff', label: 'S', name: 'Shield' },
    speed:  { color: '#ff4fa3', label: '»', name: 'Boost' },
  };

  // ─── Settings & Persistence ────────────────────────────────────────────────
  const DEFAULT_KEYS = {
    up: 'KeyW',
    down: 'KeyS',
    left: 'KeyA',
    right: 'KeyD',
    fire: 'Space',
    dash: 'ShiftLeft',
  };

  const DEFAULT_SETTINGS = {
    name: '',
    hull: 'interceptor',
    color: 0,
    muted: false,
    musicVol: 45,
    sfxVol: 75,
    aimMode: 'mouse', // 'mouse' | 'move'
    aimSens: 100, // 40..200 (%)
    moveSens: 100, // 40..180 (%)
    touchMode: 'auto', // 'auto' | 'on' | 'off'
    stickScale: 100, // 70..145 (%)
    stickOpacity: 95, // 35..100 (%)
    keys: { ...DEFAULT_KEYS },
    quality: 'high', // 'high' | 'balanced' | 'low'
    shake: true,
    radar: true,
    dmgNum: true,
    fps: false,
  };

  let settings = { ...DEFAULT_SETTINGS, keys: { ...DEFAULT_KEYS } };
  try {
    const saved = JSON.parse(localStorage.getItem('starBrawlSettings') || '{}');
    settings = {
      ...DEFAULT_SETTINGS,
      ...saved,
      keys: { ...DEFAULT_KEYS, ...(saved.keys || {}) },
    };
  } catch (_) {}

  let rebindingAction = null;

  function prettyKey(code) {
    if (!code) return '?';
    if (code.startsWith('Key')) return code.slice(3);
    if (code.startsWith('Digit')) return code.slice(5);
    if (code === 'Space') return 'SPACE';
    if (code === 'ShiftLeft' || code === 'ShiftRight') return 'SHIFT';
    if (code === 'ControlLeft' || code === 'ControlRight') return 'CTRL';
    if (code === 'AltLeft' || code === 'AltRight') return 'ALT';
    if (code === 'ArrowUp') return '↑';
    if (code === 'ArrowDown') return '↓';
    if (code === 'ArrowLeft') return '←';
    if (code === 'ArrowRight') return '→';
    return code.toUpperCase().slice(0, 8);
  }

  function saveSettings() {
    try {
      localStorage.setItem('starBrawlSettings', JSON.stringify(settings));
    } catch (_) {}
    applySettings();
  }

  function applySettings() {
    if (window.sound) {
      window.sound.setSettings({
        muted: settings.muted,
        musicVol: settings.musicVol / 100,
        sfxVol: settings.sfxVol / 100,
      });
    }
    const muteIcon = settings.muted ? '🔇' : '🔊';
    $('quickMute').textContent = muteIcon;
    $('hudSound').textContent = muteIcon;
    $('setMute').checked = settings.muted;
    $('setMusic').value = settings.musicVol;
    $('setSfx').value = settings.sfxVol;
    $('musicVal').textContent = `${settings.musicVol}%`;
    $('sfxVal').textContent = `${settings.sfxVol}%`;
    $('setAimMode').value = settings.aimMode;
    $('setAimSens').value = settings.aimSens;
    $('aimSensVal').textContent = `${settings.aimSens}%`;
    $('setMoveSens').value = settings.moveSens;
    $('moveSensVal').textContent = `${settings.moveSens}%`;
    $('setTouchMode').value = settings.touchMode;
    $('setStickScale').value = settings.stickScale;
    $('stickScaleVal').textContent = `${settings.stickScale}%`;
    $('setStickOpacity').value = settings.stickOpacity;
    $('stickOpacityVal').textContent = `${settings.stickOpacity}%`;
    $('touchUI').style.setProperty('--stick-scale', String(settings.stickScale / 100));
    $('touchUI').style.setProperty('--stick-opacity', String(settings.stickOpacity / 100));
    document.querySelectorAll('#stickSizePicker .pill').forEach((btn) => {
      const target = btn.dataset.size === 'small' ? 80 : btn.dataset.size === 'big' ? 128 : 100;
      btn.classList.toggle('active', Math.abs(settings.stickScale - target) <= 4);
    });
    document.querySelectorAll('#keybindGrid .kb-btn').forEach((btn) => {
      const act = btn.dataset.bind;
      const listening = rebindingAction === act;
      btn.classList.toggle('listening', listening);
      btn.textContent = listening ? 'PRESS…' : prettyKey(settings.keys[act]);
    });
    $('setQuality').value = settings.quality;
    $('setShake').checked = settings.shake;
    $('setRadar').checked = settings.radar;
    $('setDmgNum').checked = settings.dmgNum;
    $('setFps').checked = settings.fps;
    $('fpsPill').hidden = !settings.fps;
    radarCanvas.hidden = !settings.radar;
    $('hullTag').textContent = settings.hull.toUpperCase();
    updateTouchVisibility();
  }

  const isTouchDevice = () =>
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.matchMedia('(pointer: coarse)').matches;

  function updateTouchVisibility() {
    const show =
      settings.touchMode === 'on' ||
      (settings.touchMode === 'auto' && isTouchDevice());
    $('touchUI').hidden = !show;
  }

  // ─── Toast Helper ──────────────────────────────────────────────────────────
  function toast(msg, ms = 2600) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    $('toasts').appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, ms);
  }

  // ─── Socket.IO Connection ──────────────────────────────────────────────────
  const socket = io({ reconnectionAttempts: 12, reconnectionDelay: 800 });

  let screen_ = 'menu';
  let state = null;
  let prevShips = new Map();
  let lastStateTime = performance.now();
  let serverInfo = { lan: [], hasQr: true, arenas: [] };
  let currentLobby = null;
  let lastCountdown = 0;
  let lastWinner = null;
  let lastChamp = null;
  let pingMs = null;

  // Viewport transform state for mapping mouse <-> world
  const view = { dpr: 1, vw: 960, vh: 540, scale: 1, ox: 0, oy: 0 };

  function resize() {
    const dpr = settings.quality === 'low' ? 1 : Math.min(window.devicePixelRatio || 1, settings.quality === 'high' ? 2 : 1.5);
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    view.dpr = dpr;
    view.vw = vw;
    view.vh = vh;
    // Scale to fit arena cleanly with slight cover on wide/tall screens while keeping entire arena visible
    view.scale = Math.min(vw / W, vh / H);
    view.ox = (vw - W * view.scale) / 2;
    view.oy = (vh - H * view.scale) / 2;
    checkRotateTip();
  }
  addEventListener('resize', resize);
  addEventListener('orientationchange', () => setTimeout(resize, 150));

  let rotDismissed = false;
  function checkRotateTip() {
    const portrait = window.innerHeight > window.innerWidth * 1.1;
    const show = screen_ === 'game' && isTouchDevice() && portrait && !rotDismissed;
    $('rotTip').hidden = !show;
  }
  $('dismissRot').onclick = () => {
    rotDismissed = true;
    $('rotTip').hidden = true;
  };

  function show(id) {
    screen_ = id;
    $('card').hidden = true;
    $('topBar').hidden = id === 'game';
    for (const s of ['menu', 'tmenu', 'lobby', 'game']) {
      $(s).hidden = s !== id;
    }
    if (id !== 'game') {
      state = null;
      prevShips.clear();
      lastWinner = null;
      lastChamp = null;
      lastCountdown = 0;
      $('streakBanner').hidden = true;
      $('countdownBanner').hidden = true;
      if (window.sound) window.sound.setMode('menu');
    } else if (window.sound) {
      window.sound.setMode('battle');
    }
    checkRotateTip();
  }

  // Load server info (LAN IP addresses for phone QR codes!)
  async function fetchServerInfo() {
    try {
      const res = await fetch('/api/info');
      if (res.ok) {
        serverInfo = await res.json();
        updatePresence(serverInfo);
        if (currentLobby) renderQrForLobby(currentLobby.code);
      }
    } catch (_) {}
  }

  function updatePresence(p) {
    const dot = $('connDot');
    if (socket.connected) {
      dot.classList.add('online');
      const parts = [`${p.online || 1} Pilot${(p.online || 1) === 1 ? '' : 's'} Online`];
      if (p.lobbies) parts.push(`${p.lobbies} Lobb${p.lobbies === 1 ? 'y' : 'ies'}`);
      $('onlineStats').textContent = parts.join(' · ');
    } else {
      dot.classList.remove('online');
      $('onlineStats').textContent = 'Reconnecting…';
    }
  }

  socket.on('connect', () => {
    updatePresence(serverInfo);
    fetchServerInfo();
  });
  socket.on('disconnect', () => {
    $('connDot').classList.remove('online');
    $('onlineStats').textContent = 'Connection lost — retrying…';
    if (screen_ === 'game' || screen_ === 'lobby') {
      toast('Disconnected from server');
    }
  });
  socket.on('presence', updatePresence);
  socket.on('pongCheck', (ts) => {
    pingMs = Math.max(1, Math.round(performance.now() - ts));
    const pill = $('pingPill');
    pill.textContent = `${pingMs} ms`;
    pill.style.color = pingMs < 80 ? '#85ffaa' : pingMs < 160 ? '#ffd24a' : '#ff6e7b';
  });
  setInterval(() => {
    if (socket.connected) socket.emit('pingCheck', performance.now());
  }, 2500);

  // ─── Hangar Customizer & Live 3D Ship Preview ──────────────────────────────
  function initHangar() {
    settings.name = String(settings.name || '').replace(/[^\w]/g, '').slice(0, 2).toUpperCase();
    $('name').value = settings.name;
    $('joinName').value = settings.name;

    const syncName = (val) => {
      const cleaned = String(val || '').replace(/[^\w]/g, '').slice(0, 2).toUpperCase();
      settings.name = cleaned;
      $('name').value = cleaned;
      $('joinName').value = cleaned;
      saveSettings();
    };
    $('name').addEventListener('input', (e) => syncName(e.target.value));
    $('joinName').addEventListener('input', (e) => syncName(e.target.value));

    document.querySelectorAll('#hullPicker .pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.hull === settings.hull);
      btn.onclick = () => {
        window.sound?.init();
        window.sound?.uiClick();
        settings.hull = btn.dataset.hull;
        document.querySelectorAll('#hullPicker .pill').forEach((b) =>
          b.classList.toggle('active', b === btn)
        );
        saveSettings();
      };
    });

    const sw = $('colorPicker');
    sw.textContent = '';
    COLORS.forEach((col, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'swatch' + (settings.color === i ? ' active' : '');
      b.style.background = col;
      b.style.color = col;
      b.title = `Paint ${i + 1}`;
      b.onclick = () => {
        window.sound?.init();
        window.sound?.uiClick();
        settings.color = i;
        sw.querySelectorAll('.swatch').forEach((x, idx) =>
          x.classList.toggle('active', idx === i)
        );
        saveSettings();
      };
      sw.appendChild(b);
    });
  }

  function pilotProfile() {
    const raw = ($('name').value || $('joinName').value || settings.name || '')
      .replace(/[^\w]/g, '')
      .slice(0, 2)
      .toUpperCase();
    return {
      name: raw || 'P1',
      hull: settings.hull,
      color: settings.color,
    };
  }

  function emitJoinMode(event, extra = {}) {
    window.sound?.init();
    window.sound?.uiClick();
    $('err').textContent = '';
    $('err2').textContent = '';
    const profile = pilotProfile();
    settings.name = profile.name;
    $('name').value = profile.name;
    $('joinName').value = profile.name;
    saveSettings();
    socket.emit(event, { ...profile, ...extra });
    // Gently attempt fullscreen only on touch devices when starting gameplay
    if (isTouchDevice() && event === 'play') {
      document.documentElement.requestFullscreen?.().then(() => {
        screen.orientation?.lock?.('landscape').catch(() => {});
      }).catch(() => {});
    }
  }

  // ─── Menu & Button Wiring ──────────────────────────────────────────────────
  $('playOnline').onclick = () =>
    emitJoinMode('play', { mode: 'online', arena: $('arenaSelect').value });
  $('playPractice').onclick = () =>
    emitJoinMode('play', { mode: 'practice', arena: $('arenaSelect').value });
  $('tourBtn').onclick = () => {
    window.sound?.init();
    window.sound?.uiClick();
    show('tmenu');
  };
  $('create').onclick = () =>
    emitJoinMode('create', {
      max: parseInt($('max').value, 10) || 8,
      play: $('iplay').checked,
      arena: $('tourArena').value,
    });
  $('join').onclick = () =>
    emitJoinMode('join', { code: $('code').value.trim().toUpperCase() });
  $('joinName').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && $('code').value.trim().length === 4) $('join').click();
  });
  $('code').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') $('join').click();
  });

  $('start').onclick = () => {
    window.sound?.init();
    window.sound?.uiClick();
    socket.emit('start');
  };
  $('toggleHostPlay').onclick = () => {
    window.sound?.uiClick();
    socket.emit('togglePlay');
  };
  $('watchPrev').onclick = () => socket.emit('watch', -1);
  $('watchNext').onclick = () => socket.emit('watch', 1);
  $('again').onclick = () => {
    window.sound?.init();
    window.sound?.uiClick();
    socket.emit('again');
  };
  $('endExit').onclick = $('exit').onclick = () => {
    window.sound?.uiClick();
    socket.emit('leave');
    currentLobby = null;
    show('menu');
  };
  document.querySelectorAll('.quit-btn').forEach((b) => {
    b.onclick = () => {
      window.sound?.uiClick();
      socket.emit('leave');
      currentLobby = null;
      show('menu');
    };
  });

  // Sound & Settings Modal
  const toggleMute = () => {
    window.sound?.init();
    settings.muted = !settings.muted;
    saveSettings();
  };
  $('quickMute').onclick = toggleMute;
  $('hudSound').onclick = toggleMute;

  const openSet = () => {
    window.sound?.init();
    window.sound?.uiClick();
    $('settingsModal').hidden = false;
  };
  const closeSet = () => {
    window.sound?.uiClick();
    $('settingsModal').hidden = true;
  };
  $('openSettings').onclick = openSet;
  $('hudSettings').onclick = openSet;
  $('closeSettings').onclick = closeSet;
  $('saveCloseSettings').onclick = closeSet;

  $('setMute').onchange = (e) => { settings.muted = e.target.checked; saveSettings(); };
  $('setMusic').oninput = (e) => { settings.musicVol = +e.target.value; saveSettings(); };
  $('setSfx').oninput = (e) => { settings.sfxVol = +e.target.value; saveSettings(); };
  $('setAimMode').onchange = (e) => { settings.aimMode = e.target.value; saveSettings(); };
  $('setAimSens').oninput = (e) => { settings.aimSens = +e.target.value; saveSettings(); };
  $('setMoveSens').oninput = (e) => { settings.moveSens = +e.target.value; saveSettings(); };
  $('setTouchMode').onchange = (e) => { settings.touchMode = e.target.value; saveSettings(); };
  $('setStickScale').oninput = (e) => { settings.stickScale = +e.target.value; saveSettings(); };
  $('setStickOpacity').oninput = (e) => { settings.stickOpacity = +e.target.value; saveSettings(); };
  document.querySelectorAll('#stickSizePicker .pill').forEach((btn) => {
    btn.onclick = () => {
      window.sound?.uiClick();
      settings.stickScale = btn.dataset.size === 'small' ? 80 : btn.dataset.size === 'big' ? 128 : 100;
      saveSettings();
    };
  });
  document.querySelectorAll('#keybindGrid .kb-btn').forEach((btn) => {
    btn.onclick = () => {
      window.sound?.uiClick();
      rebindingAction = rebindingAction === btn.dataset.bind ? null : btn.dataset.bind;
      applySettings();
    };
  });
  $('resetSettings').onclick = () => {
    window.sound?.uiClick();
    const keepName = settings.name;
    const keepHull = settings.hull;
    const keepColor = settings.color;
    rebindingAction = null;
    settings = {
      ...DEFAULT_SETTINGS,
      name: keepName,
      hull: keepHull,
      color: keepColor,
      keys: { ...DEFAULT_KEYS },
    };
    saveSettings();
    resize();
    toast('Settings reset to defaults');
  };
  $('setQuality').onchange = (e) => { settings.quality = e.target.value; saveSettings(); resize(); };
  $('setShake').onchange = (e) => { settings.shake = e.target.checked; saveSettings(); };
  $('setRadar').onchange = (e) => { settings.radar = e.target.checked; saveSettings(); };
  $('setDmgNum').onchange = (e) => { settings.dmgNum = e.target.checked; saveSettings(); };
  $('setFps').onchange = (e) => { settings.fps = e.target.checked; saveSettings(); };

  const toggleFs = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };
  $('openFullscreen').onclick = toggleFs;
  $('setFsBtn').onclick = toggleFs;

  // Quick chat & emotes in lobby
  document.querySelectorAll('.emote-btn').forEach((btn) => {
    btn.onclick = () => {
      window.sound?.uiClick();
      socket.emit('lobbyChat', btn.dataset.msg);
    };
  });
  $('chatForm').onsubmit = (e) => {
    e.preventDefault();
    const inp = $('chatInput');
    const txt = inp.value.trim();
    if (!txt) return;
    socket.emit('lobbyChat', txt);
    inp.value = '';
  };

  // Copy helpers
  async function copyText(text, label) {
    try {
      await navigator.clipboard.writeText(text);
      toast(`${label} copied!`);
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      toast(`${label} copied!`);
    }
  }

  $('copyCodeBtn').onclick = () => {
    if (currentLobby) copyText(currentLobby.code, `Code ${currentLobby.code}`);
  };
  $('copyLinkBtn').onclick = () => {
    const url = $('link').textContent.trim();
    if (url) copyText(url, 'Invite link');
  };

  // QR Invite deep link detection (?room=ABCD or #join-ABCD)
  const urlCode = (
    new URLSearchParams(location.search).get('room') ||
    location.hash.match(/^#join-([A-Za-z0-9]{4})$/)?.[1] ||
    ''
  ).toUpperCase().slice(0, 4);

  if (urlCode.length === 4) {
    $('code').value = urlCode;
    $('inviteCodeText').textContent = urlCode;
    $('inviteBanner').hidden = false;
    show('tmenu');
    setTimeout(() => $('joinName').focus(), 200);
  }

  // ─── QR Rendering with Automatic LAN IP Detection ──────────────────────────
  function getBestBaseOrigin() {
    const isLocalHost =
      location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    const sel = $('lanSelect').value;
    if (sel) return sel;
    if (isLocalHost && serverInfo.lan && serverInfo.lan.length > 0) {
      return serverInfo.lan[0].url;
    }
    return location.origin;
  }

  function renderQrForLobby(code) {
    const isLocalHost =
      location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    const wrap = $('lanSelectorWrap');
    const sel = $('lanSelect');

    if (isLocalHost && serverInfo.lan && serverInfo.lan.length > 0) {
      wrap.hidden = false;
      const existing = [...sel.options].map((o) => o.value).join('|');
      const next = serverInfo.lan.map((x) => x.url).join('|');
      if (existing !== next) {
        sel.textContent = '';
        serverInfo.lan.forEach((entry) => {
          const opt = document.createElement('option');
          opt.value = entry.url;
          opt.textContent = `${entry.url} (${entry.name})`;
          sel.appendChild(opt);
        });
      }
      $('lanHint').textContent =
        'Auto-switched from localhost to your Wi-Fi IP so phones can scan & join directly!';
    } else {
      wrap.hidden = true;
    }

    const joinUrl = `${getBestBaseOrigin()}/?room=${code}`;
    $('link').textContent = joinUrl;

    const qrImg = $('qrImg');
    const qrBox = $('qrCanvas');
    if (serverInfo.hasQr !== false) {
      qrImg.src = `/api/qr?text=${encodeURIComponent(joinUrl)}`;
      qrImg.hidden = false;
      qrBox.hidden = true;
      qrImg.onerror = () => {
        qrImg.hidden = true;
        qrBox.hidden = false;
        qrBox.innerHTML = `<div style="color:#0a1228;padding:12px;font-weight:700;font-size:12px;">Enter code<br><span style="font-size:26px;letter-spacing:4px;">${code}</span></div>`;
      };
    } else {
      qrImg.hidden = true;
      qrBox.hidden = false;
      qrBox.innerHTML = `<div style="color:#0a1228;padding:12px;font-weight:700;font-size:12px;">Enter code<br><span style="font-size:26px;letter-spacing:4px;">${code}</span></div>`;
    }
  }

  $('lanSelect').onchange = () => {
    if (currentLobby) renderQrForLobby(currentLobby.code);
  };

  // ─── Socket Lobby & Game Events ────────────────────────────────────────────
  socket.on('playOops', (m) => {
    show('menu');
    $('err').textContent = m;
    toast(m, 3400);
    $('name').focus();
    $('name').select?.();
  });
  socket.on('oops', (m) => {
    show('tmenu');
    $('err2').textContent = m;
    toast(m, 3400);
    if (String(m).toLowerCase().includes('already taken')) {
      $('joinName').focus();
      $('joinName').select?.();
    }
  });
  socket.on('closed', (m) => {
    currentLobby = null;
    show('menu');
    $('err').textContent = m || 'The host closed the lobby.';
    toast(m || 'Lobby closed');
  });
  socket.on('kicked', (m) => toast(m || 'Removed from lobby'));
  socket.on('forceMenu', () => {
    currentLobby = null;
    show('menu');
  });
  socket.on('lobbySound', (type) => {
    if (type === 'join') window.sound?.joinChime();
  });

  socket.on('lobby', (l) => {
    currentLobby = l;
    show('lobby');
    $('lcode').textContent = `CODE: ${l.code}`;
    const playingCount = l.players.filter((p) => p.play).length;
    $('count').textContent = `${playingCount} / ${l.max} PILOTS (bots fill rest)`;
    renderQrForLobby(l.code);

    const isHost = l.host === socket.id;
    $('start').hidden = !isHost;
    $('toggleHostPlay').hidden = !isHost;
    $('waitHost').hidden = isHost;
    const meLobby = l.players.find((p) => p.id === socket.id);
    if (isHost && meLobby) {
      $('toggleHostPlay').textContent = meLobby.play ? 'Switch to Spectate' : 'Join as Player';
    }

    const listEl = $('list');
    listEl.textContent = '';
    l.players.forEach((p) => {
      const row = document.createElement('div');
      row.className = 'player-row';
      const dot = document.createElement('span');
      dot.className = 'player-dot';
      dot.style.background = COLORS[p.color % COLORS.length];
      dot.style.boxShadow = `0 0 8px ${COLORS[p.color % COLORS.length]}`;
      const nm = document.createElement('span');
      nm.className = 'player-name';
      nm.textContent = `${p.isHost ? '👑 ' : ''}${p.name}${p.play ? '' : ' (Spec)'}`;
      row.appendChild(dot);
      row.appendChild(nm);
      if (isHost && p.id !== socket.id) {
        const k = document.createElement('button');
        k.type = 'button';
        k.className = 'kick-btn';
        k.textContent = '✕';
        k.title = 'Remove player';
        k.onclick = () => socket.emit('kick', p.id);
        row.appendChild(k);
      }
      listEl.appendChild(row);
    });

    const chatLog = $('chatLog');
    chatLog.textContent = '';
    (l.chat || []).forEach((c) => {
      const item = document.createElement('div');
      item.className = 'chat-item';
      const nameSpan = document.createElement('strong');
      nameSpan.style.color = COLORS[c.color % COLORS.length];
      nameSpan.textContent = c.name + ': ';
      item.appendChild(nameSpan);
      item.appendChild(document.createTextNode(c.text));
      chatLog.appendChild(item);
    });
    chatLog.scrollTop = chatLog.scrollHeight;
  });

  // ─── Particle / Beam / Shockwave / Floating Text VFX Pools ─────────────────
  let particles = [];
  let beams = [];
  let shockwaves = [];
  let floaters = [];
  let killFeed = [];
  let shakeAmp = 0;
  let flashAlpha = 0;
  let hitStop = 0;

  function addBurst(x, y, n, color, maxSpeed, size = 3, drag = 0.94, lifeDecay = 0.03) {
    const mult = settings.quality === 'high' ? 1 : settings.quality === 'balanced' ? 0.65 : 0.35;
    const count = Math.max(2, Math.round(n * mult));
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = (0.2 + Math.random() * 0.8) * maxSpeed;
      particles.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 1,
        decay: lifeDecay * (0.7 + Math.random() * 0.6),
        r: size * (0.6 + Math.random() * 0.8),
        color,
        drag,
        smoke: false,
      });
    }
  }

  function addSmoke(x, y, r = 5, vx = 0, vy = 0) {
    if (settings.quality === 'low') return;
    particles.push({
      x, y, vx, vy,
      life: 0.75,
      decay: 0.025,
      r,
      color: '#9aa8bd',
      drag: 0.97,
      smoke: true,
    });
  }

  function addShockwave(x, y, maxR, color) {
    shockwaves.push({ x, y, r: 6, maxR, life: 1, color });
  }

  function addFloater(x, y, text, color = '#fff', size = 14) {
    if (!settings.dmgNum) return;
    floaters.push({ x, y, vy: -1.35, text, color, size, life: 1 });
  }

  function pushKillFeed(killer, victim, gun, isMine = false) {
    const label = killer ? `${killer}  [${gun.toUpperCase()}]  ${victim}` : `${victim} eliminated`;
    killFeed.unshift({ label, ts: performance.now(), mine: isMine });
    if (killFeed.length > 4) killFeed.pop();
    renderKillFeed();
  }

  function renderKillFeed() {
    const now = performance.now();
    killFeed = killFeed.filter((k) => now - k.ts < 5500);
    const el = $('killFeed');
    el.textContent = '';
    killFeed.forEach((k) => {
      const div = document.createElement('div');
      div.className = 'kf-item';
      div.style.borderRightColor = k.mine ? '#ffd24a' : '#ff4fa3';
      div.textContent = k.label;
      el.appendChild(div);
    });
  }

  let streakTimer = null;
  function showStreak(text) {
    const el = $('streakBanner');
    el.textContent = text;
    el.hidden = false;
    clearTimeout(streakTimer);
    streakTimer = setTimeout(() => { el.hidden = true; }, 2100);
  }

  // ─── Server State Reception & SFX Triggers ─────────────────────────────────
  socket.on('state', (s) => {
    if (screen_ !== 'game') show('game');

    // Store previous positions for silky smooth 60–144 FPS interpolation
    if (state?.match?.ships) {
      prevShips.clear();
      for (const sh of state.match.ships) {
        prevShips.set(sh.id, { x: sh.x, y: sh.y, a: sh.a });
      }
    }
    state = s;
    lastStateTime = performance.now();

    const m = s.match;
    const t = s.table;

    // Handle match events (audio + VFX)
    if (m?.events) {
      for (const ev of m.events) {
        const isMine = ev.by === socket.id || ev.id === socket.id || ev.killerId === socket.id;
        if (ev.t === 'shot') {
          window.sound?.shot(ev.g, isMine);
          const col = WEAPON_META[ev.g]?.color || '#ff5264';
          addBurst(ev.x, ev.y, 4, col, 2.5, 2.2, 0.85, 0.08);
        } else if (ev.t === 'rail') {
          window.sound?.rail(isMine);
          beams.push({ x1: ev.x1, y1: ev.y1, x2: ev.x2, y2: ev.y2, life: 1, color: COLORS[ev.c % COLORS.length] });
          if (settings.shake && isMine) shakeAmp = Math.max(shakeAmp, 5.5);
          addBurst(ev.x2, ev.y2, 12, '#c89bff', 4.5, 2.8);
        } else if (ev.t === 'hit') {
          window.sound?.hit(isMine);
          addBurst(ev.x, ev.y, 7, '#ffd27a', 3.4, 2.2);
          addFloater(ev.x + (Math.random() - 0.5) * 14, ev.y - 10, `-${ev.dmg}`, ev.id === socket.id ? '#ff6472' : '#ffe278', 13);
          if (settings.shake && ev.id === socket.id) shakeAmp = Math.max(shakeAmp, 4);
        } else if (ev.t === 'shieldHit') {
          window.sound?.shieldHit();
          addBurst(ev.x, ev.y, 8, '#38e8ff', 3.8, 2.4);
          addFloater(ev.x, ev.y - 10, 'SHIELD', '#7df0ff', 10);
        } else if (ev.t === 'shieldBreak') {
          addShockwave(ev.x, ev.y, 48, '#38e8ff');
          addBurst(ev.x, ev.y, 18, '#38e8ff', 5, 2.8);
        } else if (ev.t === 'spark') {
          addBurst(ev.x, ev.y, 5, '#ffd09c', 2.8, 1.8);
        } else if (ev.t === 'boom') {
          window.sound?.boom(true);
          addShockwave(ev.x, ev.y, ev.r * 1.15, '#ff8a3d');
          addBurst(ev.x, ev.y, 28, '#ff8a3d', 6.5, 4.2, 0.92, 0.025);
          addBurst(ev.x, ev.y, 14, '#ffe9a8', 3.8, 3, 0.92, 0.04);
          if (settings.shake) shakeAmp = Math.max(shakeAmp, 8.5);
        } else if (ev.t === 'dash') {
          if (isMine) window.sound?.dash();
          addShockwave(ev.x, ev.y, 28, '#ffe26b');
          addBurst(ev.x, ev.y, 12, '#38e8ff', 3.5, 3);
        } else if (ev.t === 'pickup') {
          if (ev.id === socket.id) {
            window.sound?.pickup(ev.kind);
            toast(`Picked up ${PICKUP_META[ev.kind]?.name || ev.kind}!`, 1400);
          }
          addShockwave(ev.x, ev.y, 34, PICKUP_META[ev.kind]?.color || '#fff');
        } else if (ev.t === 'spawn') {
          addShockwave(ev.x, ev.y, 38, COLORS[ev.c % COLORS.length]);
        } else if (ev.t === 'kill') {
          window.sound?.boom(true);
          window.sound?.kill(ev.killerId === socket.id);
          addShockwave(ev.x, ev.y, 68, COLORS[ev.c % COLORS.length]);
          addBurst(ev.x, ev.y, 44, '#ff7d3b', 7.2, 4.2, 0.93, 0.018);
          addBurst(ev.x, ev.y, 20, '#fff0b0', 4.5, 3, 0.94, 0.025);
          if (settings.shake) {
            shakeAmp = Math.max(shakeAmp, ev.victimId === socket.id || ev.killerId === socket.id ? 12 : 6);
            if (ev.killerId === socket.id) {
              flashAlpha = 0.22;
              hitStop = 0.045;
            }
          }
          pushKillFeed(ev.killer, ev.victim, ev.g || 'laser', ev.killerId === socket.id);
          if (ev.killerId === socket.id && ev.streak >= 2) {
            const labels = { 2: 'DOUBLE KILL! 🔥', 3: 'TRIPLE KILL! ⚡', 4: 'RAMPAGE! 🚀' };
            showStreak(labels[ev.streak] || `${ev.streak}× UNSTOPPABLE!`);
          }
        }
      }
    }

    // Update HUD
    if (m) {
      $('hudArena').textContent = (m.arenaName || 'ARENA').toUpperCase();
      $('hudTime').textContent = `${m.time}s`;
      $('hudSub').textContent = t
        ? `${t.title} ${s.index}/${s.total}`
        : s.mode === 'practice'
        ? 'PRACTICE'
        : `ONLINE · ${s.roomPlayers || 1}`;

      // Countdown
      if (m.countdown > 0) {
        $('countdownBanner').hidden = false;
        $('countdownBanner').textContent = m.countdown;
        if (m.countdown !== lastCountdown) {
          lastCountdown = m.countdown;
          window.sound?.countdown(false);
        }
      } else if (lastCountdown > 0) {
        lastCountdown = 0;
        window.sound?.countdown(true);
        $('countdownBanner').textContent = 'FIGHT!';
        setTimeout(() => { $('countdownBanner').hidden = true; }, 650);
      }

      const mine = m.ships.find((sh) => sh.id === socket.id);
      if (mine) {
        $('hudVitals').hidden = false;
        const hpPct = Math.max(0, Math.min(100, (mine.hp / mine.maxHp) * 100));
        $('hpFill').style.width = `${hpPct}%`;
        $('hpFill').classList.toggle('low', mine.hp < 35);
        $('hpText').textContent = mine.hp;

        const shVal = mine.shield > 0 ? Math.max(0, mine.shieldHp || 0) : 0;
        $('shieldFill').style.width = `${Math.min(100, (shVal / 65) * 100)}%`;
        $('shieldText').textContent = shVal;

        const dashReady = mine.dashCd <= 0;
        const dashPct = dashReady ? 100 : Math.max(0, ((85 - mine.dashCd) / 85) * 100);
        $('dashFill').style.width = `${dashPct}%`;
        $('dashText').textContent = dashReady ? 'RDY' : `${(mine.dashCd / 30).toFixed(1)}`;
        $('dashBtn').classList.toggle('cooldown', !dashReady);
        $('speedBadge').hidden = !(mine.fast > 0);

        const wm = WEAPON_META[mine.gun] || WEAPON_META.laser;
        $('wepIcon').textContent = wm.icon;
        $('wepIcon').style.color = wm.color;
        $('wepName').textContent = wm.name;
        $('wepAmmo').textContent = mine.gun === 'laser' ? '∞' : `${mine.ammo} AMMO`;
        $('weaponChip').style.borderColor = wm.color;
      } else {
        $('hudVitals').hidden = true;
      }

      // Live mini scoreboard
      const board = $('board');
      board.textContent = '';
      const rows = t
        ? [...t.players].sort((a, b) => a.out - b.out || b.wins - a.wins).slice(0, 8)
        : [...m.ships].sort((a, b) => b.kills - a.kills || b.damage - a.damage).slice(0, 6);
      rows.forEach((r) => {
        const div = document.createElement('div');
        div.className = 'board-row' + (r.id === socket.id ? ' me' : '') + (r.out ? ' out' : '');
        const left = document.createElement('span');
        left.textContent = r.name;
        const right = document.createElement('span');
        right.textContent = t ? (r.out ? 'OUT' : r.isBye ? 'BYE' : `${r.wins}W`) : `${r.kills} KO`;
        div.appendChild(left);
        div.appendChild(right);
        board.appendChild(div);
      });
    }

    // Spectator bar
    const watching = !!t && !s.mine && !t.champ;
    $('watchBar').hidden = !watching;
    if (watching) {
      $('watchLabel').textContent = s.isBye
        ? `BYE — ADVANCING · Watching ${s.index}/${s.total}`
        : `SPECTATING · Match ${s.index}/${s.total}`;
    }

    // End card / Championship card
    const showEnd = t ? !!t.champ : !!(m && m.winner);
    $('card').hidden = !showEnd;
    if (showEnd) {
      if (t && t.champ) {
        if (lastChamp !== t.champ) {
          lastChamp = t.champ;
          window.sound?.victory();
        }
        $('endKicker').textContent = '🏆 TOURNAMENT CHAMPION';
        $('title').textContent = `${t.champ} Wins!`;
        const sorted = [...t.players].sort((a, b) => b.wins - a.wins || b.kills - a.kills);
        renderScoreRows(
          sorted.map((p, i) => ({
            rank: i + 1,
            name: p.name,
            stat: `${p.wins}W · ${p.kills} KOs`,
          }))
        );
        const isHost = t.host === socket.id;
        $('again').hidden = !isHost;
        $('again').textContent = 'RETURN TO LOBBY';
        $('nextRoundInfo').hidden = isHost;
        $('nextRoundInfo').textContent = 'Waiting for host to return to the lobby…';
      } else if (m && m.winner) {
        const winShip = m.ships.find((sh) => sh.id === m.winner);
        if (lastWinner !== m.winner) {
          lastWinner = m.winner;
          if (m.winner === socket.id) window.sound?.victory();
        }
        $('endKicker').textContent = t ? `${t.title} DUEL COMPLETE` : 'MATCH COMPLETE';
        $('title').textContent = `${winShip?.name || 'Pilot'} Wins!`;
        const sorted = [...m.ships].sort((a, b) => b.kills - a.kills || b.damage - a.damage);
        renderScoreRows(
          sorted.map((p, i) => ({
            rank: i + 1,
            name: p.name,
            stat: `${p.kills} KOs · ${p.damage} DMG`,
          }))
        );
        $('again').hidden = !!t;
        $('again').textContent = 'PLAY NEXT MATCH';
        $('nextRoundInfo').hidden = !t;
        if (t) {
          $('nextRoundInfo').textContent = t.waitingNext
            ? `Next round begins in ${t.nextIn}s…`
            : 'Waiting for remaining duels to finish…';
        }
      }
    }
  });

  function renderScoreRows(items) {
    const box = $('scores');
    box.textContent = '';
    items.forEach((it) => {
      const row = document.createElement('div');
      row.className = 'score-row' + (it.rank === 1 ? ' top1' : '');
      row.innerHTML = `<span>${it.rank === 1 ? '🥇' : '#' + it.rank}</span><span></span><span>${it.stat}</span>`;
      row.children[1].textContent = it.name;
      box.appendChild(row);
    });
  }

  // ─── Controls: Laptop (WASD + Mouse Aim + Shift Dash) & Phone (Dual-Stick) ─
  const keys = {};
  const movePad = { x: 0, y: 0 };
  const aimPad = { x: 0, y: 0, active: false, fire: false };
  const btnFire = { down: false };
  const mouse = { x: W / 2, y: H / 2, down: false, rightDown: false, active: false };
  let dashQueued = false;

  addEventListener('keydown', (e) => {
    if (rebindingAction) {
      e.preventDefault();
      if (e.code === 'Escape') {
        rebindingAction = null;
        applySettings();
        return;
      }
      settings.keys[rebindingAction] = e.code;
      const doneName = rebindingAction.toUpperCase();
      rebindingAction = null;
      saveSettings();
      toast(`${doneName} bound to ${prettyKey(e.code)}`, 1600);
      return;
    }
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (!$('settingsModal').hidden) {
        $('settingsModal').hidden = true;
        return;
      }
      if (screen_ === 'game' && (e.code === 'Escape' || e.code === 'KeyP')) {
        $('settingsModal').hidden = false;
        return;
      }
    }
    if (document.activeElement?.tagName === 'INPUT') return;
    keys[e.code] = true;
    if (e.code === settings.keys.dash || e.code === 'ShiftRight') dashQueued = true;
    if (screen_ === 'game' && (e.code === settings.keys.fire || e.code === 'Space' || e.code.startsWith('Arrow'))) {
      e.preventDefault();
    }
  });
  addEventListener('keyup', (e) => { keys[e.code] = false; });
  addEventListener('blur', () => {
    for (const k in keys) keys[k] = false;
    mouse.down = false;
    mouse.rightDown = false;
  });

  function updateMouseWorld(e) {
    mouse.x = (e.clientX - view.ox) / view.scale;
    mouse.y = (e.clientY - view.oy) / view.scale;
    mouse.active = true;
  }

  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') updateMouseWorld(e);
  });
  canvas.addEventListener('pointerdown', (e) => {
    window.sound?.init();
    if (e.pointerType === 'mouse') {
      updateMouseWorld(e);
      if (e.button === 2) {
        mouse.rightDown = true;
        dashQueued = true;
      } else {
        mouse.down = true;
      }
    }
  });
  canvas.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'mouse') {
      if (e.button === 2) mouse.rightDown = false;
      else mouse.down = false;
    }
  });
  canvas.addEventListener('contextmenu', (e) => {
    if (screen_ === 'game') e.preventDefault();
  });

  // Left MOVE & Right AIM/ATTACK virtual joysticks (strict multi-touch safe for Android!)
  function bindStick(el, onUpdate, onEnd) {
    const knob = el.querySelector('.stick-knob');
    const maxR = 38;
    let activeId = null;
    const handle = (e) => {
      const r = el.getBoundingClientRect();
      let dx = (e.clientX - r.left - r.width / 2) / maxR;
      let dy = (e.clientY - r.top - r.height / 2) / maxR;
      const mag = Math.hypot(dx, dy);
      if (mag > 1) {
        dx /= mag;
        dy /= mag;
      }
      knob.style.transform = `translate(${dx * maxR}px, ${dy * maxR}px)`;
      onUpdate(dx, dy, Math.min(1, mag));
    };
    el.addEventListener('pointerdown', (e) => {
      if (activeId !== null) return;
      e.preventDefault();
      window.sound?.init();
      activeId = e.pointerId;
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      handle(e);
    }, { passive: false });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== activeId) return;
      e.preventDefault();
      handle(e);
    }, { passive: false });
    const end = (e) => {
      if (e.pointerId !== activeId) return;
      activeId = null;
      knob.style.transform = '';
      onEnd();
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  bindStick(
    $('moveStick'),
    (dx, dy) => { movePad.x = dx; movePad.y = dy; },
    () => { movePad.x = 0; movePad.y = 0; }
  );

  // Right AIM & FIRE Mini Militia-style joystick!
  bindStick(
    $('aimStick'),
    (dx, dy, mag) => {
      aimPad.x = dx;
      aimPad.y = dy;
      aimPad.active = mag > 0.14;
      aimPad.fire = mag > 0.44;
    },
    () => {
      aimPad.x = 0;
      aimPad.y = 0;
      aimPad.active = false;
      aimPad.fire = false;
    }
  );

  let firePtrId = null;
  $('fireBtn').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    window.sound?.init();
    firePtrId = e.pointerId;
    try { $('fireBtn').setPointerCapture(e.pointerId); } catch (_) {}
    btnFire.down = true;
    $('fireBtn').classList.add('pressed');
  }, { passive: false });
  const endFire = (e) => {
    if (firePtrId !== null && e.pointerId !== firePtrId) return;
    firePtrId = null;
    btnFire.down = false;
    $('fireBtn').classList.remove('pressed');
  };
  $('fireBtn').addEventListener('pointerup', endFire);
  $('fireBtn').addEventListener('pointercancel', endFire);
  $('fireBtn').addEventListener('contextmenu', (e) => e.preventDefault());

  $('dashBtn').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    window.sound?.init();
    dashQueued = true;
    $('dashBtn').classList.add('pressed');
    setTimeout(() => $('dashBtn').classList.remove('pressed'), 160);
  }, { passive: false });
  $('dashBtn').addEventListener('contextmenu', (e) => e.preventDefault());

  // Send inputs at 30 Hz (applies custom keybindings + aim/moving sensitivity!)
  setInterval(() => {
    if (screen_ !== 'game' || !state?.match) return;
    const rightDown = keys[settings.keys.right] || keys.ArrowRight;
    const leftDown = keys[settings.keys.left] || keys.ArrowLeft;
    const downDown = keys[settings.keys.down] || keys.ArrowDown;
    const upDown = keys[settings.keys.up] || keys.ArrowUp;

    const kx = (rightDown ? 1 : 0) - (leftDown ? 1 : 0);
    const ky = (downDown ? 1 : 0) - (upDown ? 1 : 0);
    const moveSens = Math.max(0.4, Math.min(1.8, (settings.moveSens || 100) / 100));

    let x = kx;
    let y = ky;
    if (!kx && !ky && (movePad.x || movePad.y)) {
      const m = Math.hypot(movePad.x, movePad.y);
      const scaled = Math.min(1, m * moveSens);
      x = (movePad.x / (m || 1)) * scaled;
      y = (movePad.y / (m || 1)) * scaled;
    } else if (kx || ky) {
      // Scale keyboard movement speed when sensitivity < 100% for finer control
      const keyScale = Math.min(1, moveSens);
      x = kx * keyScale;
      y = ky * keyScale;
    }

    let aim = null;
    const aimSens = Math.max(0.4, Math.min(2.0, (settings.aimSens || 100) / 100));
    if (aimPad.active) {
      aim = Math.atan2(aimPad.y, aimPad.x);
    } else if (settings.aimMode === 'mouse' && mouse.active && !isTouchDevice()) {
      const me = state.match.ships.find((s) => s.id === socket.id);
      if (me) {
        const targetAim = Math.atan2(mouse.y - me.y, mouse.x - me.x);
        if (aimSens < 0.99) {
          // Smooth turn scaling when Aim Sensitivity < 100%
          let da = targetAim - me.a;
          while (da > Math.PI) da -= Math.PI * 2;
          while (da < -Math.PI) da += Math.PI * 2;
          aim = me.a + da * aimSens;
        } else {
          aim = targetAim;
        }
      }
    }

    // Apply aim sensitivity to right-stick auto-fire threshold (higher = fires with less drag!)
    const aimMag = Math.hypot(aimPad.x, aimPad.y);
    const fireThreshold = Math.max(0.2, 0.48 / aimSens);
    const stickAutoFire = aimPad.active && aimMag >= fireThreshold;

    const f = !!keys[settings.keys.fire] || mouse.down || stickAutoFire || btnFire.down;
    const d = dashQueued;
    dashQueued = false;

    socket.emit('input', { x, y, f, d, aim });
  }, 33);

  // ─── Realistic Space Backdrop + Parallax Dust + Menu Demo Dogfight ─────────
  const bgImg = new Image();
  let bgLoaded = false;
  bgImg.onload = () => { bgLoaded = true; };
  bgImg.src = 'assets/arena-bg.jpg';

  const starsFar = Array.from({ length: 130 }, () => ({
    x: Math.random() * W,
    y: Math.random() * H,
    r: 0.6 + Math.random() * 1.4,
    a: 0.25 + Math.random() * 0.75,
    tw: Math.random() * 6.28,
  }));
  const starsNear = Array.from({ length: 42 }, () => ({
    x: Math.random() * W,
    y: Math.random() * H,
    r: 0.9 + Math.random() * 1.7,
    s: 0.08 + Math.random() * 0.22,
  }));

  // Procedural 3D-shaded asteroid texture cache
  const rockCache = new Map();
  function getAsteroidCanvas(obs) {
    const key = `${obs.r}_${obs.seed}`;
    if (rockCache.has(key)) return rockCache.get(key);
    const pad = 12;
    const size = (obs.r + pad) * 2;
    const off = document.createElement('canvas');
    off.width = size * 2;
    off.height = size * 2;
    const g = off.getContext('2d');
    g.scale(2, 2);
    const cx = size / 2;
    const cy = size / 2;

    // Seeded pseudo-random
    let sd = obs.seed;
    const pr = () => {
      sd = (sd * 16807) % 2147483647;
      return (sd - 1) / 2147483646;
    };

    const pts = [];
    const verts = 13;
    for (let i = 0; i < verts; i++) {
      const ang = (i / verts) * Math.PI * 2;
      const rad = obs.r * (0.88 + pr() * 0.2);
      pts.push([cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad]);
    }

    // Soft atmospheric rim glow
    const halo = g.createRadialGradient(cx, cy, obs.r * 0.7, cx, cy, obs.r + pad);
    halo.addColorStop(0, 'rgba(56, 178, 255, 0.22)');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = halo;
    g.beginPath();
    g.arc(cx, cy, obs.r + pad, 0, Math.PI * 2);
    g.fill();

    // Asteroid polygon path
    const trace = () => {
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
    };

    // 3D directional lighting gradient (top-left warm sunlight, bottom-right deep space shadow)
    const rockGrad = g.createRadialGradient(
      cx - obs.r * 0.35, cy - obs.r * 0.35, obs.r * 0.1,
      cx, cy, obs.r * 1.15
    );
    rockGrad.addColorStop(0, '#9ba8be');
    rockGrad.addColorStop(0.38, '#5a667c');
    rockGrad.addColorStop(0.75, '#252d40');
    rockGrad.addColorStop(1, '#0d1220');

    g.save();
    trace();
    g.fillStyle = rockGrad;
    g.fill();
    g.clip();

    // Surface craters with inner highlight/shadow
    for (let i = 0; i < 6; i++) {
      const ang = pr() * Math.PI * 2;
      const dd = pr() * obs.r * 0.62;
      const rx = cx + Math.cos(ang) * dd;
      const ry = cy + Math.sin(ang) * dd;
      const cr = 3 + pr() * (obs.r * 0.22);
      const cg = g.createRadialGradient(rx + cr * 0.25, ry + cr * 0.25, 1, rx, ry, cr);
      cg.addColorStop(0, 'rgba(10, 14, 24, 0.72)');
      cg.addColorStop(0.75, 'rgba(30, 38, 56, 0.35)');
      cg.addColorStop(1, 'rgba(180, 200, 230, 0.28)');
      g.fillStyle = cg;
      g.beginPath();
      g.arc(rx, ry, cr, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();

    // Crisp lit edge rim
    trace();
    g.lineWidth = 1.4;
    g.strokeStyle = 'rgba(155, 220, 255, 0.35)';
    g.stroke();

    rockCache.set(key, off);
    return off;
  }

  // ─── 3D-Shaded Starfighter Renderer (3 hulls + banking roll + thruster FX) ─
  function drawStarfighter(g, s, t, isMe = false, bank = 0) {
    const accent = COLORS[s.color % COLORS.length];
    const hull = s.hull || 'interceptor';
    const spd = Math.hypot(s.vx || 0, s.vy || 0);
    const thrust = Math.min(1.6, 0.45 + spd * 0.17 + (s.dash > 0 ? 0.9 : 0));

    g.save();
    g.translate(s.x, s.y);

    // Subtle grounded 3D drop shadow offset from sunlight
    g.save();
    g.translate(5, 7);
    g.rotate(s.a);
    g.fillStyle = 'rgba(0, 0, 0, 0.32)';
    g.beginPath();
    g.ellipse(-1, 0, 19, 13, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();

    g.rotate(s.a);
    // Simulate 3D banking roll scale slightly perpendicular to flight axis
    const scaleY = 1 - Math.min(0.24, Math.abs(bank) * 0.18);
    g.scale(1, scaleY);

    // Afterburner thruster cones
    g.save();
    g.globalCompositeOperation = 'lighter';
    const flicker = 0.85 + Math.sin(t * 0.055 + s.color) * 0.18;
    const coneLen = (15 + thrust * 18) * flicker;
    const flameColor = s.dash > 0 ? '#ffe26b' : s.fast > 0 ? '#ff4fa3' : '#38b8ff';
    const drawPlume = (ey, w) => {
      const grad = g.createLinearGradient(-12, ey, -12 - coneLen, ey);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.25, flameColor);
      grad.addColorStop(1, 'rgba(0, 120, 255, 0)');
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(-12, ey - w);
      g.lineTo(-12 - coneLen, ey);
      g.lineTo(-12, ey + w);
      g.closePath();
      g.fill();
    };
    if (hull === 'striker') {
      drawPlume(-7, 3.6);
      drawPlume(7, 3.6);
    } else if (hull === 'vanguard') {
      drawPlume(-5, 3);
      drawPlume(0, 4);
      drawPlume(5, 3);
    } else {
      drawPlume(0, 4.6);
    }
    g.restore();

    // 3D metallic hull gradient (specular top lit)
    const metal = g.createLinearGradient(0, -16, 0, 16);
    metal.addColorStop(0, '#f2f7ff');
    metal.addColorStop(0.32, '#b0bed4');
    metal.addColorStop(0.65, '#4c5973');
    metal.addColorStop(1, '#1d2438');

    const poly = (pts, fill, stroke = '#0b1020') => {
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      g.fillStyle = fill;
      g.fill();
      g.strokeStyle = stroke;
      g.lineWidth = 1;
      g.stroke();
    };

    if (hull === 'striker') {
      // Twin-boom aggressive heavy fighter
      poly([[8, -4], [-10, -19], [-16, -16], [-11, -5]], metal);
      poly([[8, 4], [-10, 19], [-16, 16], [-11, 5]], metal);
      poly([[22, 0], [10, -6], [-13, -10], [-16, -4], [-16, 4], [-13, 10], [10, 6]], metal);
      poly([[15, -6], [-10, -16], [-12, -13], [4, -4]], accent);
      poly([[15, 6], [-10, 16], [-12, 13], [4, 4]], accent);
      // Forward twin barrels
      g.fillStyle = '#d4e2f8';
      g.fillRect(10, -7, 10, 2.2);
      g.fillRect(10, 4.8, 10, 2.2);
    } else if (hull === 'vanguard') {
      // Wide corvette armored hull
      poly([[10, -7], [-6, -20], [-15, -14], [-15, 14], [-6, 20], [10, 7]], metal);
      poly([[24, 0], [11, -8], [-12, -9], [-15, 0], [-12, 9], [11, 8]], metal);
      poly([[8, -8], [-8, -14], [-11, -8], [2, -5]], accent);
      poly([[8, 8], [-8, 14], [-11, 8], [2, 5]], accent);
    } else {
      // Classic sleek Interceptor delta
      poly([[6, -4], [-10, -18], [-16, -13], [-10, -4]], metal);
      poly([[6, 4], [-10, 18], [-16, 13], [-10, 4]], metal);
      poly([[24, 0], [8, -5.5], [-11, -7.5], [-15, -3], [-15, 3], [-11, 7.5], [8, 5.5]], metal);
      poly([[2, -5.5], [-12, -15], [-14, -12], [-4, -4]], accent);
      poly([[2, 5.5], [-12, 15], [-14, 12], [-4, 4]], accent);
    }

    // Glowing cockpit canopy with specular glint
    const canopy = g.createRadialGradient(7, -1.5, 0.5, 5, 0, 8);
    canopy.addColorStop(0, '#e8fcff');
    canopy.addColorStop(0.45, '#46d8ff');
    canopy.addColorStop(1, '#09345a');
    poly([[14, 0], [6, -3.4], [-1, 0], [6, 3.4]], canopy, '#0b2238');

    // Wingtip navigation beacons
    g.fillStyle = accent;
    g.fillRect(-15, hull === 'vanguard' ? -15 : -17, 5, 2.5);
    g.fillRect(-15, hull === 'vanguard' ? 12.5 : 14.5, 5, 2.5);

    // Subtle player ring highlight
    if (isMe) {
      g.strokeStyle = 'rgba(255, 210, 74, 0.45)';
      g.lineWidth = 1.4;
      g.beginPath();
      g.arc(0, 0, 26, 0, Math.PI * 2);
      g.stroke();
    }

    g.restore();

    // Energy shield dome
    if (s.shield > 0) {
      g.save();
      const pulse = 0.8 + Math.sin(t * 0.012) * 0.2;
      const sg = g.createRadialGradient(s.x - 6, s.y - 6, 4, s.x, s.y, 29);
      sg.addColorStop(0, 'rgba(200, 250, 255, 0.08)');
      sg.addColorStop(0.7, 'rgba(56, 232, 255, 0.22)');
      sg.addColorStop(1, `rgba(56, 232, 255, ${0.65 * pulse})`);
      g.fillStyle = sg;
      g.strokeStyle = `rgba(120, 240, 255, ${0.8 * pulse})`;
      g.lineWidth = 1.8;
      g.beginPath();
      g.arc(s.x, s.y, 27, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.restore();
    }
  }

  // Hangar 3D Rotating Preview
  function drawHangarPreview(t) {
    if (screen_ !== 'menu') return;
    const w = previewCanvas.width;
    const h = previewCanvas.height;
    pctx.clearRect(0, 0, w, h);

    // Holographic scanline grid floor
    pctx.save();
    pctx.strokeStyle = 'rgba(56, 232, 255, 0.14)';
    pctx.lineWidth = 1;
    for (let x = 20; x < w; x += 28) {
      pctx.beginPath();
      pctx.moveTo(x, h * 0.72);
      pctx.lineTo(w / 2 + (x - w / 2) * 1.4, h);
      pctx.stroke();
    }
    pctx.restore();

    const angle = Math.sin(t * 0.0012) * 0.48 - 0.1;
    const bob = Math.sin(t * 0.003) * 6;
    pctx.save();
    pctx.translate(w / 2, h / 2 - 4 + bob);
    pctx.scale(2.15, 2.15);
    drawStarfighter(
      pctx,
      {
        x: 0,
        y: 0,
        vx: 3.5,
        vy: 0,
        a: angle,
        hull: settings.hull,
        color: settings.color,
        shield: 0,
        dash: 0,
        fast: 0,
      },
      t,
      false,
      Math.cos(t * 0.0012) * 0.7
    );
    pctx.restore();
  }

  // Mini Militia-style circular Radar renderer
  function drawRadar(m, t) {
    if (!settings.radar || !m) return;
    const w = radarCanvas.width;
    const h = radarCanvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const rad = w / 2 - 3;

    rctx.clearRect(0, 0, w, h);
    rctx.save();

    // Circular radar background
    const bg = rctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    bg.addColorStop(0, 'rgba(10, 48, 62, 0.78)');
    bg.addColorStop(1, 'rgba(4, 14, 26, 0.88)');
    rctx.fillStyle = bg;
    rctx.beginPath();
    rctx.arc(cx, cy, rad, 0, Math.PI * 2);
    rctx.fill();
    rctx.clip();

    // Concentric range rings & crosshairs
    rctx.strokeStyle = 'rgba(56, 232, 255, 0.2)';
    rctx.lineWidth = 1;
    [rad * 0.35, rad * 0.68].forEach((rr) => {
      rctx.beginPath();
      rctx.arc(cx, cy, rr, 0, Math.PI * 2);
      rctx.stroke();
    });
    rctx.beginPath();
    rctx.moveTo(cx, 0); rctx.lineTo(cx, h);
    rctx.moveTo(0, cy); rctx.lineTo(w, cy);
    rctx.stroke();

    // Rotating sweep wedge
    const sweep = (t * 0.0028) % (Math.PI * 2);
    rctx.fillStyle = 'rgba(88, 255, 138, 0.16)';
    rctx.beginPath();
    rctx.moveTo(cx, cy);
    rctx.arc(cx, cy, rad, sweep - 0.5, sweep);
    rctx.closePath();
    rctx.fill();

    // Map world positions into radar circle
    const toR = (wx, wy) => [
      cx + ((wx - W / 2) / (W / 2)) * (rad * 0.82),
      cy + ((wy - H / 2) / (H / 2)) * (rad * 0.62),
    ];

    // Obstacles
    rctx.fillStyle = 'rgba(140, 170, 210, 0.45)';
    for (const o of m.obstacles || []) {
      const [rx, ry] = toR(o.x, o.y);
      rctx.beginPath();
      rctx.arc(rx, ry, Math.max(2, o.r * 0.1), 0, Math.PI * 2);
      rctx.fill();
    }

    // Pickups
    for (const it of m.items || []) {
      const [rx, ry] = toR(it.x, it.y);
      rctx.fillStyle = PICKUP_META[it.t]?.color || '#fff';
      rctx.fillRect(rx - 1.5, ry - 1.5, 3, 3);
    }

    // Ships
    for (const s of m.ships || []) {
      if (s.hp <= 0) continue;
      const [rx, ry] = toR(s.x, s.y);
      const isMe = s.id === socket.id;
      rctx.fillStyle = isMe ? '#ffd24a' : '#ff4d5a';
      rctx.beginPath();
      rctx.arc(rx, ry, isMe ? 3.8 : 2.9, 0, Math.PI * 2);
      rctx.fill();
    }
    rctx.restore();

    // Outer metallic ring
    rctx.strokeStyle = 'rgba(56, 232, 255, 0.55)';
    rctx.lineWidth = 2;
    rctx.beginPath();
    rctx.arc(cx, cy, rad, 0, Math.PI * 2);
    rctx.stroke();
  }

  // Background ambient demo fighters on Menu screen
  const demoShips = [
    { x: 180, y: 150, vx: 1.5, vy: 0.4, a: 0.2, hull: 'interceptor', color: 0 },
    { x: 780, y: 390, vx: -1.4, vy: -0.5, a: 3.3, hull: 'striker', color: 1 },
    { x: 720, y: 140, vx: -1.2, vy: 0.8, a: 2.6, hull: 'vanguard', color: 3 },
  ];

  // ─── Main Render Loop (60–144 FPS) ─────────────────────────────────────────
  let fpsCount = 0;
  let fpsLast = performance.now();
  let lastFrame = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;

    if (hitStop > 0) {
      hitStop -= dt;
      return;
    }

    // FPS counter
    fpsCount++;
    if (now - fpsLast >= 500) {
      if (settings.fps) {
        $('fpsPill').textContent = `${Math.round((fpsCount * 1000) / (now - fpsLast))} FPS`;
      }
      fpsCount = 0;
      fpsLast = now;
    }

    const { dpr, vw, vh, scale, ox, oy } = view;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Fill letterbox with deep cosmic void
    ctx.fillStyle = '#030612';
    ctx.fillRect(0, 0, vw, vh);

    // Draw realistic generated deep-space arena background (cover-fitted)
    if (bgLoaded) {
      const imgRatio = bgImg.width / bgImg.height;
      const scrRatio = vw / vh;
      let dw, dh, dx, dy;
      if (scrRatio > imgRatio) {
        dw = vw;
        dh = vw / imgRatio;
        dx = 0;
        dy = (vh - dh) / 2;
      } else {
        dh = vh;
        dw = vh * imgRatio;
        dx = (vw - dw) / 2;
        dy = 0;
      }
      ctx.globalAlpha = screen_ === 'game' ? 0.88 : 0.52;
      ctx.drawImage(bgImg, dx, dy, dw, dh);
      ctx.globalAlpha = 1;
    }

    // Apply camera world transform + screen shake
    const sx = shakeAmp > 0.2 ? (Math.random() - 0.5) * shakeAmp * 2 : 0;
    const sy = shakeAmp > 0.2 ? (Math.random() - 0.5) * shakeAmp * 2 : 0;
    shakeAmp *= 0.86;

    ctx.save();
    ctx.translate(ox + sx, oy + sy);
    ctx.scale(scale, scale);

    // Twinkling parallax starfield
    for (const st of starsFar) {
      const tw = 0.55 + Math.sin(now * 0.002 + st.tw) * 0.45;
      ctx.fillStyle = `rgba(215, 232, 255, ${st.a * tw})`;
      ctx.fillRect(st.x, st.y, st.r, st.r);
    }
    for (const st of starsNear) {
      st.x -= st.s;
      if (st.x < 0) st.x = W;
      ctx.fillStyle = 'rgba(190, 235, 255, 0.45)';
      ctx.fillRect(st.x, st.y, st.r, st.r);
    }

    const m = state?.match;
    if (!m) {
      // Subtle animated ships drifting in background on menu/lobby
      for (const ds of demoShips) {
        ds.x += ds.vx;
        ds.y += ds.vy + Math.sin(now * 0.001 + ds.color) * 0.35;
        if (ds.x < -40) ds.x = W + 40;
        if (ds.x > W + 40) ds.x = -40;
        if (ds.y < -40) ds.y = H + 40;
        if (ds.y > H + 40) ds.y = -40;
        ds.a = Math.atan2(ds.vy, ds.vx);
        drawStarfighter(ctx, ds, now, false, 0.15);
      }
      ctx.restore();
      drawHangarPreview(now);
      return;
    }

    // Glowing holographic arena perimeter frame
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 232, 255, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, W - 2, H - 2);
    ctx.strokeStyle = 'rgba(56, 232, 255, 0.14)';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, W - 8, H - 8);
    // Subtle corner brackets
    ctx.strokeStyle = 'rgba(255, 210, 74, 0.55)';
    ctx.lineWidth = 2.5;
    const cLen = 28;
    [[0,0,1,1],[W,0,-1,1],[0,H,1,-1],[W,H,-1,-1]].forEach(([cx,cy,dx,dy]) => {
      ctx.beginPath();
      ctx.moveTo(cx + dx * cLen, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + dy * cLen);
      ctx.stroke();
    });
    ctx.restore();

    // 3D-lit Asteroid Cover Obstacles
    for (const o of m.obstacles || []) {
      const tex = getAsteroidCanvas(o);
      const drawSize = tex.width / 2;
      ctx.drawImage(tex, o.x - drawSize / 2, o.y - drawSize / 2, drawSize, drawSize);
    }

    // Pickups (floating glowing holographic pods)
    for (const it of m.items || []) {
      const pm = PICKUP_META[it.t] || { color: '#fff', label: '?' };
      const bob = Math.sin(now * 0.005 + it.id) * 4;
      const y = it.y + bob;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const glow = ctx.createRadialGradient(it.x, y, 2, it.x, y, 26);
      glow.addColorStop(0, '#ffffff');
      glow.addColorStop(0.32, pm.color);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(it.x, y, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = pm.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(it.x, y, 14, now * 0.003, now * 0.003 + Math.PI * 1.4);
      ctx.stroke();
      ctx.fillStyle = 'rgba(6, 12, 26, 0.85)';
      ctx.beginPath();
      ctx.arc(it.x, y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 12px Orbitron, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pm.label, it.x, y + 0.5);
      ctx.restore();
    }

    // Interpolation factor between previous & current server tick
    const alpha = Math.min(1, (now - lastStateTime) / 33.3);

    // Draw Mini Militia Laser Sight line for local player!
    const myShipRaw = m.ships.find((s) => s.id === socket.id);
    if (myShipRaw && myShipRaw.hp > 0) {
      const ps = prevShips.get(myShipRaw.id);
      const mx = ps ? ps.x + (myShipRaw.x - ps.x) * alpha : myShipRaw.x;
      const my = ps ? ps.y + (myShipRaw.y - ps.y) * alpha : myShipRaw.y;
      ctx.save();
      const lg = ctx.createLinearGradient(
        mx, my,
        mx + Math.cos(myShipRaw.a) * 230,
        my + Math.sin(myShipRaw.a) * 230
      );
      lg.addColorStop(0, 'rgba(255, 80, 110, 0.42)');
      lg.addColorStop(1, 'rgba(255, 80, 110, 0)');
      ctx.strokeStyle = lg;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(mx + Math.cos(myShipRaw.a) * 22, my + Math.sin(myShipRaw.a) * 22);
      ctx.lineTo(mx + Math.cos(myShipRaw.a) * 230, my + Math.sin(myShipRaw.a) * 230);
      ctx.stroke();
      ctx.restore();
    }

    // Projectiles (elongated plasma bolts + smoking rockets)
    for (const q of m.shots || []) {
      const ang = q.a || 0;
      ctx.save();
      ctx.translate(q.x, q.y);
      ctx.rotate(ang);
      if (q.g === 'rocket') {
        if (Math.random() < 0.75) {
          addSmoke(q.x - Math.cos(ang) * 8, q.y - Math.sin(ang) * 8, 4.5 + Math.random() * 2.5);
        }
        ctx.fillStyle = '#dde5f2';
        ctx.fillRect(-7, -3.2, 13, 6.4);
        ctx.fillStyle = '#ff4d5a';
        ctx.beginPath();
        ctx.moveTo(6, -3.5);
        ctx.lineTo(12, 0);
        ctx.lineTo(6, 3.5);
        ctx.closePath();
        ctx.fill();
        ctx.globalCompositeOperation = 'lighter';
        const fg = ctx.createRadialGradient(-9, 0, 1, -9, 0, 12);
        fg.addColorStop(0, '#fff');
        fg.addColorStop(0.4, '#ff8a3d');
        fg.addColorStop(1, 'rgba(255, 80, 0, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(-9, 0, 12, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const col = q.g === 'spread' ? '#ffd24a' : '#ff4458';
        ctx.globalCompositeOperation = 'lighter';
        const len = q.g === 'spread' ? 14 : 20;
        const th = q.g === 'spread' ? 4 : 3.2;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.ellipse(0, 0, len * 0.7, th * 1.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.ellipse(2, 0, len * 0.42, th * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Railgun instant piercing beams
    beams = beams.filter((b) => {
      b.life -= 0.075;
      if (b.life <= 0) return false;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = b.life;
      ctx.strokeStyle = b.color || '#b27cff';
      ctx.lineWidth = 10 * b.life;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 3.2 * b.life;
      ctx.stroke();
      ctx.restore();
      return true;
    });

    // Ships (interpolated smoothly)
    for (const s of m.ships || []) {
      if (s.hp <= 0) continue;
      if (s.invuln > 0 && Math.floor(now / 80) % 2 === 0) continue;

      const ps = prevShips.get(s.id);
      const sxPos = ps ? ps.x + (s.x - ps.x) * alpha : s.x;
      const syPos = ps ? ps.y + (s.y - ps.y) * alpha : s.y;
      let bank = 0;
      if (ps) {
        let da = s.a - ps.a;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        bank = da * 6;
      }

      if (s.dash > 0) {
        addBurst(sxPos - Math.cos(s.a) * 14, syPos - Math.sin(s.a) * 14, 1, '#38e8ff', 1.4, 3.2, 0.9, 0.05);
      }

      drawStarfighter(
        ctx,
        { ...s, x: sxPos, y: syPos },
        now,
        s.id === socket.id,
        bank
      );

      // Callsign + crisp HP bar
      ctx.save();
      ctx.font = 'bold 11px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillText(s.name, sxPos + 1, syPos - 26);
      ctx.fillStyle = s.id === socket.id ? '#ffd24a' : '#eef6ff';
      ctx.fillText(s.name, sxPos, syPos - 27);

      const bw = 42;
      ctx.fillStyle = 'rgba(10, 14, 24, 0.8)';
      ctx.fillRect(sxPos - bw / 2 - 1, syPos + 24, bw + 2, 6);
      const pct = Math.max(0, s.hp / s.maxHp);
      ctx.fillStyle = pct > 0.5 ? '#58ff8a' : pct > 0.25 ? '#ffd24a' : '#ff4d5a';
      ctx.fillRect(sxPos - bw / 2, syPos + 25, bw * pct, 4);
      ctx.restore();
    }

    // Shockwaves
    shockwaves = shockwaves.filter((sw) => {
      sw.life -= 0.055;
      sw.r += (sw.maxR - sw.r) * 0.22;
      if (sw.life <= 0) return false;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = sw.life * 0.85;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 4 * sw.life;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return true;
    });

    // Particles (smoke + sparks + explosions)
    particles = particles.filter((p) => {
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= p.drag;
      p.vy *= p.drag;
      p.life -= p.decay;
      if (p.life <= 0) return false;
      ctx.save();
      ctx.globalAlpha = p.life * (p.smoke ? 0.42 : 0.95);
      if (!p.smoke) ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (p.smoke ? 1.5 - p.life * 0.5 : p.life), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return true;
    });

    // Floating Damage Numbers
    floaters = floaters.filter((fl) => {
      fl.y += fl.vy;
      fl.life -= 0.025;
      if (fl.life <= 0) return false;
      ctx.save();
      ctx.globalAlpha = fl.life;
      ctx.font = `bold ${fl.size}px Orbitron, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#000';
      ctx.fillText(fl.text, fl.x + 1, fl.y + 1);
      ctx.fillStyle = fl.color;
      ctx.fillText(fl.text, fl.x, fl.y);
      ctx.restore();
      return true;
    });

    // Crisp custom crosshair reticle on laptop mouse aim
    if (settings.aimMode === 'mouse' && mouse.active && !isTouchDevice()) {
      ctx.save();
      ctx.translate(mouse.x, mouse.y);
      ctx.strokeStyle = mouse.down ? '#ff4d5a' : '#38e8ff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, mouse.down ? 10 : 12, 0, Math.PI * 2);
      ctx.moveTo(-16, 0); ctx.lineTo(-7, 0);
      ctx.moveTo(7, 0); ctx.lineTo(16, 0);
      ctx.moveTo(0, -16); ctx.lineTo(0, -7);
      ctx.moveTo(0, 7); ctx.lineTo(0, 16);
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(0, 0, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();

    // Subtle kill impact screen flash
    if (flashAlpha > 0.01) {
      ctx.fillStyle = `rgba(255, 220, 120, ${flashAlpha})`;
      ctx.fillRect(0, 0, vw, vh);
      flashAlpha *= 0.82;
    }

    drawRadar(m, now);
    if (killFeed.length && Math.random() < 0.05) renderKillFeed();
  }

  // Boot!
  initHangar();
  applySettings();
  resize();
  fetchServerInfo();
  requestAnimationFrame(frame);
})();
