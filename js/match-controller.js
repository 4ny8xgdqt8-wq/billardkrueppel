/* ==========================================================================
   Billardkrüppel Match Controller, Form Handling, Timer & AI Coach
   ========================================================================== */

window.lastMode = "1:1";
window.winnerNum = 0;
window.breakLocked = false;
window.matchTimerInterval = null;
window.matchStartTime = null;
window.matchDurationInMinutes = 0;
window.highlightedElements = [];
window.matchToDeleteIndex = -1;

window.updateAvatarPreviews = () => {
  const ids = ["p1", "p2", "t1p1", "t1p2", "t2p1", "t2p2", "breakPlayer"];
  ids.forEach((id) => {
    const sel = document.getElementById(id);
    const preview = document.getElementById(id + "-avatar-preview");
    if (!sel || !preview) return;

    const val = sel.value;
    const names = val ? val.split(" & ").map((n) => n.trim()) : [null];
    const size = id.startsWith("t") ? 28 : 32; // 28px für Teams, 32px für 1v1 & Anstoß

    preview.innerHTML = names
      .map((n, idx) => {
        const silhouette = `<div style="width:${size}px; height:${size}px; min-width:${size}px; border-radius:10px; background:rgba(255,255,255,0.05); display:flex; align-items:center; justify-content:center; font-size:${size * 0.5}px; border:1px solid rgba(255,255,255,0.1); color:rgba(255,255,255,0.2);">👤</div>`;
        if (!n) return silhouette;

        const src =
          window.getAvatarUrl && typeof window.getAvatarUrl === "function"
            ? window.getAvatarUrl(n)
            : `avatars/${n}.webp`;

        // Zeige animierte Umrandung, wenn Spieler auf einer Siegesserie ist
        const streakClass =
          window.careerStats &&
          window.careerStats.pData &&
          window.careerStats.pData[n] &&
          window.careerStats.pData[n].currentStreak >= 1
            ? "streak-fire"
            : "";

        return `<div class="avatar-frame ${streakClass}" style="position:relative; width:${size}px; height:${size}px; min-width:${size}px;">
                        <img loading="lazy" src="${src}" onerror="this.style.display='none'" style="width:${size}px; height:${size}px; border-radius:10px; object-fit:cover;">
                      </div>`;
      })
      .join("");
  });
};

window.startMatchTimer = () => {
  if (window.matchTimerInterval) return; // Timer läuft bereits

  window.matchStartTime = new Date();
  const display = document.getElementById("matchDurationDisplay");
  if (display) display.classList.remove("is-over-blitz-time");

  if (window.shotClockEnabled && typeof window.resetShotClock === "function") {
    window.resetShotClock(45);
  }

  window.matchTimerInterval = setInterval(() => {
    const now = new Date();
    const elapsed = Math.floor((now - window.matchStartTime) / 1000);
    const minutes = Math.floor(elapsed / 60);
    const seconds = elapsed % 60;
    window.matchDurationInMinutes = minutes + seconds / 60;

    const fastestWinSeconds = (window.stats || []).reduce((fastest, match) => {
      if (match.w !== 1 && match.w !== 2) return fastest;
      let duration = Number(match.durationSeconds);
      if (!Number.isFinite(duration) || duration <= 0) {
        const formatted = /^\d+:\d{2}$/.exec(match.durationFormatted || "");
        if (formatted) {
          const [mins, secs] = match.durationFormatted.split(":").map(Number);
          duration = mins * 60 + secs;
        } else {
          duration = Number(match.duration) * 60;
        }
      }
      return duration > 0 && Number.isFinite(duration)
        ? Math.min(fastest, duration)
        : fastest;
    }, Infinity);
    if (display) {
      display.classList.toggle(
        "is-over-blitz-time",
        Number.isFinite(fastestWinSeconds) && elapsed > fastestWinSeconds,
      );
    }

    if (display) {
      display.textContent = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
    }
  }, 1000);
};

window.stopMatchTimer = () => {
  if (window.matchTimerInterval) {
    clearInterval(window.matchTimerInterval);
    window.matchTimerInterval = null;
  }
  window.matchStartTime = null;
  if (typeof window.stopShotClock === "function") window.stopShotClock();
};

/* ==========================================================================
   PROFI SHOT-CLOCK LOGIC
   ========================================================================== */
window.shotClockEnabled = localStorage.getItem("shotClockEnabled") === "true";
window.shotClockSeconds = 45;
window.shotClockDefaultTime = 45;
window.shotClockInterval = null;
window.shotClockPaused = false;
window.updateShotClockDisplay = () => {
  const timerEl = document.getElementById("shot-clock-timer");
  const statusEl = document.getElementById("shot-clock-status");
  const barEl = document.getElementById("shot-clock-bar");
  const pauseBtn = document.getElementById("btn-shotclock-pause");

  if (!timerEl || !statusEl || !barEl) return;

  const s = window.shotClockSeconds;
  timerEl.textContent = s >= 0 ? String(s) : "00";

  const pct = Math.max(
    0,
    Math.min(100, (s / (window.shotClockDefaultTime || 45)) * 100),
  );
  barEl.style.width = `${pct}%`;

  let colorClass = "green";
  let statusText = "AUFNAHME LÄUFT";

  if (window.shotClockPaused) {
    statusText = "PAUSIERT";
  } else if (s <= 0) {
    colorClass = "expired";
    statusText = "FOUL - ZEIT ABGELAUFEN!";
  } else if (s <= 5) {
    colorClass = "red";
    statusText = "LETZTE SEKUNDEN!";
  } else if (s <= 15) {
    colorClass = "orange";
    statusText = "TEMPO ANZIEHEN!";
  }

  timerEl.className = `shot-clock-digit ${colorClass}`;
  statusEl.className = `shot-clock-status ${colorClass}`;
  statusEl.textContent = statusText;
  barEl.className = `shot-clock-bar-fill ${colorClass}`;

  if (pauseBtn) {
    pauseBtn.textContent = window.shotClockPaused ? "▶️ Weiter" : "⏸️ Pause";
  }
};

window.startShotClock = (seconds = 45) => {
  if (!window.shotClockEnabled) return;
  if (window.shotClockInterval) clearInterval(window.shotClockInterval);

  window.shotClockSeconds = seconds;
  window.shotClockDefaultTime = Math.max(seconds, 45);
  window.shotClockPaused = false;
  window.updateShotClockDisplay();

  window.shotClockInterval = setInterval(() => {
    if (window.shotClockPaused) return;

    window.shotClockSeconds--;
    window.updateShotClockDisplay();

    if (window.shotClockSeconds <= 0) {
      clearInterval(window.shotClockInterval);
      window.shotClockInterval = null;
      window.shotClockSeconds = 0;
      window.updateShotClockDisplay();
    }
  }, 1000);
};

window.resetShotClock = (seconds = 45) => {
  window.startShotClock(seconds);
};

window.togglePauseShotClock = () => {
  if (!window.shotClockEnabled) return;
  window.shotClockPaused = !window.shotClockPaused;
  if (
    !window.shotClockInterval &&
    !window.shotClockPaused &&
    window.shotClockSeconds > 0
  ) {
    window.startShotClock(window.shotClockSeconds);
  } else {
    window.updateShotClockDisplay();
  }
};

window.stopShotClock = () => {
  if (window.shotClockInterval) {
    clearInterval(window.shotClockInterval);
    window.shotClockInterval = null;
  }
  window.shotClockSeconds = 45;
  window.shotClockDefaultTime = 45;
  window.shotClockPaused = false;
  window.updateShotClockDisplay();
};

window.toggleShotClock = () => {
  window.shotClockEnabled = !window.shotClockEnabled;
  localStorage.setItem("shotClockEnabled", String(window.shotClockEnabled));
  window.updateShotClockUI();

  if (window.shotClockEnabled) {
    window.resetShotClock(45);
  } else {
    window.stopShotClock();
  }
};

window.updateShotClockUI = () => {
  const toggleBtn = document.getElementById("btn-toggle-shotclock");
  const toggleLabel = document.getElementById("shotclock-toggle-label");
  const widget = document.getElementById("shot-clock-widget");

  if (toggleBtn) {
    toggleBtn.classList.toggle("active", window.shotClockEnabled);
  }
  if (toggleLabel) {
    toggleLabel.textContent = window.shotClockEnabled ? "AN" : "AUS";
  }
  if (widget) {
    widget.style.display = window.shotClockEnabled ? "block" : "none";
  }
  if (window.shotClockEnabled) {
    window.updateShotClockDisplay();
  }
};

// Leertaste als Hotkey für "Nächster Stoß (Reset)"
if (!window._shotClockKeydownBound) {
  window._shotClockKeydownBound = true;
  document.addEventListener("keydown", (e) => {
    if (e.code === "Space" || e.key === " ") {
      // Ignoriere Leertaste in Eingabefeldern oder Select-Boxen
      const tag = (e.target && e.target.tagName) || "";
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        (e.target && e.target.isContentEditable)
      ) {
        return;
      }

      // Nur ausführen, wenn wir uns auf der Match-Aufzeichnen-Ansicht befinden, Shot-Clock aktiv und Widget sichtbar ist
      if (window.viewId && window.viewId !== "aufzeichnen") return;
      if (!window.shotClockEnabled) return;
      const widget = document.getElementById("shot-clock-widget");
      if (!widget || widget.style.display === "none") return;

      e.preventDefault();
      window.resetShotClock(45);
    }
  });
}

window.openSuccessModal = (info = {}) => {
  const modal = document.getElementById("successModal");
  if (!modal) return;

  const iconEl = document.getElementById("pulse-modal-icon");
  const headEl = document.getElementById("pulse-modal-headline");
  const quoteEl = document.getElementById("pulse-modal-quote");
  const eloEl = document.getElementById("pulse-modal-elo");
  const modeEl = document.getElementById("pulse-modal-mode");
  const restEl = document.getElementById("pulse-modal-rest");
  const durEl = document.getElementById("pulse-modal-duration");

  const winner = info.winner || "Gewinner";
  const loser = info.loser || "Gegner";
  const rest = typeof info.rest === "number" ? info.rest : 0;
  const isSweep = rest >= 7;
  const isClutch = rest === 0;

  const quotes = [
    `„Eiskalt abgeräumt – ${loser} hatte heute keine Chance!“`,
    `„Gnadenlos versenkt! ${winner} demonstriert absolute Dominanz.“`,
    `„Präzision wie ein Uhrwerk! Ein meisterhaftes Finish von ${winner}.“`,
    `„Der Tisch brennt! Da bleibt ${loser} nur noch staunendes Zuschauen.“`,
    `„Schlag auf Schlag ins Eckloch – so spielt nur ein Champion!“`,
  ];

  if (isSweep) {
    if (iconEl) iconEl.innerText = "🧹";
    if (headEl) headEl.innerText = `${winner} feiert einen Zu-Null-Sweep!`;
    if (quoteEl)
      quoteEl.innerText = `„Keine einzige Kugel gelocht! ${loser} komplett vom Tisch gefegt!“`;
  } else if (isClutch) {
    if (iconEl) iconEl.innerText = "⚡";
    if (headEl) headEl.innerText = `Nervenkrimi für ${winner}!`;
    if (quoteEl)
      quoteEl.innerText = `„Auf Messers Schneide bei 0 Restkugeln – eiskalt die 8 verwandelt!“`;
  } else if (info.winType && info.winType.includes("Fehler")) {
    if (iconEl) iconEl.innerText = "💀";
    if (headEl) headEl.innerText = `Schwarze 8 verpatzt!`;
    if (quoteEl)
      quoteEl.innerText = `„Bitterer Fehlstoß von ${loser} schenkt ${winner} den Sieg!“`;
  } else if (info.winner) {
    if (iconEl) iconEl.innerText = "👑";
    if (headEl) headEl.innerText = `${winner} holt sich den Sieg!`;
    const randomQuote = quotes[Math.floor(Math.random() * quotes.length)];
    if (quoteEl) quoteEl.innerText = randomQuote;
  } else {
    if (iconEl) iconEl.innerText = "👑";
    if (headEl) headEl.innerText = `Match erfolgreich gespeichert!`;
    if (quoteEl)
      quoteEl.innerText = `„Eiskalt abgeräumt – keine Chance am Tisch gelassen!“`;
  }

  if (eloEl) {
    eloEl.innerText = info.eloText ? info.eloText : "+16 ELO 🔥";
  }

  if (modeEl) modeEl.innerText = info.mode || "1:1";
  if (restEl) restEl.innerText = `${rest} Restkugeln`;
  if (durEl) durEl.innerText = info.durationFormatted || "-";

  modal.style.display = "flex";

  if (typeof window.triggerVictoryFx === "function") {
    setTimeout(() => {
      window.triggerVictoryFx();
    }, 50);
  }
};

window.closeSuccessModal = () => {
  const modal = document.getElementById("successModal");
  if (modal) modal.style.display = "none";
  if (typeof window.stopVictoryFx === "function") {
    window.stopVictoryFx();
  }
};

