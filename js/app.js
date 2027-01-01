(function () {
  'use strict';

  const { DEFAULT_CHIP_DEFS, PRESET_AVATARS, loadProfile, saveProfile, loadHistory, appendHistory } =
    window.POPStorage;

  const CHIP_COLORS = DEFAULT_CHIP_DEFS.map((d) => d.color); // black, white, blue, green, red, purple
  const audio = new window.ChipAudio();

  const state = {
    screen: 'screen-home',
    role: 'host', // 'host' | 'client'
    profile: loadProfile(),
    roomCode: [],
    joinInput: [],
    roomExists: false,
    chipDefs: DEFAULT_CHIP_DEFS.map((d) => ({ ...d })),
    startingCounts: { black: 10, white: 10, blue: 2, green: 5, red: 1, purple: 1 },
    players: [],
    transfers: [],
    selectedTargetId: null,
    dragColor: null,
    localId: 'p_' + Math.random().toString(36).slice(2, 8)
  };

  const sync = new window.RoomSync(handleSyncMessage);

  function $(id) {
    return document.getElementById(id);
  }

  function showScreen(id) {
    state.screen = id;
    document.querySelectorAll('.screen').forEach((el) => {
      el.classList.toggle('active', el.id === id);
    });
    $('btn-settings-open').classList.toggle('hidden', id !== 'screen-manager');
    const showBadge = state.roomCode.length === 6 && id !== 'screen-home';
    $('room-badge').classList.toggle('hidden', !showBadge);
    if (showBadge) {
      $('room-badge').textContent = 'Room: ' + state.roomCode.map((c) => c.toUpperCase()).join('·');
    }
  }

  function createChipEl(color, text) {
    const div = document.createElement('div');
    div.className = 'poker-chip';
    div.dataset.color = color;
    if (text) div.textContent = text;
    return div;
  }

  function renderAvatar(el, avatar) {
    if (typeof avatar === 'string' && avatar.startsWith('data:image')) {
      el.innerHTML = `<img src="${avatar}" alt="" class="seat-avatar" />`;
    } else {
      el.textContent = avatar || '🦆';
    }
  }

  function generateCode() {
    return Array.from({ length: 6 }, () =>
      CHIP_COLORS[Math.floor(Math.random() * CHIP_COLORS.length)]
    );
  }

  function ensureLocalPlayer() {
    const existing = state.players.find((p) => p.id === state.localId);
    if (existing) {
      existing.name = state.profile.name;
      existing.avatar = state.profile.avatar;
      return existing;
    }
    const chips = {};
    CHIP_COLORS.forEach((c) => {
      chips[c] = state.startingCounts[c] || 0;
    });
    const player = {
      id: state.localId,
      name: state.profile.name,
      avatar: state.profile.avatar,
      chips
    };
    state.players.push(player);
    return player;
  }

  function broadcastState() {
    sync.send({
      type: 'ROOM_STATE',
      roomCode: state.roomCode,
      chipDefs: state.chipDefs,
      startingCounts: state.startingCounts,
      players: state.players,
      transfers: state.transfers
    });
  }

  function handleSyncMessage(msg) {
    if (!msg) return;
    if (msg.type === 'PING_ROOM' && state.role === 'host' && state.roomCode.length === 6) {
      sync.send({ type: 'ROOM_ALIVE', roomCode: state.roomCode, hostName: state.profile.name });
    } else if (msg.type === 'JOIN_REQUEST' && state.role === 'host') {
      if (!state.players.some((p) => p.id === msg.player.id)) {
        const chips = {};
        CHIP_COLORS.forEach((c) => { chips[c] = state.startingCounts[c] || 0; });
        state.players.push({ ...msg.player, chips });
        renderHostSession();
        broadcastState();
      }
    } else if (msg.type === 'ROOM_STATE' && state.role === 'client') {
      state.chipDefs = msg.chipDefs;
      state.startingCounts = msg.startingCounts;
      state.players = msg.players;
      state.transfers = msg.transfers || [];
      if (state.screen === 'screen-currency') renderCurrencyEditor();
      if (state.screen === 'screen-manager') renderManager();
    } else if (msg.type === 'SESSION_ENDED') {
      renderSummary();
      showScreen('screen-summary');
    }
  }

  /* Customise */
  function initCustomisePresets() {
    const row = $('preset-avatars');
    row.innerHTML = '';
    PRESET_AVATARS.forEach((emoji) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-btn';
      btn.textContent = emoji;
      btn.addEventListener('click', () => {
        state.profile.avatar = emoji;
        updateCustomPreview();
      });
      row.appendChild(btn);
    });
  }

  function updateCustomPreview() {
    const preview = $('custom-avatar-preview');
    if (state.profile.avatar.startsWith('data:image')) {
      preview.src = state.profile.avatar;
    } else {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="120" height="120" fill="#195c38"/><text x="50%" y="58%" dominant-baseline="middle" text-anchor="middle" font-size="64">${state.profile.avatar}</text></svg>`;
      preview.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }
  }

  /* Host Session */
  function renderHostSession() {
    $('host-joined-count').textContent = `${state.players.length} JOINED`;
    const codeEl = $('host-code-chips');
    codeEl.innerHTML = '';
    state.roomCode.forEach((c) => codeEl.appendChild(createChipEl(c)));

    const listEl = $('host-player-list');
    listEl.innerHTML = '';
    state.players.forEach((p) => {
      const li = document.createElement('li');
      li.className = 'list-card';
      li.textContent = `${p.avatar} ${p.name}`;
      listEl.appendChild(li);
    });
  }

  /* Join Session */
  function renderJoinSession() {
    const slots = $('join-code-slots');
    slots.innerHTML = '';
    for (let i = 0; i < 6; i++) {
      const color = state.joinInput[i];
      slots.appendChild(color ? createChipEl(color) : createChipEl('white', '?'));
    }

    const keypad = $('join-chip-keypad');
    keypad.innerHTML = '';
    CHIP_COLORS.forEach((c) => {
      const btn = createChipEl(c, c[0].toUpperCase());
      btn.style.cursor = 'pointer';
      btn.setAttribute('aria-label', `${c} chip`);
      btn.addEventListener('click', () => {
        if (state.joinInput.length >= 6) return;
        state.joinInput.push(c);
        audio.playChipClick(1.1);
        checkJoinRoom();
        renderJoinSession();
      });
      keypad.appendChild(btn);
    });
  }

  function checkJoinRoom() {
    const status = $('join-room-status');
    const submit = $('btn-join-submit');
    if (state.joinInput.length < 6) {
      status.textContent = 'Enter 6 chips to check room';
      status.className = 'room-status';
      submit.disabled = true;
      return;
    }
    const key = state.joinInput.join('-');
    sync.connect(key);
    sync.send({ type: 'PING_ROOM' });
    const activeHostKey = sessionStorage.getItem('pop_active_host_room');
    state.roomExists = activeHostKey === key;
    if (state.roomExists) {
      status.textContent = 'Room exists — ready to join';
      status.className = 'room-status ok';
      submit.disabled = false;
    } else {
      status.textContent = 'Room does not exist';
      status.className = 'room-status err';
      submit.disabled = true;
    }
  }

  /* Currency Editor */
  function sortedChipDefs() {
    return [...state.chipDefs].sort((a, b) => a.value - b.value);
  }

  function renderCurrencyEditor() {
    const grid = $('currency-editor-list');
    grid.innerHTML = '';
    const isHost = state.role === 'host';

    state.chipDefs.forEach((def) => {
      const card = document.createElement('div');
      card.className = 'currency-card';
      card.appendChild(createChipEl(def.color));

      const valInput = document.createElement('input');
      valInput.type = 'number';
      valInput.step = '0.5';
      valInput.min = '0';
      valInput.value = def.value;
      valInput.disabled = !isHost;
      valInput.addEventListener('change', () => {
        def.value = Math.max(0, parseFloat(valInput.value) || 0);
        broadcastState();
      });

      const amtInput = document.createElement('input');
      amtInput.type = 'number';
      amtInput.min = '0';
      amtInput.value = state.startingCounts[def.color] ?? 0;
      amtInput.disabled = !isHost;
      amtInput.addEventListener('change', () => {
        const count = Math.max(0, parseInt(amtInput.value, 10) || 0);
        state.startingCounts[def.color] = count;
        state.players.forEach((p) => { p.chips[def.color] = count; });
        broadcastState();
      });

      card.appendChild(valInput);
      card.appendChild(amtInput);
      grid.appendChild(card);
    });
  }

  /* Arrange Players */
  function renderArrangePlayers() {
    const list = $('arrange-list');
    list.innerHTML = '';
    state.players.forEach((p, idx) => {
      const li = document.createElement('li');
      li.className = 'list-card';
      const label = document.createElement('span');
      label.textContent = `${idx + 1}. ${p.avatar} ${p.name}`;

      const controls = document.createElement('div');
      const up = document.createElement('button');
      up.type = 'button';
      up.className = 'btn-felt small';
      up.textContent = '↑';
      up.disabled = idx === 0;
      up.addEventListener('click', () => {
        [state.players[idx - 1], state.players[idx]] = [state.players[idx], state.players[idx - 1]];
        renderArrangePlayers();
        broadcastState();
      });

      const down = document.createElement('button');
      down.type = 'button';
      down.className = 'btn-felt small';
      down.textContent = '↓';
      down.disabled = idx === state.players.length - 1;
      down.addEventListener('click', () => {
        [state.players[idx], state.players[idx + 1]] = [state.players[idx + 1], state.players[idx]];
        renderArrangePlayers();
        broadcastState();
      });

      controls.append(up, down);
      li.append(label, controls);
      list.appendChild(li);
    });
  }

  /* Currency Manager */
  function playerTotalValue(player) {
    return state.chipDefs.reduce(
      (sum, def) => sum + (player.chips[def.color] || 0) * def.value,
      0
    );
  }

  function transferChip(fromId, toId, color) {
    const from = state.players.find((p) => p.id === fromId);
    const to = state.players.find((p) => p.id === toId);
    const def = state.chipDefs.find((d) => d.color === color);
    if (!from || !to || !def || (from.chips[color] || 0) <= 0) return;

    from.chips[color] -= 1;
    to.chips[color] = (to.chips[color] || 0) + 1;
    state.transfers.push({ fromId, toId, color, value: def.value });
    audio.playChipClick(1 + def.value * 0.02);
    $('transfer-toast').textContent = `Passed RM ${def.value.toFixed(2)} to ${to.name}`;
    broadcastState();
    renderManager();
  }

  function renderManager() {
    const me = ensureLocalPlayer();
    $('my-total-value').textContent = `RM ${playerTotalValue(me).toFixed(2)}`;

    const stage = $('semicircle-seats');
    stage.innerHTML = '';
    const others = state.players.filter((p) => p.id !== me.id);
    if (!others.some((p) => p.id === state.selectedTargetId)) {
      state.selectedTargetId = others[0] ? others[0].id : null;
    }

    others.forEach((p) => {
      const seat = document.createElement('div');
      seat.className = 'seat-target';
      if (p.id === state.selectedTargetId) seat.classList.add('drag-over');
      seat.dataset.playerId = p.id;

      const avatar = document.createElement('div');
      avatar.className = 'seat-avatar';
      renderAvatar(avatar, p.avatar);

      const name = document.createElement('div');
      name.className = 'seat-name';
      name.textContent = p.name;

      seat.addEventListener('click', () => {
        state.selectedTargetId = p.id;
        $('transfer-toast').textContent = `Selected ${p.name} — tap or drag a chip`;
        renderManager();
      });

      seat.addEventListener('dragover', (e) => {
        e.preventDefault();
        seat.classList.add('drag-over');
      });
      seat.addEventListener('dragleave', () => seat.classList.remove('drag-over'));
      seat.addEventListener('drop', (e) => {
        e.preventDefault();
        seat.classList.remove('drag-over');
        const color = e.dataTransfer.getData('text/plain') || state.dragColor;
        if (color) transferChip(me.id, p.id, color);
      });

      seat.append(avatar, name);
      stage.appendChild(seat);
    });

    const rack = $('manager-chip-rack');
    rack.innerHTML = '';
    sortedChipDefs().forEach((def) => {
      const count = me.chips[def.color] || 0;
      const visibleCount = Math.min(10, count);

      const slot = document.createElement('div');
      slot.className = 'rack-slot';

      const stack = document.createElement('div');
      stack.className = 'rack-stack';
      for (let i = 0; i < visibleCount; i++) {
        const chip = createChipEl(def.color);
        chip.style.setProperty('--i', i);
        chip.draggable = true;
        chip.addEventListener('dragstart', (e) => {
          state.dragColor = def.color;
          e.dataTransfer.setData('text/plain', def.color);
        });
        chip.addEventListener('click', () => {
          if (state.selectedTargetId) transferChip(me.id, state.selectedTargetId, def.color);
        });
        stack.appendChild(chip);
      }

      const valLabel = document.createElement('span');
      valLabel.textContent = `RM ${def.value.toFixed(2)}`;
      const cntLabel = document.createElement('strong');
      cntLabel.textContent = `×${count}`;

      slot.append(stack, valLabel, cntLabel);
      rack.appendChild(slot);
    });
  }

  /* Summary & History */
  function computeNetBalancesFor(viewerId) {
    const net = {};
    state.players.forEach((p) => { net[p.id] = 0; });
    state.transfers.forEach((t) => {
      if (t.toId === viewerId) net[t.fromId] = (net[t.fromId] || 0) + t.value;
      if (t.fromId === viewerId) net[t.toId] = (net[t.toId] || 0) - t.value;
    });
    return net;
  }

  function renderSummary() {
    const me = ensureLocalPlayer();
    const balances = computeNetBalancesFor(me.id);
    const grid = $('summary-grid');
    grid.innerHTML = '';

    state.players
      .filter((p) => p.id !== me.id)
      .forEach((p) => {
        const amt = balances[p.id] || 0;
        const tile = document.createElement('div');
        tile.className = 'summary-tile';

        const av = document.createElement('div');
        av.className = 'seat-avatar';
        renderAvatar(av, p.avatar);

        const nm = document.createElement('strong');
        nm.textContent = p.name;

        const val = document.createElement('span');
        val.className = amt >= 0 ? 'owed-pos' : 'owed-neg';
        val.textContent = `${amt >= 0 ? '+' : '-'}RM ${Math.abs(amt).toFixed(2)}`;

        tile.append(av, nm, val);
        grid.appendChild(tile);
      });
  }

  function renderHistory() {
    const list = $('history-list');
    const detail = $('history-detail');
    detail.classList.add('hidden');
    list.innerHTML = '';

    const entries = loadHistory();
    if (!entries.length) {
      const li = document.createElement('li');
      li.className = 'list-card';
      li.textContent = 'No completed sessions yet.';
      list.appendChild(li);
      return;
    }

    entries.forEach((entry) => {
      const li = document.createElement('li');
      li.className = 'list-card';
      li.style.cursor = 'pointer';
      li.textContent = `${entry.hostName}'s session · ${entry.endedAt}`;
      li.addEventListener('click', () => {
        detail.classList.remove('hidden');
        detail.innerHTML =
          `<strong>${entry.hostName}'s session</strong><div>Ended: ${entry.endedAt}</div>` +
          entry.balances
            .map((b) => `<div>${b.name}: ${b.amount >= 0 ? '+' : '-'}RM ${Math.abs(b.amount).toFixed(2)}</div>`)
            .join('');
      });
      list.appendChild(li);
    });
  }

  function bindEvents() {
    $('brand-home').addEventListener('click', () => showScreen('screen-home'));
    $('btn-play').addEventListener('click', () => showScreen('screen-connect'));
    $('btn-customise').addEventListener('click', () => {
      $('custom-name-input').value = state.profile.name;
      updateCustomPreview();
      showScreen('screen-customise');
    });
    $('btn-history').addEventListener('click', () => {
      renderHistory();
      showScreen('screen-history');
    });

    $('custom-photo-input').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        state.profile.avatar = reader.result;
        updateCustomPreview();
      };
      reader.readAsDataURL(file);
    });

    $('btn-custom-back').addEventListener('click', () => showScreen('screen-home'));
    $('btn-custom-save').addEventListener('click', () => {
      state.profile.name = ($('custom-name-input').value || 'Player 1').trim();
      saveProfile(state.profile);
      showScreen('screen-home');
    });

    $('btn-connect-back').addEventListener('click', () => showScreen('screen-home'));
    $('btn-host-session').addEventListener('click', () => {
      state.role = 'host';
      state.roomCode = generateCode();
      state.players = [];
      state.transfers = [];
      ensureLocalPlayer();
      const key = state.roomCode.join('-');
      sessionStorage.setItem('pop_active_host_room', key);
      sync.connect(key);
      renderHostSession();
      showScreen('screen-host');
    });

    $('btn-host-regen').addEventListener('click', () => {
      state.roomCode = generateCode();
      const key = state.roomCode.join('-');
      sessionStorage.setItem('pop_active_host_room', key);
      sync.connect(key);
      renderHostSession();
    });

    $('btn-host-to-currency').addEventListener('click', () => {
      if (state.players.length === 1) {
        const chips = {};
        CHIP_COLORS.forEach((c) => { chips[c] = state.startingCounts[c] || 0; });
        state.players.push({ id: 'demo_tablemate', name: 'Tablemate', avatar: '🧧', chips });
      }
      broadcastState();
      renderCurrencyEditor();
      showScreen('screen-currency');
    });

    $('btn-join-session').addEventListener('click', () => {
      state.role = 'client';
      state.joinInput = [];
      checkJoinRoom();
      renderJoinSession();
      showScreen('screen-join');
    });

    $('btn-join-backspace').addEventListener('click', () => {
      state.joinInput.pop();
      checkJoinRoom();
      renderJoinSession();
    });

    $('btn-join-submit').addEventListener('click', () => {
      if (!state.roomExists) return;
      state.roomCode = [...state.joinInput];
      sync.send({ type: 'JOIN_REQUEST', player: { id: state.localId, ...state.profile } });
      renderCurrencyEditor();
      showScreen('screen-currency');
    });

    $('btn-currency-back').addEventListener('click', () => showScreen('screen-host'));
    $('btn-currency-next').addEventListener('click', () => {
      renderArrangePlayers();
      showScreen('screen-arrange');
    });

    $('btn-arrange-back').addEventListener('click', () => showScreen('screen-currency'));
    $('btn-start-manager').addEventListener('click', () => {
      broadcastState();
      renderManager();
      showScreen('screen-manager');
    });

    $('btn-settings-open').addEventListener('click', () => showScreen('screen-settings'));
    $('btn-settings-back').addEventListener('click', () => showScreen('screen-manager'));
    $('toggle-sfx').addEventListener('change', (e) => { audio.sfxEnabled = e.target.checked; });
    $('toggle-music').addEventListener('change', (e) => { audio.setMusicEnabled(e.target.checked); });

    $('btn-end-session').addEventListener('click', () => $('end-modal').classList.remove('hidden'));
    $('btn-end-no').addEventListener('click', () => $('end-modal').classList.add('hidden'));
    $('btn-end-yes').addEventListener('click', () => {
      $('end-modal').classList.add('hidden');
      const me = ensureLocalPlayer();
      const balances = computeNetBalancesFor(me.id);
      appendHistory({
        hostName: state.players[0]?.name || state.profile.name,
        endedAt: new Date().toLocaleString(),
        balances: state.players
          .filter((p) => p.id !== me.id)
          .map((p) => ({ name: p.name, amount: balances[p.id] || 0 }))
      });
      sync.send({ type: 'SESSION_ENDED' });
      renderSummary();
      showScreen('screen-summary');
    });

    $('btn-summary-done').addEventListener('click', () => showScreen('screen-home'));
    $('btn-history-back').addEventListener('click', () => showScreen('screen-home'));
  }

  initCustomisePresets();
  bindEvents();
  showScreen('screen-home');
})();
  bindEvents();
  showScreen('screen-home');
})();
