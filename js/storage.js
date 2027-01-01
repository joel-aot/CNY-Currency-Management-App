(function (global) {
  'use strict';

  const PROFILE_KEY = 'pop_profile_v1';
  const HISTORY_KEY = 'pop_history_v1';

  const DEFAULT_CHIP_DEFS = [
    { color: 'black', label: 'Black', value: 0.5 },
    { color: 'white', label: 'White', value: 1 },
    { color: 'blue', label: 'Blue', value: 2 },
    { color: 'green', label: 'Green', value: 5 },
    { color: 'red', label: 'Red', value: 10 },
    { color: 'purple', label: 'Purple', value: 20 }
  ];

  const PRESET_AVATARS = ['🦆', '🐉', '🧧', '🎴', '🦊', '🐯'];

  function loadProfile() {
    try {
      const parsed = JSON.parse(localStorage.getItem(PROFILE_KEY));
      if (parsed && parsed.name) return parsed;
    } catch (_) {}
    return { name: 'Player 1', avatar: '🦆' };
  }

  function saveProfile(profile) {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  }

  function loadHistory() {
    try {
      const parsed = JSON.parse(localStorage.getItem(HISTORY_KEY));
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function appendHistory(entry) {
    const list = loadHistory();
    list.unshift(entry);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, 50)));
  }

  global.POPStorage = {
    DEFAULT_CHIP_DEFS,
    PRESET_AVATARS,
    loadProfile,
    saveProfile,
    loadHistory,
    appendHistory
  };
})(window);