// ==========================================
// SIEGES-EFFEKT: BILLARD & JACKPOT STORM (v24.0)
// ==========================================
let victoryFxAnimId = null;

window.stopVictoryFx = () => {
  if (victoryFxAnimId) {
    cancelAnimationFrame(victoryFxAnimId);
    victoryFxAnimId = null;
  }
  const canvas = document.getElementById("victoryFxCanvas");
  if (canvas) {
    const ctx = canvas.getContext("2d");
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    canvas.style.display = "none";
  }
};

window.triggerVictoryFx = () => {
  window.stopVictoryFx();

  // 1. Hintergrund-Fächer aus Gold & Grün Konfetti
  if (typeof confetti === "function") {
    try {
      confetti({
        particleCount: 90,
        spread: 80,
        origin: { y: 0.6 },
        colors: ["#ffd60a", "#30d158", "#ffffff", "#ffaa00"],
        zIndex: 99999,
      });
    } catch (e) {
      console.warn("Confetti error:", e);
    }
  }

  // 2. Taumelnde Billard-Tokens & Pokale (Canvas)
  const canvas = document.getElementById("victoryFxCanvas");
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  canvas.style.display = "block";

  const cx = window.innerWidth / 2;
  const tokens = ["🎱", "🏆", "🪙", "✨", "🎱", "🏆", "🪙", "👑"];
  const particles = [];
  const count = 48;

  for (let i = 0; i < count; i++) {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.35;
    const speed = 12 + Math.random() * 16;
    particles.push({
      x: cx + (Math.random() - 0.5) * 140,
      y: window.innerHeight * 0.75,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      char: tokens[Math.floor(Math.random() * tokens.length)],
      size: 26 + Math.random() * 14,
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.18,
      wobbleAngle: Math.random() * Math.PI * 2,
      wobbleSpeed: 0.08 + Math.random() * 0.08,
      alpha: 1,
      gravity: 0.38,
    });
  }

  function loop(now) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let alive = 0;

    for (const p of particles) {
      if (p.alpha <= 0.01 || p.y > window.innerHeight + 80) continue;
      alive++;

      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.gravity;
      p.vx *= 0.985;
      p.rotation += p.rotSpeed;
      p.wobbleAngle += p.wobbleSpeed;

      // Ab 60% der Bildschirmhöhe sanft ausfaden beim Absinken
      if (p.y > window.innerHeight * 0.6 && p.vy > 0) {
        p.alpha -= 0.012;
      }

      ctx.save();
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);

      // 3D Taumel / Schwing-Effekt
      const scaleX = Math.cos(p.wobbleAngle);
      ctx.scale(scaleX, 1);

      ctx.font = `${Math.round(p.size)}px "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(0, 0, 0, 0.5)";
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 4;
      ctx.fillText(p.char, 0, 0);

      ctx.restore();
    }

    if (alive > 0) {
      victoryFxAnimId = requestAnimationFrame(loop);
    } else {
      window.stopVictoryFx();
    }
  }

  victoryFxAnimId = requestAnimationFrame(loop);
};

window.closePlayerProfileModal = () => {
  document.getElementById("playerProfileModal").style.display = "none";
};

window.closeDiceModal = () => {
  document.getElementById("diceModal").style.display = "none";
};

window.highlightedElements = []; // Global array to keep track of highlighted elements

window.openErrorModal = (
  msg,
  elementIdsToHighlight = [],
  title = "Etwas fehlt!",
  icon = "⚠️",
  shake = null,
) => {
  const modal = document.getElementById("errorModal");
  document.getElementById("errorModalIcon").innerText = icon;
  const titleEl = document.getElementById("errorModalTitle");
  titleEl.innerText = title;
  titleEl.style.color = "var(--error)"; // Standardfarbe zurücksetzen

  // Button & Text Styles zurücksetzen (falls vorher Info-Modus aktiv war)
  const btn = modal.querySelector(".btn-save");
  btn.style.background = "var(--error)";
  btn.style.color = "#fff";
  const textEl = document.getElementById("errorModalText");
  textEl.style.fontSize = "14px";
  textEl.style.lineHeight = "1.6";
  textEl.style.whiteSpace = "pre-line";
  textEl.style.textAlign = "left";
  textEl.style.padding = "0 10px";
  const card = modal.querySelector(".modal-card");
  card.style.maxWidth = "320px";
  card.firstElementChild.style.padding = "30px 20px";
  card.firstElementChild.style.overflowY = "";
  card.firstElementChild.style.minHeight = "";

  textEl.innerText = msg;
  modal.style.display = "flex";

  // Shake Animation nur bei echten Fehlern triggern, bei reinen Info-Popups ruhig öffnen
  const shouldShake =
    shake !== null
      ? Boolean(shake)
      : elementIdsToHighlight.length > 0 || icon === "⚠️";

  if (shouldShake) {
    card.style.animation = "none";
    card.offsetHeight; // Reflow
    card.style.animation = "modal-shake 0.4s ease-in-out";
  } else {
    card.style.animation = "none";
  }

  // Clear previous highlights
  window.highlightedElements.forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.classList.remove("error-highlight");
      let prev = el.previousElementSibling;
      if (prev && prev.tagName === "LABEL") prev.style.color = "";
      let pPrev = el.parentElement.previousElementSibling;
      if (pPrev && pPrev.tagName === "LABEL") pPrev.style.color = "";
    }
  });
  window.highlightedElements = [];

  // Apply new highlights
  elementIdsToHighlight.forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.classList.add("error-highlight");
      window.highlightedElements.push(id);

      // Das zugehörige Label ebenfalls rot einfärben
      let prev = el.previousElementSibling;
      if (prev && prev.tagName === "LABEL") prev.style.color = "var(--error)";
      let pPrev = el.parentElement.previousElementSibling;
      if (pPrev && pPrev.tagName === "LABEL")
        pPrev.style.color = "var(--error)";
    }
  });
};

window.showDailyWinnerInfo = () => {
  const plusRows = [
    ["Match gespielt", "+1"],
    ["Sieg", "+3"],
    ["Regulärer Sieg", "+1"],
    ["Break-Sieg", "+3"],
    ["Clutch-Sieg · Gegner 1 Kugel", "+2"],
    ["Knappe Niederlage · du 1 Kugel", "+1"],
    ["Siegesserie · je Sieg", "+1"],
    ["Service-Klau · Sieg bei Gegner-Anstoß", "+2"],
    ["Restkugeln bei Sieg · je Ø Kugel", "+0,5"],
  ];
  const minusRows = [
    ["Niederlage", "−3"],
    ["Sieg durch Foul", "−1"],
    ["8er-Fehler", "−2"],
    ["Restkugeln bei Niederlage · je Ø Kugel", "−0,25"],
  ];
  const renderRows = (rows, color, background) =>
    rows
      .map(
        ([label, points]) => `
          <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; min-height:34px; padding:6px 8px; border-radius:9px; background:rgba(255,255,255,0.045);">
            <span style="font-size:10px; line-height:1.25; text-align:left; color:#e5e7eb;">${label}</span>
            <b style="flex-shrink:0; min-width:34px; padding:3px 5px; border-radius:7px; background:${background}; color:${color}; font-size:11px;">${points}</b>
          </div>`,
      )
      .join("");

  window.openErrorModal("", [], "Punkte-Logik", "🏆", false);
  const card = document.querySelector("#errorModal .modal-card");
  if (card) {
    card.style.maxWidth = "360px";
    card.firstElementChild.style.padding = "20px 16px 14px";
    card.firstElementChild.style.overflowY = "auto";
    card.firstElementChild.style.minHeight = "0";
  }
  const text = document.getElementById("errorModalText");
  text.style.fontSize = "12px";
  text.style.lineHeight = "1.4";
  text.style.whiteSpace = "normal";
  text.style.padding = "0";
  text.innerHTML = `
    <div style="margin-bottom:12px; color:#a1a1aa; font-size:11px; text-align:center;">
      Tagespunkte werden zusammengerechnet.
    </div>
    <section style="margin-bottom:10px; padding:10px; border:1px solid rgba(100,210,255,0.2); border-radius:13px; background:rgba(100,210,255,0.045);">
      <div style="margin-bottom:8px; color:#64d2ff; font-size:10px; font-weight:900; letter-spacing:0.8px;">PUNKTE DAZU</div>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:5px;">${renderRows(plusRows, "#64d2ff", "rgba(100,210,255,0.12)")}</div>
    </section>
    <section style="margin-bottom:10px; padding:10px; border:1px solid rgba(255,214,10,0.18); border-radius:13px; background:rgba(255,214,10,0.035);">
      <div style="margin-bottom:8px; color:#ffd60a; font-size:10px; font-weight:900; letter-spacing:0.8px;">PUNKTE ABZIEHEN</div>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:5px;">${renderRows(minusRows, "#ffd60a", "rgba(255,214,10,0.1)")}</div>
    </section>
    <section style="padding:10px; border-radius:13px; background:rgba(255,255,255,0.045); text-align:center;">
      <div style="margin-bottom:5px; color:#ffd60a; font-size:10px; font-weight:900; letter-spacing:0.5px;">🌟 DUO DES ABENDS · 2:2</div>
      <div style="color:#cbd5e1; font-size:10px; line-height:1.4;">Siege × 3 + Netto-Frames + Siegquote in % ÷ 10</div>
    </section>`;
  document.getElementById("errorModalTitle").style.color = "var(--accent)";
  document.querySelector("#errorModal .btn-save").style.background =
    "var(--accent)";
  document.querySelector("#errorModal .btn-save").style.color = "#000";
  document.querySelector("#errorModalText").style.fontSize = "12px";
};

window.showDailyDuoInfo = () => {
  let rankingText = "";
  if (Array.isArray(window.lastDailyDuos) && window.lastDailyDuos.length > 0) {
    rankingText =
      "\n\n📋 Aktuelle Duo-Rangliste heute:\n" +
      window.lastDailyDuos
        .map((d, i) => {
          const medal =
            i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}.`;
          const scoreStr =
            d.score >= 0 ? `+${d.score.toFixed(1)}` : d.score.toFixed(1);
          return `${medal} ${d.name}: ${d.w} Siege (${d.winRate}%), Netto ${d.nettoFrames >= 0 ? "+" : ""}${d.nettoFrames} ➔ ${scoreStr} Pkt`;
        })
        .join("\n");
  }

  const msg =
    `🌟 Duo des Abends (2:2 Session-Champions):\n\n` +
    `Das stärkste 2:2 Team des jeweiligen Spieltages wird nach folgender Leistungsformel ermittelt:\n\n` +
    `📊 Wertungs-Formel:\n` +
    `Score = (Siege × 3) + Netto-Frames + (Winrate% / 10)\n\n` +
    `• Pro Sieg: +3 Punkte\n` +
    `• Netto-Frames: +1 pro Frame Differenz (Siege - Niederlagen)\n` +
    `• Winrate: +1 Punkt pro 10% Siegquote\n\n` +
    `🏆 Bei Gleichstand entscheiden:\n` +
    `1. Höhere Anzahl an Siegen\n` +
    `2. Höhere Winrate\n` +
    `3. Mehr absolvierte Spiele` +
    rankingText;

  window.openErrorModal(msg, [], "Duo des Abends", "🌟", false);
  document.getElementById("errorModalTitle").style.color = "#ffd60a";
  document.querySelector("#errorModal .btn-save").style.background = "#ffd60a";
  document.querySelector("#errorModal .btn-save").style.color = "#000";
  document.querySelector("#errorModalText").style.fontSize = "12px";
};

window.removeHighlight = (id) => {
  const el = document.getElementById(id);
  if (el && el.classList.contains("error-highlight")) {
    el.classList.remove("error-highlight");
    let prev = el.previousElementSibling;
    if (prev && prev.tagName === "LABEL") prev.style.color = "";
    let pPrev = el.parentElement.previousElementSibling;
    if (pPrev && pPrev.tagName === "LABEL") pPrev.style.color = "";
    window.highlightedElements = window.highlightedElements.filter(
      (hid) => hid !== id,
    );
  }
};

window.closeErrorModal = () => {
  document.getElementById("errorModal").style.display = "none";
};

window.openDeleteConfirmModal = (index) => {
  window.matchToDeleteIndex = index;
  window.matchToDeleteTarget = window.stats?.[index] ? {
    mode: window.currentAppMode, index, match: JSON.parse(JSON.stringify(window.stats[index])),
  } : null;
  document.getElementById("deleteConfirmModal").style.display = "flex";
};

window.closeDeleteConfirmModal = () => {
  window.matchToDeleteIndex = -1;
  window.matchToDeleteTarget = null;
  document.getElementById("deleteConfirmModal").style.display = "none";
};

