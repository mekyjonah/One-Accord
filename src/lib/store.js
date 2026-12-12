// localStorage that never throws (some embedded browsers block it); falls back to memory.
const mem = {};
export const store = {
  get(k) { try { return window.localStorage.getItem(k); } catch { return k in mem ? mem[k] : null; } },
  set(k, v) { try { window.localStorage.setItem(k, v); return true; } catch { mem[k] = v; return false; } },
  del(k) { try { window.localStorage.removeItem(k); } catch { delete mem[k]; } },
};
