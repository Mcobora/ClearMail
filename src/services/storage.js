/**
 * Versioned localStorage persistence wrapper with safe JSON handling.
 */

const STORAGE_KEY = 'clearmail_state_v1';

export function loadPersistedState() {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function savePersistedState(state) {
  try {
    if (typeof localStorage === 'undefined') return false;
    const payload = {
      version: 1,
      savedAt: new Date().toISOString(),
      theme: state.theme,
      emails: state.emails,
      categories: state.categories,
      rules: state.rules,
      subscriptionPrefs: state.subscriptionPrefs,
      completedActions: state.completedActions,
      settings: state.settings,
      unsubscribeLog: state.unsubscribeLog,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function clearPersistedState() {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function downloadFile(filename, content, mimeType = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