window.getBallIcon = (type, size = 15) => {
  if (type === "Voll")
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" style="margin-right:4px; display:inline-block; vertical-align:middle; filter:drop-shadow(0 2px 3px rgba(0,0,0,0.5)); flex-shrink:0;"><defs><radialGradient id="gradVoll3D" cx="30%" cy="25%" r="65%"><stop offset="0%" stop-color="#fffbe6"/><stop offset="20%" stop-color="#ffd700"/><stop offset="70%" stop-color="#d49200"/><stop offset="100%" stop-color="#543800"/></radialGradient></defs><circle cx="12" cy="12" r="11" fill="url(#gradVoll3D)"/><ellipse cx="8.5" cy="7" rx="3" ry="2" fill="#ffffff" opacity="0.6" transform="rotate(-20 8.5 7)"/></svg>`;
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" style="margin-right:4px; display:inline-block; vertical-align:middle; filter:drop-shadow(0 2px 3px rgba(0,0,0,0.5)); flex-shrink:0;"><defs><radialGradient id="gradHalbBase3D" cx="30%" cy="25%" r="65%"><stop offset="0%" stop-color="#ffffff"/><stop offset="60%" stop-color="#e2e8f0"/><stop offset="100%" stop-color="#64748b"/></radialGradient><radialGradient id="gradHalbStripe3D" cx="30%" cy="25%" r="65%"><stop offset="0%" stop-color="#7fe3ff"/><stop offset="35%" stop-color="#00a6ff"/><stop offset="85%" stop-color="#005db3"/><stop offset="100%" stop-color="#002b54"/></radialGradient><clipPath id="clipHalb3D"><circle cx="12" cy="12" r="11"/></clipPath></defs><circle cx="12" cy="12" r="11" fill="url(#gradHalbBase3D)"/><path d="M 1 7.5 Q 12 12 23 7.5 L 23 16.5 Q 12 21 1 16.5 Z" fill="url(#gradHalbStripe3D)" clip-path="url(#clipHalb3D)"/><ellipse cx="8.5" cy="7" rx="3" ry="2" fill="#ffffff" opacity="0.6" transform="rotate(-20 8.5 7)"/></svg>`;
};

window.selectWinner = (n) => {
  window.winnerNum = n;
  document.getElementById("btn-win1").classList.toggle("selected", n === 1);
  document.getElementById("btn-win2").classList.toggle("selected", n === 2);
  window.removeHighlight("btn-win1");
  window.removeHighlight("btn-win2");
  // Timer anhalten, sobald ein Gewinner ausgewählt wurde
  if (typeof window.stopMatchTimer === "function") window.stopMatchTimer();
  window.openResultModal();
};

let dropdownMode = null;
window.initDropdowns = () => {
  const modeChanged = dropdownMode !== window.currentAppMode;
  dropdownMode = window.currentAppMode;
  const activePool = window.getActiveEveningPlayers();
  const availablePlayers = activePool.length
    ? window.spieler.filter((player) => activePool.includes(player))
    : window.spieler;
  document.querySelectorAll(".player-sel").forEach((s) => {
    const previousValue = modeChanged ? "" : s.value;
    s.innerHTML = '<option disabled selected value="">Wählen</option>';
    availablePlayers.forEach((p) => s.options.add(new Option(p, p)));
    if (previousValue && availablePlayers.includes(previousValue)) s.value = previousValue;
    s.onchange = () => {
      window.breakLocked = false;
      window.winnerNum = 0;
      document
        .querySelectorAll(".win-btn")
        .forEach((btn) => btn.classList.remove("selected"));
      // Timer stoppen und zurücksetzen, wenn ein Spieler geändert wird
      if (typeof window.stopMatchTimer === "function") window.stopMatchTimer();
      window.matchDurationInMinutes = 0;
      const display = document.getElementById("matchDurationDisplay");
      if (display) display.textContent = "00:00";
      if (typeof window.updateUI === "function") window.updateUI();
    };
  });

  if (typeof window.updateModeVisuals === "function")
    window.updateModeVisuals();
  if (modeChanged && typeof window.initResultUI === "function") window.initResultUI();
  if (typeof window.updateAvatarPreviews === "function")
    window.updateAvatarPreviews();
  if (typeof window.updateUI === "function") window.updateUI(); // updateUI ruft updateMatchProbability auf, das computeEloRatings braucht
};

window.getActiveEveningPlayers = () => {
  if (
    Array.isArray(window.activeEveningPlayers) &&
    window.activeEveningPlayers.length > 0
  ) {
    return window.activeEveningPlayers;
  }
  try {
    const saved = localStorage.getItem("bk_active_evening_players");
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        window.activeEveningPlayers = parsed;
        return parsed;
      }
    }
  } catch (e) {}
  return [];
};

window.openTeamModal = () => {
  const mode = document.getElementById("mode").value;
  let currentlySelectedPlayers = [];
  if (mode === "1:1") {
    currentlySelectedPlayers.push(document.getElementById("p1").value.trim());
    currentlySelectedPlayers.push(document.getElementById("p2").value.trim());
  } else {
    // 2:2
    currentlySelectedPlayers.push(document.getElementById("t1p1").value.trim());
    currentlySelectedPlayers.push(document.getElementById("t1p2").value.trim());
    currentlySelectedPlayers.push(document.getElementById("t2p1").value.trim());
    currentlySelectedPlayers.push(document.getElementById("t2p2").value.trim());
  }
  currentlySelectedPlayers = currentlySelectedPlayers.filter(Boolean); // Filtert leere Strings heraus

  const activePool = window.getActiveEveningPlayers();
  const minRequired = mode === "1:1" ? 2 : 4;

  // Wenn ein aktiver Pool gespeichert ist, bevorzuge diesen als Checkbox-Vorauswahl
  const preSelected =
    activePool && activePool.length >= minRequired
      ? activePool
      : currentlySelectedPlayers;

  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const container = document.getElementById("teamPlayerList");
  container.innerHTML = (window.spieler || [])
    .map((p) => {
      const isSelected = preSelected.includes(String(p).trim());
      return `
                    <label style="display:flex; align-items:center; justify-content:space-between; margin-bottom:10px; padding:16px; background:${isSelected ? "rgba(52,199,89,0.12)" : "rgba(255,255,255,0.03)"}; border-radius:18px; cursor: pointer; border: 1px solid ${isSelected ? "#34c759" : "rgba(255,255,255,0.1)"}; transition: all 0.2s ease;">
                        <input type="checkbox" value="${escapeHtml(p)}" class="team-p-check" style="display:none;" onchange="this.parentElement.style.background=this.checked?'rgba(52,199,89,0.12)':'rgba(255,255,255,0.03)'; this.parentElement.style.borderColor=this.checked?'#34c759':'rgba(255,255,255,0.1)'; this.parentElement.querySelector('.check-mark').style.opacity=this.checked?'1':'0.1';" ${isSelected ? "checked" : ""}>
                        <div style="display:flex; align-items:center; gap:12px;">
                            <img loading="lazy" src="${escapeHtml(window.getAvatarUrl ? window.getAvatarUrl(p) : `avatars/${p}.webp`)}" onerror="this.style.display='none'; this.nextElementSibling.style.display='inline-flex'" style="width:32px; height:32px; border-radius:50%; object-fit:cover; border: 1px solid rgba(255,255,255,0.1);">
                            <div style="display:none; width:32px; height:32px; border-radius:50%; background:rgba(255,255,255,0.1); align-items:center; justify-content:center; font-size:18px; border:1px solid rgba(255,255,255,0.1);">👤</div>
                            <span style="font-size:16px; font-weight:800; color: #fff;">${escapeHtml(p)}</span>
                        </div>
                        <span class="check-mark" style="font-size:20px; color:#34c759; opacity:${isSelected ? "1" : "0.1"}; transition: opacity 0.2s;">✓</span>
                    </label>
                `;
    })
    .join("");
  document.getElementById("teamModal").style.display = "flex";
};

window.closeTeamModal = () => {
  document.getElementById("teamModal").style.display = "none";
};

window.generateRandomMatch = () => {
  const checks = document.querySelectorAll(".team-p-check:checked");
  const selected = Array.from(checks).map((c) => c.value);
  const mode = document.getElementById("mode").value;

  if (mode === "1:1" && selected.length < 2)
    return alert("Bitte mindestens 2 Spieler wählen!");
  if (mode === "2:2" && selected.length < 4)
    return alert("Bitte mindestens 4 Spieler wählen!");

  // Gewählte anwesende Spieler als aktiven Abend-Pool persistent sichern
  window.activeEveningPlayers = selected;
  try {
    localStorage.setItem("bk_active_evening_players", JSON.stringify(selected));
  } catch (e) {}

  window.initDropdowns();

  // Shuffle selected players
  const shuffled = [...selected].sort(() => 0.5 - Math.random());

  if (mode === "1:1") {
    document.getElementById("p1").value = shuffled[0];
    document.getElementById("p2").value = shuffled[1];
  } else {
    document.getElementById("t1p1").value = shuffled[0];
    document.getElementById("t1p2").value = shuffled[1];
    document.getElementById("t2p1").value = shuffled[2];
    document.getElementById("t2p2").value = shuffled[3];
  }
  if (typeof window.updateUI === "function") window.updateUI();
  window.closeTeamModal();
};

window.shuffleMode = "random"; // 'random' | 'balanced'

window.setShuffleMode = (mode) => {
  window.shuffleMode = mode;
  const btnR = document.getElementById("shuffle-mode-random");
  const btnB = document.getElementById("shuffle-mode-balanced");
  if (btnR && btnB) {
    if (mode === "random") {
      btnR.classList.add("active");
      btnR.style.background = "#0a84ff";
      btnR.style.color = "#ffffff";
      btnB.classList.remove("active");
      btnB.style.background = "transparent";
      btnB.style.color = "rgba(255, 255, 255, 0.65)";
    } else {
      btnB.classList.add("active");
      btnB.style.background = "#30d158";
      btnB.style.color = "#ffffff";
      btnR.classList.remove("active");
      btnR.style.background = "transparent";
      btnR.style.color = "rgba(255, 255, 255, 0.65)";
    }
  }
};

window.shuffleCurrentTeams = () => {
  const elT1p1 = document.getElementById("t1p1");
  const elT1p2 = document.getElementById("t1p2");
  const elT2p1 = document.getElementById("t2p1");
  const elT2p2 = document.getElementById("t2p2");
  if (!elT1p1 || !elT1p2 || !elT2p1 || !elT2p2) return;

  const pool = [
    ...new Set(
      (window.getActiveEveningPlayers() || [])
        .map((name) => String(name).trim())
        .filter(Boolean),
    ),
  ];

  // Teams ausschließlich aus dem explizit ausgewählten Anwesenheitspool bilden.
  if (pool.length < 4) {
    const msg =
      pool.length === 3
        ? "Nur 3 Spieler aktiv – für 2:2 sind mindestens 4 Spieler nötig!"
        : "Bitte unter 'Anwesende Spieler' mindestens 4 Spieler auswählen, um Teams zu mischen.";
    if (typeof window.showAppToast === "function") {
      window.showAppToast(msg);
    } else {
      alert(msg);
    }
    return;
  }

  const availablePool = pool;

  // Mathematische 2:2-Paarungen aus dem verfügbaren Pool erzeugen
  const configs = [];
  if (availablePool.length === 4) {
    const [p0, p1, p2, p3] = availablePool;
    configs.push(
      { t1: [p0, p1], t2: [p2, p3] },
      { t1: [p0, p2], t2: [p1, p3] },
      { t1: [p0, p3], t2: [p1, p2] },
    );
  } else {
    // Bei mehr als 4 Spielern: alle 4er-Kombinationen aus dem Pool berücksichtigen
    for (let i = 0; i < availablePool.length; i++) {
      for (let j = i + 1; j < availablePool.length; j++) {
        for (let k = j + 1; k < availablePool.length; k++) {
          for (let l = k + 1; l < availablePool.length; l++) {
            const p0 = availablePool[i],
              p1 = availablePool[j],
              p2 = availablePool[k],
              p3 = availablePool[l];
            configs.push(
              { t1: [p0, p1], t2: [p2, p3] },
              { t1: [p0, p2], t2: [p1, p3] },
              { t1: [p0, p3], t2: [p1, p2] },
            );
          }
        }
      }
    }
  }

  // Aktuelle Konfiguration prüfen
  const curT1 = [
    elT1p1.value ? elT1p1.value.trim() : "",
    elT1p2.value ? elT1p2.value.trim() : "",
  ]
    .sort()
    .join(" & ");
  const curT2 = [
    elT2p1.value ? elT2p1.value.trim() : "",
    elT2p2.value ? elT2p2.value.trim() : "",
  ]
    .sort()
    .join(" & ");

  const isCurrent = (cfg) => {
    const s1 = [...cfg.t1].sort().join(" & ");
    const s2 = [...cfg.t2].sort().join(" & ");
    return (s1 === curT1 && s2 === curT2) || (s1 === curT2 && s2 === curT1);
  };

  let chosenConfig = null;

  if (window.shuffleMode === "balanced") {
    // ELO-Ratings ermitteln
    const elo =
      typeof window.computeEloRatings === "function"
        ? window.computeEloRatings(window.stats)
        : {};
    const getE = (p) => (elo[p] ? elo[p].elo : 1000);

    const scoredConfigs = configs.map((cfg) => {
      const avg1 = (getE(cfg.t1[0]) + getE(cfg.t1[1])) / 2;
      const avg2 = (getE(cfg.t2[0]) + getE(cfg.t2[1])) / 2;
      const diff = Math.round(Math.abs(avg1 - avg2));
      return {
        t1: [...cfg.t1],
        t2: [...cfg.t2],
        diff,
        isCurrent: isCurrent(cfg),
      };
    });

    // Nach kleinster Differenz sortieren
    scoredConfigs.sort((a, b) => a.diff - b.diff);

    // Wenn die beste Paarung bereits aktiv ist, nimm die zweitbeste (oder beste falls solo)
    if (scoredConfigs[0].isCurrent && scoredConfigs.length > 1) {
      chosenConfig = scoredConfigs[1];
    } else {
      chosenConfig = scoredConfigs[0];
    }

    if (typeof window.showAppToast === "function") {
      window.showAppToast(
        `⚖️ Fair-Play: Teams ausgeglichen (Diff: ${chosenConfig.diff} ELO)`,
      );
    }
  } else {
    // Reiner Zufall: Eine der alternativen Konfigurationen wählen
    const alternatives = configs.filter((cfg) => !isCurrent(cfg));
    const pool = alternatives.length > 0 ? alternatives : configs;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    chosenConfig = { t1: [...picked.t1], t2: [...picked.t2] };

    // Zufällig Plätze innerhalb der Teams oder Heim/Gast tauschen
    if (Math.random() > 0.5) chosenConfig.t1.reverse();
    if (Math.random() > 0.5) chosenConfig.t2.reverse();
    if (Math.random() > 0.5) {
      const tmp = chosenConfig.t1;
      chosenConfig.t1 = chosenConfig.t2;
      chosenConfig.t2 = tmp;
    }

    if (typeof window.showAppToast === "function") {
      window.showAppToast("🔀 Teams zufällig durchgemischt!");
    }
  }

  // Werte in Dropdowns schreiben
  elT1p1.value = chosenConfig.t1[0];
  elT1p2.value = chosenConfig.t1[1];
  elT2p1.value = chosenConfig.t2[0];
  elT2p2.value = chosenConfig.t2[1];

  // Prognose und Avatare aktualisieren
  if (typeof window.updateMatchProbability === "function") {
    window.updateMatchProbability();
  }
  if (typeof window.updateUI === "function") {
    window.updateUI();
  }

  // Sanfte Haptik & Highlight-Animation
  const shuffleBtn = document.getElementById("btn-shuffle-teams");
  if (shuffleBtn) {
    shuffleBtn.style.transform = "scale(0.92)";
    setTimeout(() => {
      shuffleBtn.style.transform = "scale(1)";
    }, 150);
  }
  const ui22 = document.getElementById("ui-2-2");
  if (ui22) {
    ui22.classList.remove("cinematic-entry");
    void ui22.offsetWidth;
    ui22.classList.add("cinematic-entry");
  }
};

