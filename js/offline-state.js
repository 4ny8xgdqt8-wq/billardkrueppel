/* Verbindungsstatus und lokal gespeicherte, serverbestätigte Daten je Liga. */
(() => {
  let mode = "main";
  let confirmed = new Set();
  let failed = false;
  let cached = {};
  let confirmedValues = {};
  let reachable = null;
  let probeRunning = false;
  let probeGeneration = 0;
  const key = () => `bk_offline_snapshot_${mode}`;

  async function checkConnection() {
    if (probeRunning || !navigator.onLine) return;
    probeRunning = true;
    const generation = probeGeneration;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    let available = false;
    try {
      await fetch("https://firestore.googleapis.com/", {
        mode: "no-cors", cache: "no-store", signal: controller.signal,
      });
      available = true;
    } catch (_) { /* Firebase ist nicht erreichbar. */ }
    clearTimeout(timeout);
    probeRunning = false;
    if (generation !== probeGeneration) {
      checkConnection();
      return;
    }
    const wasOffline = reachable === false;
    reachable = available;
    if (!available) confirmed.clear();
    render();
    if (available && wasOffline) window.dispatchEvent(new Event("firebase-connection-restored"));
  }

  function read() {
    try { return JSON.parse(localStorage.getItem(key()) || "{}"); }
    catch (_) { return {}; }
  }
  function render() {
    const el = document.getElementById("connection-status");
    if (!el) return;
    const dates = [cached.stats?.at, cached.spieler?.at].filter(Boolean);
    const last = dates.length === 2 ? Math.min(...dates) : null;
    let label;
    const offline = !navigator.onLine || reachable === false;
    if (offline) label = "Offline";
    else if (failed) label = "Synchronisierung fehlgeschlagen";
    else if (reachable === true && confirmed.has("stats") && confirmed.has("spieler") && confirmed.has("daily")) label = "Online · synchronisiert";
    else label = "Verbindung wird synchronisiert";
    if (last && (failed || offline || reachable !== true || confirmed.size < 3)) {
      label += " · Stand: " + new Date(last).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" });
    } else if (!last && (failed || offline)) label += " · Keine gespeicherten Daten";
    el.textContent = label;
    el.dataset.state = offline ? "offline" : failed ? "error" : reachable === true && confirmed.size === 3 ? "online" : "syncing";
  }
  function applyCache() {
    if (cached.stats && Array.isArray(cached.stats.value)) {
      window.stats = cached.stats.value;
      window.flags.stats = true;
    }
    if (cached.spieler && Array.isArray(cached.spieler.value)) {
      window.spieler = cached.spieler.value;
      window.flags.spieler = true;
    }
    if (cached.daily?.value) window.dailyAchivs = cached.daily.value;
    if (window.flags.spieler && typeof window.initDropdowns === "function") window.initDropdowns();
    if (window.flags.spieler && typeof window.generateDynamicAchievements === "function") window.generateDynamicAchievements();
    if (typeof window.recalculateAndRender === "function") window.recalculateAndRender();
  }
  window.offlineState = {
    start(nextMode) {
      mode = nextMode === "dt" ? "dt" : "main";
      confirmed = new Set(); confirmedValues = {}; failed = false; cached = read();
      applyCache(); render();
    },
    hasCached(name) { return !!cached[name]; },
    confirmedValue(name) { return confirmedValues[name]; },
    retry() { confirmed.clear(); failed = false; render(); },
    snapshot(name, value, metadata) {
      if (metadata.fromCache || metadata.hasPendingWrites) {
        confirmed.delete(name);
      } else {
        confirmed.add(name);
        confirmedValues[name] = JSON.parse(JSON.stringify(value));
        const next = { ...cached, [name]: { value, at: Date.now() } };
        try {
          localStorage.setItem(key(), JSON.stringify(next));
          cached = next;
        } catch (_) { /* Speicher kann voll oder gesperrt sein. */ }
      }
      render();
    },
    error() { failed = true; render(); },
    canWrite() {
      if (navigator.onLine && reachable === true && !failed && confirmed.has("stats") && confirmed.has("spieler") && confirmed.has("daily")) return true;
      if (typeof window.openErrorModal === "function") window.openErrorModal("Änderungen sind erst möglich, wenn die Verbindung wiederhergestellt und die Liga synchronisiert ist.");
      return false;
    },
  };
  window.addEventListener("offline", () => { probeGeneration++; reachable = false; confirmed.clear(); render(); });
  window.addEventListener("online", () => { confirmed.clear(); render(); checkConnection(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) checkConnection(); });
  setInterval(checkConnection, 15000);
  checkConnection();
})();