window.renderMatchEloChart = () => {
  const canvas = document.getElementById("match-elo-history");
  const empty = document.getElementById("match-elo-empty");
  if (!canvas || !empty || window.innerWidth < 1000 || typeof Chart === "undefined") return;
  const data = window.careerStats?.pData || {};
  const legend = document.getElementById("match-elo-legend");
  if (legend) legend.replaceChildren();
  if (canvas.matchEloChart) { canvas.matchEloChart.destroy(); canvas.matchEloChart = null; }

  // Die Historie enthält einen Wert pro Einsatz; die gemeinsame Achse zeigt alle Matches.
  const dateValue = (value) => {
    const parts = String(value || "").match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:[^\d]+(\d{1,2}):(\d{2}))?/);
    return parts ? new Date(+parts[3], +parts[2] - 1, +parts[1], +(parts[4] || 0), +(parts[5] || 0)).getTime() : 0;
  };
  const matches = (window.stats || []).map((match, index) => ({ match, index }))
    .filter(({ match }) => match && match.d)
    .sort((a, b) => dateValue(a.match.d) - dateValue(b.match.d) || a.index - b.index);
  const normalizeDay = (value) => {
    const parts = String(value || "").trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/);
    return parts ? `${parts[3]}-${parts[2].padStart(2, "0")}-${parts[1].padStart(2, "0")}` : "";
  };
  const selected = window.currentSessionDate && window.currentSessionDate !== "all" ? window.currentSessionDate : window.getTodayStr();
  const selectedDay = normalizeDay(selected);
  const selectedIndexes = matches.flatMap(({ match }, index) => normalizeDay(match.d) === selectedDay ? [index] : []);
  const participants = new Set(selectedIndexes.flatMap((index) => [matches[index].match.p1, matches[index].match.p2]
    .flatMap((team) => String(team || "").split(" & ").map((name) => name.trim()).filter(Boolean))));
  const players = Object.keys(data).filter((name) => participants.has(name) && Array.isArray(data[name].eloHistory) && data[name].eloHistory.length)
    .sort((a, b) => (data[b].elo || 0) - (data[a].elo || 0));
  empty.hidden = players.length > 0;
  canvas.parentElement.hidden = players.length === 0;
  if (!players.length) return;
  const colors = ["#ffcc00", "#4FC3F7", "#34c759", "#ff3b30", "#5856d6", "#ff9f43", "#f58ebd", "#67d6cf"];
  const datasets = players.map((name, index) => {
    if (legend) {
      const item = document.createElement("span");
      item.style.setProperty("--elo-color", colors[index % colors.length]);
      item.textContent = name;
      legend.appendChild(item);
    }
    const history = data[name].eloHistory;
    let position = 0, latest = null;
    const points = matches.map(({ match }) => {
      const participants = [...String(match.p1 || "").split(" & "), ...String(match.p2 || "").split(" & ")].map((player) => player.trim());
      if (participants.includes(name) && position < history.length) latest = history[position++];
      return latest;
    });
    const before = selectedIndexes[0] > 0 ? points[selectedIndexes[0] - 1] : null;
    return { label: name, data: [before ?? 1000, ...selectedIndexes.map((matchIndex) => points[matchIndex] ?? 1000)], borderColor: colors[index % colors.length], borderWidth: 2, pointRadius: 0, pointHoverRadius: 0, tension: 0.3, fill: false, spanGaps: false };
  });
  canvas.matchEloChart = new Chart(canvas, {
    type: "line",
    data: { labels: ["Beginn", ...selectedIndexes.map((_, index) => `Match ${index + 1}`)], datasets },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false,
      plugins: { legend: { display: false } },
      scales: {
        y: { ticks: { color: "#8e8e93", font: { size: 10 } }, grid: { color: "rgba(255,255,255,0.05)" } },
        x: { ticks: { color: "#444", font: { size: 8 }, maxRotation: 0 }, grid: { display: false } },
      },
    },
  });
};

window.renderMatchInsights = () => {
  const comparison = document.getElementById("match-direct-comparison");
  if (!comparison) return;
  const matches = Array.isArray(window.stats) ? window.stats : [];
  const today = window.getTodayStr();
  const selected = window.currentSessionDate && window.currentSessionDate !== "all" ? window.currentSessionDate : today;
  const dateParts = String(selected).trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (!dateParts) return;
  const dateKey = `${dateParts[3]}-${dateParts[2].padStart(2, "0")}-${dateParts[1].padStart(2, "0")}`;
  const matchDateKey = (value) => {
    const parts = String(value || "").trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/);
    return parts ? `${parts[3]}-${parts[2].padStart(2, "0")}-${parts[1].padStart(2, "0")}` : "";
  };
  const dayMatches = matches.filter((match) => match && matchDateKey(match.d) === dateKey);
  const members = (team) => String(team || "").split(" & ").map((name) => name.trim()).filter(Boolean);
  const duration = (match) => {
    const seconds = Number(match.durationSeconds);
    if (Number.isFinite(seconds) && seconds > 0) return seconds;
    const formatted = /^(\d+):(\d{2})$/.exec(match.durationFormatted || "");
    if (formatted) return Number(formatted[1]) * 60 + Number(formatted[2]);
    const minutes = Number(match.duration);
    return Number.isFinite(minutes) && minutes > 0 ? minutes * 60 : 0;
  };
  const playerList = document.getElementById("match-session-players");
  if (playerList) {
    const playerStats = new Map();
    dayMatches.forEach((match) => {
      if (match.w !== 1 && match.w !== 2) return;
      [members(match.p1), members(match.p2)].forEach((team, index) => {
        team.forEach((name) => {
          if (!playerStats.has(name)) playerStats.set(name, { wins: 0, fastest: Infinity, closeWins: 0, restSum: 0, restCount: 0 });
          const stats = playerStats.get(name);
          const rest = match.l !== null && match.l !== undefined && match.l !== "" ? Number(match.l) : NaN;
          const validRest = Number.isInteger(rest) && rest >= 0 && rest <= 7;
          if (match.w === index + 1) {
            stats.wins++;
            if (duration(match) > 0) stats.fastest = Math.min(stats.fastest, duration(match));
            if (validRest && rest === 1) stats.closeWins++;
          } else if (validRest) {
            stats.restSum += rest;
            stats.restCount++;
          }
        });
      });
    });
    const entries = [...playerStats].sort((a, b) => b[1].wins - a[1].wins || a[0].localeCompare(b[0], "de"));
    playerList.replaceChildren();
    if (!entries.length) {
      const empty = document.createElement("div");
      empty.className = "match-recent-detail";
      empty.textContent = "Für diesen Spieltag sind noch keine Ergebnisse erfasst.";
      playerList.appendChild(empty);
    }
    entries.forEach(([name, stats]) => {
      const item = document.createElement("article");
      item.className = "match-recent-item";
      const title = document.createElement("div");
      title.className = "match-recent-title";
      const avatar = document.createElement("img");
      avatar.className = "match-session-player-avatar";
      avatar.src = typeof window.getAvatarUrl === "function" ? window.getAvatarUrl(name) : `avatars/${name}.webp`;
      avatar.alt = "";
      avatar.loading = "lazy";
      avatar.onerror = () => { avatar.style.display = "none"; };
      const playerName = document.createElement("span");
      playerName.textContent = name;
      title.append(avatar, playerName);
      const detail = document.createElement("div");
      detail.className = "match-recent-detail";
      const seconds = Math.round(stats.fastest);
      const fastest = Number.isFinite(seconds) ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")} Min.` : "–";
      const average = stats.restCount ? (stats.restSum / stats.restCount).toLocaleString("de-DE", { maximumFractionDigits: 1 }) : "–";
      detail.textContent = `Schnellster Sieg: ${fastest}\nKnappe Siege: ${stats.closeWins}\nØ Restkugeln bei Niederlagen: ${average}`;
      item.append(title, detail);
      playerList.appendChild(item);
    });
  }
  const players = new Set(dayMatches.flatMap((match) => [...members(match.p1), ...members(match.p2)]));
  const totalSeconds = dayMatches.reduce((total, match) => total + duration(match), 0);
  const totalMinutes = Math.round(totalSeconds / 60);
  const todayKey = matchDateKey(today);
  document.getElementById("match-day-overview-title").textContent = dateKey === todayKey ? "Heute im Überblick" : `Spieltag ${dateParts[1]}.${dateParts[2]}.${dateParts[3]} im Überblick`;
  document.getElementById("match-day-overview").textContent = `${dayMatches.length} Matches · ${players.size} Spieler · ${Math.floor(totalMinutes / 60)} Std. ${totalMinutes % 60} Min. erfasste Spielzeit`;

  const streaks = new Map();
  const matchTime = (match) => {
    const parts = String(match?.d || "").match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:[^\d]+(\d{1,2}):(\d{2}))?/);
    return parts ? new Date(+parts[3], +parts[2] - 1, +parts[1], +(parts[4] || 0), +(parts[5] || 0)).getTime() : 0;
  };
  matches.map((match, index) => ({ match, index }))
    .filter(({ match }) => match && match.d)
    .sort((a, b) => matchTime(a.match) - matchTime(b.match) || a.index - b.index)
    .forEach(({ match }) => {
    if (match.w !== 1 && match.w !== 2) return;
    const winners = members(match.w === 1 ? match.p1 : match.p2);
    const losers = members(match.w === 1 ? match.p2 : match.p1);
    losers.forEach((name) => streaks.set(name, 0));
    winners.forEach((name) => streaks.set(name, (streaks.get(name) || 0) + 1));
  });
  const activeStreaks = [...streaks].filter(([, count]) => count > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "de"));
  document.getElementById("match-current-streak").textContent = activeStreaks.length
    ? activeStreaks.map(([name, count]) => `${name} · ${count} ${count === 1 ? "Sieg" : "Siege"} in Folge`).join("\n")
    : "Noch keine Siegesserie";
  const timedMatches = dayMatches.filter((match) => duration(match) > 0);
  const fastest = timedMatches.reduce((bestMatch, match) => !bestMatch || duration(match) < duration(bestMatch) ? match : bestMatch, null);
  const longest = timedMatches.reduce((bestMatch, match) => !bestMatch || duration(match) > duration(bestMatch) ? match : bestMatch, null);
  const formatMatchDuration = (match) => {
    const seconds = Math.round(duration(match));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  };
  const closest = dayMatches.filter((match) => (match.w === 1 || match.w === 2) && match.l !== null && match.l !== undefined && match.l !== "" && Number.isInteger(Number(match.l)) && Number(match.l) >= 0)
    .reduce((bestMatch, match) => !bestMatch || Number(match.l) < Number(bestMatch.l) ? match : bestMatch, null);
  const highlights = [
    fastest ? `⚡ Schnellstes Match · ${formatMatchDuration(fastest)} · ${fastest.p1} gegen ${fastest.p2}` : "⚡ Noch keine Spieldauer erfasst",
    longest ? `⏱️ Längstes Match · ${formatMatchDuration(longest)} · ${longest.p1} gegen ${longest.p2}` : "⏱️ Noch keine Spieldauer erfasst",
    closest ? `🎱 Knappster Sieg · ${Number(closest.l)} ${Number(closest.l) === 1 ? "Restkugel" : "Restkugeln"} · ${closest.w === 1 ? closest.p1 : closest.p2}` : "🎱 Noch kein Ergebnis mit Restkugeln",
  ];
  document.getElementById("match-day-highlight").textContent = highlights.join("\n");

  const isTeam = document.getElementById("mode")?.value === "2:2";
  const selectedTeams = (isTeam ? [["t1p1", "t1p2"], ["t2p1", "t2p2"]] : [["p1"], ["p2"]]).map((ids) => ids.map((id) => document.getElementById(id)?.value || ""));
  const allPlayers = selectedTeams.flat();
  if (allPlayers.some((name) => !name) || new Set(allPlayers).size !== allPlayers.length) {
    comparison.textContent = "Spieler auswählen";
    return;
  }
  const teamKey = (names) => names.slice().sort().join("\u0000");
  const [first, second] = selectedTeams.map(teamKey);
  let firstWins = 0, secondWins = 0;
  matches.forEach((match) => {
    if (!match || (match.w !== 1 && match.w !== 2)) return;
    const a = teamKey(members(match.p1)), b = teamKey(members(match.p2));
    if (a === first && b === second) { if (match.w === 1) firstWins++; else secondWins++; }
    else if (a === second && b === first) { if (match.w === 1) secondWins++; else firstWins++; }
  });
  comparison.textContent = `${selectedTeams[0].join(" & ")}  ${firstWins} : ${secondWins}  ${selectedTeams[1].join(" & ")}`;
};

window.updateUI = () => {
  const currentMode = document.getElementById("mode")?.value || "1:1";
  const getTN = (a, b) => (a && b ? a + " & " + b : a || b || "");

  // Segmented Pills synchronisieren
  const pill1v1 = document.getElementById("match-pill-1v1");
  const pill2v2 = document.getElementById("match-pill-2v2");
  if (pill1v1 && pill2v2) {
    pill1v1.classList.toggle("active", currentMode === "1:1");
    pill2v2.classList.toggle("active", currentMode === "2:2");
  }

  // Reset state only when mode changes
  if (window.lastMode !== currentMode) {
    window.winnerNum = 0;
    window.breakLocked = false;
    document
      .querySelectorAll(".win-btn")
      .forEach((b) => b.classList.remove("selected"));
    document.getElementById("breakPlayer").value = "";
    document.getElementById("ballType1").value = "";
    document.getElementById("ballType2").value = "";
    document.getElementById("winType").value = "";
    document.getElementById("leftover").value = "";
    window.lastMode = currentMode;
  }
  if (currentMode !== window.lastMode) window.stopMatchTimer();

  const m = document.getElementById("mode").value;
  const saveBtn = document.querySelector(".btn-save");
  const playersReady =
    m === "1:1"
      ? document.getElementById("p1").value &&
        document.getElementById("p2").value
      : document.getElementById("t1p1").value &&
        document.getElementById("t1p2").value &&
        document.getElementById("t2p1").value &&
        document.getElementById("t2p2").value;
  const winnerSelected = window.winnerNum !== 0;

  // --- Phasensteuerung ---
  const phase2 = document.getElementById("phase-2-gamestart");
  const phase3 = document.getElementById("phase-3-result");

  if (phase2) phase2.style.display = playersReady ? "block" : "none";
  if (phase2)
    phase2.style.animation = playersReady
      ? "ach-card-enter 0.5s ease-out forwards"
      : "none";

  if (typeof window.updateShotClockUI === "function") {
    window.updateShotClockUI();
  }

  // ELO-Box nur anzeigen, wenn Spieler bereit sind
  const probBox = document.getElementById("match-prob");
  if (probBox) {
    probBox.style.display = playersReady ? "block" : "none";
  }

  // --- Steuerung der neuen Phase 3 UI ---
  if (
    winnerSelected &&
    document.getElementById("resultModal").style.display !== "flex"
  ) {
    const winnerName =
      window.winnerNum === 1
        ? document.getElementById("p1").value ||
          getTN(
            document.getElementById("t1p1").value,
            document.getElementById("t1p2").value,
          )
        : document.getElementById("p2").value ||
          getTN(
            document.getElementById("t2p1").value,
            document.getElementById("t2p2").value,
          );
    const ballLabel = document.getElementById("winnerBallTypeLabel");
    if (ballLabel)
      ballLabel.innerText = `Gewinner-Kugel auswählen für ${winnerName}`;
  }

  // Cinematic Greeting
  const hours = new Date().getHours();
  const greeting =
    hours < 11 ? "Guten Morgen" : hours < 18 ? "Guten Tag" : "Guten Abend";
  const greetEl = document.getElementById("dynamic-greeting");
  if (greetEl) greetEl.innerText = greeting + ", Zeit für ein Match?";

  const diceBtn = document.getElementById("btn-breakcalc");
  // Fehler-Markierung beim Anstoß entfernen, wenn Spieler neu gewählt werden
  window.removeHighlight("breakPlayer");

  // Deaktiviere den Button für Zufallsteams, wenn heute bereits ein Match in der Historie steht
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const todayStr = `${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()}`;
  const hasTodayMatch = (window.stats || []).some(
    (g) => g && g.d && g.d.startsWith(todayStr),
  );
  const randomBtn = document.getElementById("btn-random-teams");
  if (randomBtn) {
    randomBtn.disabled = hasTodayMatch;
    randomBtn.style.opacity = hasTodayMatch ? "0.2" : "1";
    randomBtn.style.pointerEvents = hasTodayMatch ? "none" : "auto";
  }

  const ui11 = document.getElementById("ui-1-1");
  const ui22 = document.getElementById("ui-2-2");
  if (ui11) ui11.style.display = m === "1:1" ? "flex" : "none";
  if (ui22) ui22.style.display = m === "2:2" ? "flex" : "none";

  const n1 =
    m === "1:1"
      ? document.getElementById("p1").value
      : getTN(
          document.getElementById("t1p1").value,
          document.getElementById("t1p2").value,
        );
  const n2 =
    m === "1:1"
      ? document.getElementById("p2").value
      : getTN(
          document.getElementById("t2p1").value,
          document.getElementById("t2p2").value,
        );
  document.getElementById("btn-win1").innerText = n1 || "Spieler 1";
  document.getElementById("btn-win2").innerText = n2 || "Spieler 2";

  // Anstoßauswahl beim erneuten Befüllen erhalten, solange sie gültig ist.
  const b = document.getElementById("breakPlayer");
  const currentBreakPlayer = b.value; // Wert vor dem Leeren sichern
  b.innerHTML = '<option value="" selected disabled>Wählen</option>';
  const names = m === "1:1" ? [n1, n2] : [n1, n2];
  names.forEach((n) => {
    if (n && !n.includes("undefined")) b.options.add(new Option(n, n));
  });
  if (currentBreakPlayer && names.includes(currentBreakPlayer)) b.value = currentBreakPlayer;

  // Timer starten, wenn Anstoßspieler feststeht
  if (b.value && !window.matchTimerInterval && window.winnerNum === 0) {
    window.startMatchTimer();
  }

  const ready =
    m === "1:1"
      ? document.getElementById("p1").value &&
        document.getElementById("p2").value
      : document.getElementById("t1p1").value &&
        document.getElementById("t1p2").value &&
        document.getElementById("t2p1").value &&
        document.getElementById("t2p2").value;

  if (diceBtn) {
    diceBtn.disabled = window.breakLocked || !ready;
    diceBtn.style.opacity = window.breakLocked || !ready ? "0.3" : "1";
  }

  // Highlights entfernen, wenn Spieler gewählt wurden
  ["p1", "p2", "t1p1", "t1p2", "t2p1", "t2p2", "winType", "leftover"].forEach(
    (id) => {
      const el = document.getElementById(id);
      if (el && el.value) window.removeHighlight(id);
    },
  );

  if (typeof window.updateMatchProbability === "function")
    window.updateMatchProbability();
  window.renderMatchInsights?.();
  if (window.updateAvatarPreviews) window.updateAvatarPreviews();

  // Check if form is fully ready for "Speichern" cinematic glow
  const isFormComplete =
    (m === "1:1"
      ? document.getElementById("p1").value &&
        document.getElementById("p2").value
      : document.getElementById("t1p1").value &&
        document.getElementById("t1p2").value &&
        document.getElementById("t2p1").value &&
        document.getElementById("t2p2").value) &&
    document.getElementById("breakPlayer").value &&
    document.getElementById("winType").value &&
    document.getElementById("leftover").value !== "" &&
    document.getElementById("ballType1").value &&
    window.winnerNum !== 0;

  if (saveBtn) {
    if (isFormComplete) saveBtn.classList.add("btn-ready");
    else saveBtn.classList.remove("btn-ready");
  }
};

window.syncBallTypes = (n) => {
  const b1 = document.getElementById("ballType1");
  const b2 = document.getElementById("ballType2");
  if (n === 1) {
    if (b1.value === "Voll") b2.value = "Halb";
    else if (b1.value === "Halb") b2.value = "Voll";
  } else {
    if (b2.value === "Voll") b1.value = "Halb";
    else if (b2.value === "Halb") b1.value = "Voll";
  }
  if (b1.value) window.removeHighlight("ballType1");
  if (b2.value) window.removeHighlight("ballType2");
  if (typeof window.updateUI === "function") window.updateUI();
};

const faceRotations = {
  1: { x: 0, y: 0 },
  2: { x: 0, y: -90 },
  3: { x: 0, y: -180 },
  4: { x: 0, y: 90 },
  5: { x: -90, y: 0 },
  6: { x: 90, y: 0 },
};

let duelLastWinner = "";

window.calcBreak = () => {
  const m = document.getElementById("mode").value;
  let p1Name = "";
  let p2Name = "";
  let p1Avatars = [];
  let p2Avatars = [];

  if (m === "1:1") {
    p1Name = document.getElementById("p1").value;
    p2Name = document.getElementById("p2").value;
    if (!p1Name || !p2Name) {
      if (typeof window.openErrorModal === "function") {
        window.openErrorModal(
          "Bitte wähle beide Spieler aus, bevor gewürfelt wird!",
          ["p1", "p2"],
        );
      } else {
        alert("Bitte wähle beide Spieler aus, bevor gewürfelt wird!");
      }
      return;
    }
    p1Avatars = [p1Name];
    p2Avatars = [p2Name];
  } else {
    const t1p1 = document.getElementById("t1p1").value;
    const t1p2 = document.getElementById("t1p2").value;
    const t2p1 = document.getElementById("t2p1").value;
    const t2p2 = document.getElementById("t2p2").value;
    if (!t1p1 || !t1p2 || !t2p1 || !t2p2) {
      if (typeof window.openErrorModal === "function") {
        window.openErrorModal(
          "Bitte wähle alle 4 Team-Spieler aus, bevor gewürfelt wird!",
          ["t1p1", "t1p2", "t2p1", "t2p2"],
        );
      } else {
        alert("Bitte wähle alle 4 Team-Spieler aus, bevor gewürfelt wird!");
      }
      return;
    }
    p1Name = `${t1p1} & ${t1p2}`;
    p2Name = `${t2p1} & ${t2p2}`;
    p1Avatars = [t1p1, t1p2];
    p2Avatars = [t2p1, t2p2];
  }

  const getAvSrc = (n) => {
    return typeof window.safeGetAvatarUrl === "function"
      ? window.safeGetAvatarUrl(n)
      : typeof window.getAvatarUrl === "function"
        ? window.getAvatarUrl(n)
        : `avatars/${n}.webp`;
  };

  const renderAvatars = (containerId, names) => {
    const el = document.getElementById(containerId);
    if (!el) return;
    const size = names.length > 1 ? 40 : 52;
    el.innerHTML = names
      .map(
        (n) => `
      <img src="${getAvSrc(n)}" class="dice-avatar" style="width:${size}px; height:${size}px;" onerror="this.style.display='none'" alt="${n}" />
    `,
      )
      .join("");
  };

  renderAvatars("duelAvatarWrap1", p1Avatars);
  renderAvatars("duelAvatarWrap2", p2Avatars);

  const nameEl1 = document.getElementById("duelName1");
  const nameEl2 = document.getElementById("duelName2");
  if (nameEl1) nameEl1.textContent = p1Name;
  if (nameEl2) nameEl2.textContent = p2Name;

  const faceName1 = document.getElementById("chalkFaceName1");
  const faceName2 = document.getElementById("chalkFaceName2");
  if (faceName1) faceName1.textContent = p1Name;
  if (faceName2) faceName2.textContent = p2Name;

  const overlay = document.getElementById("diceDuelOverlay");
  const banner = document.getElementById("duelResultBanner");
  const subtitle = document.getElementById("duelSubtitle");
  const f1 = document.getElementById("fighter1");
  const f2 = document.getElementById("fighter2");
  const chalkCube = document.getElementById("chalkCube");
  const puff = document.getElementById("chalkPuff");

  if (!overlay) return;

  overlay.style.display = "flex";
  if (banner) {
    banner.style.opacity = "0";
    banner.style.transform = "translateY(10px)";
  }
  if (subtitle) subtitle.textContent = "Kreide wirbelt über das Tuch...";
  if (f1) f1.classList.remove("winner");
  if (f2) f2.classList.remove("winner");

  // Reset cube rotation
  if (chalkCube) {
    chalkCube.style.transition = "none";
    chalkCube.style.transform = "rotateX(0deg) rotateY(0deg)";
    void chalkCube.offsetWidth; // Trigger reflow
    chalkCube.classList.add("rolling");
  }

  // Kryptografisch fairer 50:50 Münzwurf
  const cryptoBuf = new Uint32Array(1);
  window.crypto.getRandomValues(cryptoBuf);
  const p1Wins = cryptoBuf[0] % 2 === 0;

  // 3D-Schrägwinkel auf dem Tisch (rotateX -18deg), damit der Würfel perfekt räumlich steht!
  // Front (P1): 22deg + 720deg (2 volle Umdrehungen) = 742deg
  // Back (P2): 202deg + 720deg = 922deg
  const targetY = p1Wins ? 742 : 922;

  requestAnimationFrame(() => {
    if (chalkCube) {
      chalkCube.style.transition =
        "transform 1.25s cubic-bezier(0.15, 0.9, 0.25, 1.15)";
      chalkCube.style.transform = `rotateX(-18deg) rotateY(${targetY}deg)`;
    }
  });

  setTimeout(() => {
    if (chalkCube) chalkCube.classList.remove("rolling");

    // Kreidestaub-Wölkchen beim Aufprall
    if (puff) {
      puff.classList.remove("active");
      void puff.offsetWidth;
      puff.classList.add("active");
    }

    const winner = p1Wins ? p1Name : p2Name;
    duelLastWinner = winner;

    if (p1Wins) {
      if (f1) f1.classList.add("winner");
    } else {
      if (f2) f2.classList.add("winner");
    }

    if (subtitle)
      subtitle.textContent = `Die Kreide entscheidet: ${winner} oben!`;
    const winTextEl = document.getElementById("duelWinnerText");
    if (winTextEl)
      winTextEl.textContent = `👑 ${winner} sichert sich den Anstoß!`;

    if (banner) {
      banner.style.opacity = "1";
      banner.style.transform = "translateY(0)";
    }

  }, 1250);
};

window.closeDuelOverlay = () => {
  const overlay = document.getElementById("diceDuelOverlay");
  if (overlay) overlay.style.display = "none";
  if (duelLastWinner) {
    const breakSel = document.getElementById("breakPlayer");
    if (breakSel) {
      breakSel.disabled = false;
      breakSel.value = duelLastWinner;
      breakSel.disabled = true;
    }
    window.removeHighlight("breakPlayer");
    window.startMatchTimer();
    window.breakLocked = true;

    // Deaktivieren nach dem Würfeln
    const diceBtn = document.getElementById("btn-breakcalc");
    if (diceBtn) {
      diceBtn.disabled = true;
      diceBtn.style.opacity = "0.3";
    }

    if (typeof window.updateAvatarPreviews === "function") {
      window.updateAvatarPreviews();
    }
  }
};
window.closeDiceModal = window.closeDuelOverlay;

window.requestDelete = (i) => {
  window.openDeleteConfirmModal(i);
};
window.updateMatchProbability = () => {
  const m = document.getElementById("mode").value;
  const b = document.getElementById("match-prob");
  const isReady =
    m === "1:1"
      ? document.getElementById("p1").value &&
        document.getElementById("p2").value
      : document.getElementById("t1p1").value &&
        document.getElementById("t1p2").value &&
        document.getElementById("t2p1").value &&
        document.getElementById("t2p2").value;

  if (!isReady || !b) {
    b.innerHTML = `<div style="color:#8e8e93; font-size:10px; text-align:center; padding:5px; font-weight:800;">Spieler wählen für Prognose</div>`;
    return;
  }

  const pIds = m === "1:1" ? ["p1", "p2"] : ["t1p1", "t1p2", "t2p1", "t2p2"];
  const pVals = pIds
    .map((id) => document.getElementById(id).value)
    .filter(Boolean);
  if (new Set(pVals).size !== pVals.length) {
    b.innerHTML = `<div style="color:var(--error); font-size:10px; text-align:center; padding:10px; font-weight:800;">⚠️ Doppelte Spieler gewählt!</div>`;
    return;
  }

  const elo =
    typeof window.computeEloRatings === "function"
      ? window.computeEloRatings(window.stats)
      : {};
  const getE = (p) => (elo[p] ? elo[p].elo : 1000);

  let r1, r2, n1, n2;
  if (m === "1:1") {
    n1 = document.getElementById("p1").value;
    n2 = document.getElementById("p2").value;
    r1 = getE(n1);
    r2 = getE(n2);
  } else {
    n1 =
      document.getElementById("t1p1").value +
      " & " +
      document.getElementById("t1p2").value;
    n2 =
      document.getElementById("t2p1").value +
      " & " +
      document.getElementById("t2p2").value;
    r1 =
      (getE(document.getElementById("t1p1").value) +
        getE(document.getElementById("t1p2").value)) /
      2;
    r2 =
      (getE(document.getElementById("t2p1").value) +
        getE(document.getElementById("t2p2").value)) /
      2;
  }

  const getBP = (searchStr) => {
    if (!searchStr) return null;
    const searchPlayers = searchStr
      .split(" & ")
      .map((s) => s.trim())
      .filter(Boolean);
    let vW = 0,
      hW = 0;
    window.stats.forEach((g) => {
      if (!g || !g.bt1 || !g.bt2 || !g.w) return;
      const p1A = (g.p1 || "")
        .split(" & ")
        .map((s) => s.trim())
        .filter(Boolean);
      const p2A = (g.p2 || "")
        .split(" & ")
        .map((s) => s.trim())
        .filter(Boolean);

      // Zähle Siege für JEDEN Spieler in der Auswahl einzeln (aggregiert)
      searchPlayers.forEach((p) => {
        if (p1A.includes(p) && g.w == 1) {
          if (g.bt1 === "Voll") vW++;
          else if (g.bt1 === "Halb") hW++;
        } else if (p2A.includes(p) && g.w == 2) {
          if (g.bt2 === "Voll") vW++;
          else if (g.bt2 === "Halb") hW++;
        }
      });
    });
    if (vW === hW || vW + hW < 1) return null;
    return vW > hW ? { t: "Voll", c: "#ffcc00" } : { t: "Halb", c: "#4FC3F7" };
  };

  const pref1 = getBP(n1),
    pref2 = getBP(n2);
  const prob1 = Math.round((1 / (1 + Math.pow(10, (r2 - r1) / 400))) * 100);
  const prob2 = 100 - prob1;

  const l1 = m === "1:1" ? n1 : "Team 1";
  const l2 = m === "1:1" ? n2 : "Team 2";

  const getBallIcon = (type) => {
    if (type === "Voll")
      return `<svg width="12" height="12" viewBox="0 0 24 24" style="margin-right:3px; display:inline-block; vertical-align:middle;"><circle cx="12" cy="12" r="11" fill="#ffcc00"/><circle cx="12" cy="12" r="11" fill="url(#gradV)"/><defs><radialGradient id="gradV" cx="30%" cy="30%" r="50%"><stop offset="0%" stop-color="white" stop-opacity="0.3"/><stop offset="100%" stop-color="black" stop-opacity="0.2"/></defs></svg>`;
    return `<svg width="12" height="12" viewBox="0 0 24 24" style="margin-right:3px; display:inline-block; vertical-align:middle;"><circle cx="12" cy="12" r="11" fill="white"/><path d="M1.5 8.5 A 11 11 0 0 0 1.5 15.5 L 22.5 15.5 A 11 11 0 0 0 22.5 8.5 Z" fill="#4FC3F7"/><circle cx="12" cy="12" r="11" fill="url(#gradH)"/><defs><radialGradient id="gradH" cx="30%" cy="30%" r="50%"><stop offset="0%" stop-color="white" stop-opacity="0.2"/><stop offset="100%" stop-color="black" stop-opacity="0.2"/></defs></svg>`;
  };

  const av1 = window.getAvatarUrl
    ? window.getAvatarUrl(n1)
    : `avatars/${n1}.webp`;
  const av2 = window.getAvatarUrl
    ? window.getAvatarUrl(n2)
    : `avatars/${n2}.webp`;
  const is1v1 = m === "1:1";

  const p1Tag = prob1 >= 50 ? "Favorit" : "Challenger";
  const p2Tag = prob2 >= 50 ? "Favorit" : "Challenger";

  b.className = "card vs-arena-card";
  b.innerHTML = `
    <!-- Oberer 2px Duell-Glanzstreifen (Gold zu Cyan) -->
    <div style="position: absolute; top: 0; left: 0; right: 0; height: 2px; background: linear-gradient(90deg, #ffcc00 0%, transparent 50%, #64d2ff 100%);"></div>

    <!-- Top Meta Bar -->
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
      <span style="color: #ffd60a; font-weight: 900; font-size: 9.5px; text-transform: uppercase; letter-spacing: 1px; display: flex; align-items: center; gap: 5px;">
        <span style="display: inline-block; width: 6px; height: 6px; border-radius: 50%; background: #ffcc00; box-shadow: 0 0 8px #ffcc00;"></span>
        LIVE ANALYSE
      </span>
      <span style="font-size: 10px; font-weight: 900; color: #fff; background: rgba(255,255,255,0.08); padding: 2px 8px; border-radius: 6px;">
        <span style="color: #ffcc00">${prob1}%</span> : <span style="color: #64d2ff">${prob2}%</span>
      </span>
    </div>

    <!-- Spieler Duell Zeile -->
    <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;">
      <!-- Spieler 1 -->
      <div style="display: flex; align-items: center; gap: 8px;">
        ${
          is1v1
            ? `<img src="${av1}" style="width: 34px; height: 34px; border-radius: 9px; object-fit: cover; border: 2px solid #ffcc00; box-shadow: 0 0 10px rgba(255, 204, 0, 0.35);" alt="${n1}" onerror="this.style.display='none'" />`
            : ""
        }
        <div>
          <div style="font-weight: 900; font-size: 12.5px; color: #fff; line-height: 1.1;">${l1}</div>
          <div style="font-size: 9.5px; font-weight: 800; color: #ffcc00; margin-top: 1px; display: flex; align-items: center; gap: 4px;">
            ${Math.round(r1)} ELO ${pref1 ? `· <span style="color:${pref1.c}; display: inline-flex; align-items: center;">${getBallIcon(pref1.t)}${pref1.t}</span>` : ""}
          </div>
        </div>
      </div>

      <!-- VS Badge -->
      <div style="padding: 3px 8px; border-radius: 8px; font-size: 9.5px; font-weight: 900; background: linear-gradient(90deg, rgba(255,204,0,0.2) 0%, rgba(100,210,255,0.2) 100%), #121622; border: 1px solid rgba(255, 255, 255, 0.2); color: #ffd60a; letter-spacing: 0.5px;">
        VS
      </div>

      <!-- Spieler 2 -->
      <div style="display: flex; align-items: center; gap: 8px; flex-direction: row-reverse; text-align: right;">
        ${
          is1v1
            ? `<img src="${av2}" style="width: 34px; height: 34px; border-radius: 9px; object-fit: cover; border: 2px solid #64d2ff; box-shadow: 0 0 10px rgba(100, 210, 255, 0.35);" alt="${n2}" onerror="this.style.display='none'" />`
            : ""
        }
        <div>
          <div style="font-weight: 900; font-size: 12.5px; color: #fff; line-height: 1.1;">${l2}</div>
          <div style="font-size: 9.5px; font-weight: 800; color: #64d2ff; margin-top: 1px; display: flex; align-items: center; gap: 4px; justify-content: flex-end;">
            ${Math.round(r2)} ELO ${pref2 ? `· <span style="color:${pref2.c}; display: inline-flex; align-items: center;">${getBallIcon(pref2.t)}${pref2.t}</span>` : ""}
          </div>
        </div>
      </div>
    </div>

    <!-- Dual-Energy Duell-Balken -->
    <div style="height: 10px; border-radius: 6px; background: rgba(0, 0, 0, 0.6); border: 1px solid rgba(255, 255, 255, 0.12); position: relative; overflow: hidden; display: flex; margin-bottom: 6px;">
      <!-- P1 Gold Energy -->
      <div style="width: ${prob1}%; height: 100%; background: linear-gradient(90deg, #ff9500 0%, #ffd60a 100%); box-shadow: 0 0 12px rgba(255, 214, 10, 0.4); position: relative; transition: width 0.6s ease;"></div>
      <!-- Laser Clash Divider -->
      <div style="position: absolute; left: ${prob1}%; top: 0; bottom: 0; width: 2px; background: #fff; box-shadow: 0 0 8px #fff, 0 0 14px #ffd60a; transform: translateX(-50%); z-index: 5;"></div>
      <!-- P2 Cyan Energy -->
      <div style="width: ${prob2}%; height: 100%; background: linear-gradient(90deg, #0a84ff 0%, #64d2ff 100%); box-shadow: 0 0 12px rgba(100, 210, 255, 0.4); transition: width 0.6s ease;"></div>
    </div>

    <!-- Quoten / Textzeile unten -->
    <div style="display: flex; justify-content: space-between; align-items: center;">
      <div style="font-size: 11px; font-weight: 900; color: #ffcc00; display: flex; align-items: center; gap: 4px;">
        <span>${prob1 >= 50 ? "👑 " : ""}${l1}: ${prob1}%</span>
        <span style="font-size: 8.5px; opacity: 0.8; font-weight: 700; background: rgba(255,204,0,0.15); padding: 1px 5px; border-radius: 4px;">${p1Tag}</span>
      </div>
      <div style="font-size: 11px; font-weight: 900; color: #64d2ff; display: flex; align-items: center; gap: 4px;">
        <span style="font-size: 8.5px; opacity: 0.8; font-weight: 700; background: rgba(100,210,255,0.15); padding: 1px 5px; border-radius: 4px;">${p2Tag}</span>
        <span>${prob2 >= 50 ? "👑 " : ""}${l2}: ${prob2}%</span>
      </div>
    </div>
  `;
};

window.openConfirmationModal = () => {
  const m = document.getElementById("mode").value;
  let n1, n2;

  if (m === "1:1") {
    n1 = document.getElementById("p1").value;
    n2 = document.getElementById("p2").value;
  } else {
    const t1p1 = document.getElementById("t1p1").value;
    const t1p2 = document.getElementById("t1p2").value;
    const t2p1 = document.getElementById("t2p1").value;
    const t2p2 = document.getElementById("t2p2").value;
    n1 = [t1p1, t1p2].filter(Boolean).join(" & ");
    n2 = [t2p1, t2p2].filter(Boolean).join(" & ");
  }

  const winnerName = window.winnerNum === 1 ? n1 : n2;
  const loserName = window.winnerNum === 1 ? n2 : n1;
  const breakPlayer = document.getElementById("breakPlayer").value;
  const winType = document.getElementById("winType").value;
  const leftover = document.getElementById("leftover").value;

  const summaryEl = document.getElementById("confirmation-summary");
  summaryEl.innerHTML = `
                <ul>
                    <li><span>Gewinner</span> <b style="color:#34c759;">${winnerName}</b></li>
                    <li><span>Verlierer</span> <b style="color:#ff3b30;">${loserName}</b></li>
                    <li><span>Anstoß</span> <b style="color:var(--accent);">${breakPlayer}</b></li>
                    <li><span>Sieg-Art</span> <b>${winType}</b></li>
                    <li><span>Restkugeln</span> <b>${leftover}</b></li>
                </ul>
            `;

  document.getElementById("resultModal").style.display = "none";
  document.getElementById("confirmationModal").style.display = "flex";
};

window.closeConfirmationModal = () => {
  document.getElementById("confirmationModal").style.display = "none";
};

window.saveFromConfirmation = () => {
  window.closeConfirmationModal();
  window.doSave();
};

// --- NEUE, ROBUSTE LOGIK FÜR ERGEBNIS-MODAL ---

// Öffnet das Ergebnis-Modal mit allen Auswahloptionen auf einmal
window.openResultModal = () => {
  const winnerName =
    window.winnerNum === 1
      ? document.getElementById("p1").value ||
        [
          document.getElementById("t1p1").value,
          document.getElementById("t1p2").value,
        ]
          .filter(Boolean)
          .join(" & ")
      : document.getElementById("p2").value ||
        [
          document.getElementById("t2p1").value,
          document.getElementById("t2p2").value,
        ]
          .filter(Boolean)
          .join(" & ");

  const ballLabel = document.getElementById("winnerBallTypeLabel");
  if (ballLabel)
    ballLabel.innerText = `Gewinner-Kugel auswählen für ${winnerName}`;

  const resultModal = document.getElementById("resultModal");
  if (resultModal) {
    resultModal.style.display = "flex";
  }
  window.clearResultModalSelections();
  document.querySelectorAll(".result-step").forEach((s) => {
    s.classList.add("active");
  });
};

// Schließt das Modal und setzt die Gewinnerauswahl zurück, falls abgebrochen wird
window.closeResultModal = () => {
  document.getElementById("resultModal").style.display = "none";
  // Nur zurücksetzen, wenn der Prozess wirklich abgebrochen wird
  window.winnerNum = 0;
  document
    .querySelectorAll(".win-btn")
    .forEach((btn) => btn.classList.remove("selected"));
  window.clearResultModalSelections();
};

// Navigiert zwischen den Schritten im Modal
window.resultGoToStep = (stepNum) => {
  document
    .querySelectorAll(".result-step")
    .forEach((s) => s.classList.remove("active"));
  const targetStep =
    document.getElementById(`result-step-${stepNum}-balls`) ||
    document.getElementById(`result-step-${stepNum}-wintype`) ||
    document.getElementById(`result-step-${stepNum}-leftover`);
  if (targetStep) targetStep.classList.add("active");
};

window.clearResultModalSelections = () => {
  document
    .querySelectorAll("#modal-ball-type-selector .ball-type-btn")
    .forEach((btn) => btn.classList.remove("selected"));
  document
    .querySelectorAll("#modal-winType-chips .win-type-chip")
    .forEach((chip) => chip.classList.remove("selected"));
  document
    .querySelectorAll("#modal-leftover-grid .billiard-ball")
    .forEach((btn) => btn.classList.remove("selected"));
  const leftover = document.getElementById("leftover");
  if (leftover) leftover.value = "";
  const label = document.getElementById("modal-leftover-grid-selection-label");
  if (label) label.textContent = "Bitte Restkugeln auswählen";
};

window.clearResultModalCategory = (category) => {
  if (category === "ball") {
    document
      .querySelectorAll("#modal-ball-type-selector .ball-type-btn")
      .forEach((btn) => btn.classList.remove("selected"));
  } else if (category === "win") {
    document
      .querySelectorAll("#modal-winType-chips .win-type-chip")
      .forEach((chip) => chip.classList.remove("selected"));
  } else if (category === "leftover") {
    document
      .querySelectorAll("#modal-leftover-grid .billiard-ball")
      .forEach((btn) => btn.classList.remove("selected"));
  }
};

window.selectBallTypeInModal = (type) => {
  const winnerSelectId = window.winnerNum === 1 ? "ballType1" : "ballType2";
  const loserSelectId = window.winnerNum === 1 ? "ballType2" : "ballType1";
  document.getElementById(winnerSelectId).value = type;
  document.getElementById(loserSelectId).value =
    type === "Voll" ? "Halb" : "Voll";
  window.clearResultModalCategory("ball");
  document
    .querySelectorAll("#modal-ball-type-selector .ball-type-btn")
    .forEach((btn) => {
      if (btn.textContent?.trim().includes(type)) btn.classList.add("selected");
    });
};
window.selectWinTypeInModal = (winType) => {
  document.getElementById("winType").value = winType;
  window.clearResultModalCategory("win");
  document
    .querySelectorAll("#modal-winType-chips .win-type-chip")
    .forEach((chip) => {
      if (
        chip.textContent
          ?.trim()
          .includes(winType.replace("Gegner-Fehler: ", "Foul: "))
      ) {
        chip.classList.add("selected");
      }
    });
};

window.selectLeftoverInModal = (num) => {
  document.getElementById("leftover").value = num;
  window.clearResultModalCategory("leftover");
  document
    .querySelectorAll("#modal-leftover-grid .billiard-ball")
    .forEach((btn, idx) => {
      btn.classList.toggle("selected", idx === num);
    });
  const label = document.getElementById("modal-leftover-grid-selection-label");
  if (label) {
    label.textContent =
      num === 0
        ? "Aktuell gewählt: 0 Restkugeln (Volles Abräumen)"
        : `Aktuell gewählt: ${num} Restkugel${num > 1 ? "n" : ""} auf dem Tisch`;
  }
};

window.renderBilliardRack = (container, onSelectFnName) => {
  if (!container) return;
  const containerId = container.id || "rack";
  const labelId = `${containerId}-selection-label`;

  container.innerHTML = `
    <div class="rack-felt-table">
      <div class="rack-felt-title">🟢 Tisch-Restkugeln des Verlierers beim Lochstoß der 8</div>
      <div class="billiard-rack">
        <button type="button" class="billiard-ball ball-0" onclick="${onSelectFnName}(0)" title="0 Restkugeln">
          0
        </button>
        ${[1, 2, 3, 4, 5, 6, 7]
          .map(
            (n) => `
          <button type="button" class="billiard-ball ball-${n}" onclick="${onSelectFnName}(${n})" title="${n} Restkugeln">
            <div class="number-circle">${n}</div>
          </button>`,
          )
          .join("")}
      </div>
      <div id="${labelId}" class="rack-selection-label">
        Bitte Restkugeln auswählen
      </div>
    </div>
  `;
};

window.saveMatchFromModal = async () => {
  const resultModal = document.getElementById("resultModal");
  if (resultModal) resultModal.style.display = "none";
  await window.doSave();
};

// --- NEUE LOGIK FÜR INTUITIVE ERGEBNIS-ERFASSUNG ---
window.initResultUI = () => {
  // Populate the hidden ball type selects
  ["ballType1", "ballType2"].forEach((id) => {
    const select = document.getElementById(id);
    if (select) {
      select.innerHTML =
        '<option value="Voll">Voll</option><option value="Halb">Halb</option>';
      select.value = ""; // Reset selection
    }
  });
  const ballSelector = document.getElementById("ball-type-selector");
  if (ballSelector) {
    ballSelector.innerHTML = `
                    <div class="ball-type-btn" onclick="window.selectBallType('Voll')">🟡 Voll</div>
                    <div class="ball-type-btn" onclick="window.selectBallType('Halb')">🔵 Halb</div>
                `;
  }
  const modalBallSelector = document.getElementById("modal-ball-type-selector");
  if (modalBallSelector) {
    modalBallSelector.innerHTML = `
                    <div class="ball-type-btn" onclick="window.selectBallTypeInModal('Voll')">🟡 Voll</div>
                    <div class="ball-type-btn" onclick="window.selectBallTypeInModal('Halb')">🔵 Halb</div>
                `;
  }
  const winTypeSelect = document.getElementById("winType");
  if (winTypeSelect) {
    const winTypes = [
      "Regulär (8er gelocht)",
      "Gegner-Fehler: 8er zu früh",
      "Gegner-Fehler: 8er falsches Loch",
      "Gegner-Fehler: Foul bei der 8",
    ];
    winTypeSelect.innerHTML = ""; // Clear existing options
    winTypes.forEach((wt) => winTypeSelect.options.add(new Option(wt, wt)));
  }
  const winTypeContainer = document.getElementById("winType-chips");
  if (winTypeContainer) {
    const winTypes = [
      "Regulär (8er gelocht)",
      "Gegner-Fehler: 8er zu früh",
      "Gegner-Fehler: 8er falsches Loch",
      "Gegner-Fehler: Foul bei der 8",
    ];
    winTypeContainer.innerHTML = winTypes
      .map(
        (wt) =>
          `<div class="win-type-chip" onclick="window.selectWinType(this, '${wt}')">${wt.replace("Gegner-Fehler: ", "Foul: ")}</div>`,
      )
      .join("");
  }
  const modalWinTypeContainer = document.getElementById("modal-winType-chips");
  if (modalWinTypeContainer) {
    const winTypes = [
      "Regulär (8er gelocht)",
      "Gegner-Fehler: 8er zu früh",
      "Gegner-Fehler: 8er falsches Loch",
      "Gegner-Fehler: Foul bei der 8",
    ];
    modalWinTypeContainer.innerHTML = winTypes
      .map(
        (wt) =>
          `<div class="win-type-chip" onclick="window.selectWinTypeInModal('${wt}')">${wt.replace("Gegner-Fehler: ", "Foul: ")}</div>`,
      )
      .join("");
  }
  const leftoverGrid = document.getElementById("modal-leftover-grid");
  if (leftoverGrid) {
    window.renderBilliardRack(leftoverGrid, "window.selectLeftoverInModal");
  }
};

window.updateLeftover = (change) => {
  const input = document.getElementById("leftover");
  let newVal = Math.max(0, Math.min(7, (parseInt(input.value) || 0) + change));
  input.value = newVal;
  window.updateUI();
};

// --- MATCH BEARBEITEN (EDIT) CONTROLLER LOGIK ---
window.editingMatchIndex = -1;
window.editWinnerNum = 0;

window.openEditCurrentMatch = () => {
  if (
    typeof window.currentViewingMatchIndex === "number" &&
    window.currentViewingMatchIndex >= 0
  ) {
    const target = window.currentViewingMatchTarget;
    if (!target || target.mode !== window.currentAppMode ||
        target.index !== window.currentViewingMatchIndex ||
        JSON.stringify(window.stats?.[target.index]) !== target.match) {
      window.closeMatchDetailsModal();
      window.openErrorModal?.("Das Spiel wurde zwischenzeitlich geändert. Bitte erneut aus der Liste auswählen.");
      return;
    }
    window.closeMatchDetailsModal();
    window.openEditMatchModal(target.index);
  }
};

window.closeEditMatchModal = () => {
  const modal = document.getElementById("editMatchModal");
  if (modal) modal.style.display = "none";
  window.editingMatchIndex = -1;
  window.editWinnerNum = 0;
};

window.openEditMatchModal = (index) => {
  window.editingMatchIndex = index;
  const g = window.stats && window.stats[index];
  if (!g) return;
  window.editingMatchTarget = { mode: window.currentAppMode, index, match: JSON.parse(JSON.stringify(g)) };

  const dateInfoEl = document.getElementById("edit-match-date-info");
  if (dateInfoEl) dateInfoEl.innerText = g.d || "";

  // Dropdowns befüllen
  document.querySelectorAll(".edit-player-sel").forEach((s) => {
    s.innerHTML = '<option disabled value="">Wählen</option>';
    (window.spieler || []).forEach((p) => s.options.add(new Option(p, p)));
  });

  const mode = g.m || "1:1";
  const modeSelect = document.getElementById("edit-mode");
  if (modeSelect) modeSelect.value = mode;

  if (mode === "1:1") {
    const p1El = document.getElementById("edit-p1");
    const p2El = document.getElementById("edit-p2");
    if (p1El) p1El.value = g.p1 || "";
    if (p2El) p2El.value = g.p2 || "";
  } else {
    const t1 = (g.p1 || "").split(" & ").map((s) => s.trim());
    const t2 = (g.p2 || "").split(" & ").map((s) => s.trim());
    const t1p1 = document.getElementById("edit-t1p1");
    const t1p2 = document.getElementById("edit-t1p2");
    const t2p1 = document.getElementById("edit-t2p1");
    const t2p2 = document.getElementById("edit-t2p2");
    if (t1p1) t1p1.value = t1[0] || "";
    if (t1p2) t1p2.value = t1[1] || "";
    if (t2p1) t2p1.value = t2[0] || "";
    if (t2p2) t2p2.value = t2[1] || "";
  }

  // Win-Types initialisieren
  const winTypes = [
    "Regulär (8er gelocht)",
    "Gegner-Fehler: 8er zu früh",
    "Gegner-Fehler: 8er falsches Loch",
    "Gegner-Fehler: Foul bei der 8",
  ];
  const winTypeCont = document.getElementById("edit-winType-chips");
  if (winTypeCont) {
    winTypeCont.innerHTML = winTypes
      .map(
        (wt) =>
          `<div class="win-type-chip" onclick="window.selectEditWinType('${wt}')">${wt.replace("Gegner-Fehler: ", "Foul: ")}</div>`,
      )
      .join("");
  }

  // Leftover Grid initialisieren
  const leftoverGrid = document.getElementById("edit-leftover-grid");
  if (leftoverGrid) {
    window.renderBilliardRack(leftoverGrid, "window.selectEditLeftover");
  }

  // Gewinner setzen
  window.selectEditWinner(parseInt(g.w) || 1);

  // Kugeltyp setzen
  const winnerBall = g.w == 1 ? g.bt1 : g.bt2;
  window.selectEditBallType(winnerBall || "Voll");

  // Sieg-Art setzen
  window.selectEditWinType(g.t || winTypes[0]);

  // Restkugeln setzen
  window.selectEditLeftover(g.l !== undefined ? parseInt(g.l) : 0);

  // Anstoß setzen
  window.updateEditUI();
  const breakSel = document.getElementById("edit-breakPlayer");
  if (breakSel && g.a) breakSel.value = g.a;

  if (typeof window.updateModeVisuals === "function") {
    window.updateModeVisuals();
  }

  const modal = document.getElementById("editMatchModal");
  if (modal) modal.style.display = "flex";
};

window.updateEditUI = () => {
  const mode = document.getElementById("edit-mode")?.value || "1:1";
  const ui11 = document.getElementById("edit-ui-1-1");
  const ui22 = document.getElementById("edit-ui-2-2");
  if (ui11) ui11.style.display = mode === "1:1" ? "flex" : "none";
  if (ui22) ui22.style.display = mode === "2:2" ? "flex" : "none";

  const n1 =
    mode === "1:1"
      ? document.getElementById("edit-p1")?.value || ""
      : [
          document.getElementById("edit-t1p1")?.value,
          document.getElementById("edit-t1p2")?.value,
        ]
          .filter(Boolean)
          .join(" & ");

  const n2 =
    mode === "1:1"
      ? document.getElementById("edit-p2")?.value || ""
      : [
          document.getElementById("edit-t2p1")?.value,
          document.getElementById("edit-t2p2")?.value,
        ]
          .filter(Boolean)
          .join(" & ");

  const btn1 = document.getElementById("edit-btn-win1");
  const btn2 = document.getElementById("edit-btn-win2");
  if (btn1) btn1.innerText = n1 || "Spieler 1";
  if (btn2) btn2.innerText = n2 || "Spieler 2";

  const breakSel = document.getElementById("edit-breakPlayer");
  if (breakSel) {
    const currentBreak = breakSel.value;
    breakSel.innerHTML = '<option value="" disabled selected>Wählen</option>';
    [n1, n2].forEach((n) => {
      if (n && !n.includes("undefined")) breakSel.options.add(new Option(n, n));
    });
    if (
      currentBreak &&
      Array.from(breakSel.options).some((o) => o.value === currentBreak)
    ) {
      breakSel.value = currentBreak;
    }
  }

  const winnerName = window.editWinnerNum === 1 ? n1 : n2;
  const label = document.getElementById("edit-ballType-label");
  if (label) {
    label.innerText = `Kugel-Typ für ${winnerName || "Gewinner"}`;
  }
};

window.selectEditWinner = (num) => {
  window.editWinnerNum = num;
  document
    .getElementById("edit-btn-win1")
    ?.classList.toggle("selected", num === 1);
  document
    .getElementById("edit-btn-win2")
    ?.classList.toggle("selected", num === 2);
  window.updateEditUI();
};

window.selectEditBallType = (type) => {
  const winnerSelectId =
    window.editWinnerNum === 1 ? "edit-ballType1" : "edit-ballType2";
  const loserSelectId =
    window.editWinnerNum === 1 ? "edit-ballType2" : "edit-ballType1";

  const winInput = document.getElementById(winnerSelectId);
  const loseInput = document.getElementById(loserSelectId);
  if (winInput) winInput.value = type;
  if (loseInput) loseInput.value = type === "Voll" ? "Halb" : "Voll";

  document
    .getElementById("edit-ball-voll")
    ?.classList.toggle("selected", type === "Voll");
  document
    .getElementById("edit-ball-halb")
    ?.classList.toggle("selected", type === "Halb");
};

window.selectEditWinType = (winType) => {
  const input = document.getElementById("edit-winType");
  if (input) input.value = winType;
  document
    .querySelectorAll("#edit-winType-chips .win-type-chip")
    .forEach((chip) => {
      chip.classList.toggle(
        "selected",
        chip.textContent.trim() ===
          winType.replace("Gegner-Fehler: ", "Foul: "),
      );
    });
};

window.selectEditLeftover = (num) => {
  const input = document.getElementById("edit-leftover");
  if (input) input.value = num;
  document
    .querySelectorAll("#edit-leftover-grid .billiard-ball")
    .forEach((btn, idx) => {
      btn.classList.toggle("selected", idx === num);
    });
  const label = document.getElementById("edit-leftover-grid-selection-label");
  if (label) {
    label.textContent =
      num === 0
        ? "Aktuell gewählt: 0 Restkugeln (Volles Abräumen)"
        : `Aktuell gewählt: ${num} Restkugel${num > 1 ? "n" : ""} auf dem Tisch`;
  }
};

window.saveEditedMatch = async () => {
  if (window.offlineState && !window.offlineState.canWrite()) return;
  if (window.matchWriteInProgress) return;
  if (window.editingMatchIndex === -1 || window.editingMatchIndex === undefined)
    return;

  const mode = document.getElementById("edit-mode")?.value || "1:1";
  let p1, p2;

  if (mode === "1:1") {
    p1 = document.getElementById("edit-p1")?.value;
    p2 = document.getElementById("edit-p2")?.value;
  } else {
    const t1p1 = document.getElementById("edit-t1p1")?.value;
    const t1p2 = document.getElementById("edit-t1p2")?.value;
    const t2p1 = document.getElementById("edit-t2p1")?.value;
    const t2p2 = document.getElementById("edit-t2p2")?.value;
    p1 = [t1p1, t1p2].filter(Boolean).join(" & ");
    p2 = [t2p1, t2p2].filter(Boolean).join(" & ");
  }

  if (mode === "2:2" && ["edit-t1p1", "edit-t1p2", "edit-t2p1", "edit-t2p2"].some((id) => !document.getElementById(id)?.value)) {
    window.openErrorModal?.("Bitte für beide Teams jeweils zwei Spieler auswählen.");
    return;
  }

  const playerIds = mode === "1:1"
    ? ["edit-p1", "edit-p2"]
    : ["edit-t1p1", "edit-t1p2", "edit-t2p1", "edit-t2p2"];
  const selectedPlayers = playerIds.map((id) => document.getElementById(id)?.value).filter(Boolean);
  if (new Set(selectedPlayers).size !== selectedPlayers.length) {
    window.openErrorModal?.("Jeder Spieler darf nur einmal ausgewählt werden.");
    return;
  }

  const breakPlayer = document.getElementById("edit-breakPlayer")?.value;
  const ballType1 = document.getElementById("edit-ballType1")?.value;
  const ballType2 = document.getElementById("edit-ballType2")?.value;
  const winType = document.getElementById("edit-winType")?.value;
  const leftover = document.getElementById("edit-leftover")?.value;

  if (
    !p1 ||
    !p2 ||
    !window.editWinnerNum ||
    !breakPlayer ||
    !ballType1 ||
    !ballType2 ||
    !winType ||
    leftover === ""
  ) {
    if (window.openErrorModal) {
      window.openErrorModal(
        "Bitte alle Pflichtfelder für das Match ausfüllen.",
      );
    }
    return;
  }

  const target = window.editingMatchTarget;
  if (!target || target.mode !== window.currentAppMode) {
    window.openErrorModal?.("Die Liga wurde gewechselt. Bitte das Spiel erneut auswählen.");
    return;
  }
  const oldMatch = target.match;
  const updatedMatch = {
    ...oldMatch,
    m: mode,
    p1: p1,
    p2: p2,
    w: window.editWinnerNum,
    t: winType,
    a: breakPlayer,
    l: parseInt(leftover, 10),
    bt1: ballType1,
    bt2: ballType2,
  };

  window.matchWriteInProgress = true;
  let saved = false;
  try {
    if (typeof window.changeStoredMatch !== "function") throw new Error("Die Verbindung ist nicht bereit.");
    await window.changeStoredMatch(target.mode, target.index, target.match, updatedMatch);
    saved = true;

    if (typeof window.recalculateAndRender === "function") {
      window.recalculateAndRender();
    }
    if (typeof window.updateAllViews === "function") {
      window.updateAllViews();
    }

    window.closeEditMatchModal();
    if (window.closeMatchDetailsModal) window.closeMatchDetailsModal();
    if (window.openSuccessModal) window.openSuccessModal();
  } catch (err) {
    console.error("Error saving edited match:", err);
    if (window.openErrorModal) {
      window.openErrorModal(
        saved ? "Das Match wurde gespeichert, aber die Anzeige konnte nicht vollständig aktualisiert werden. Bitte die Seite neu laden." : "Fehler beim Aktualisieren des Matches:\n" + err.message,
      );
    }
  } finally {
    window.matchWriteInProgress = false;
  }
};

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => {
    if (typeof window.updateShotClockUI === "function")
      window.updateShotClockUI();
  });
} else {
  if (typeof window.updateShotClockUI === "function")
    window.updateShotClockUI();
}
