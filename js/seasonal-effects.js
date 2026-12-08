/* Dezente saisonale Dekoration, ohne Einfluss auf Eingaben und Daten. */
(() => {
  function seasonFor(date) {
    const today = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const christmas = new Date(today.getFullYear(), 11, 25);
    const advent = new Date(today.getFullYear(), 11, 25 - ((christmas.getDay() || 7) + 21));
    const christmasEnd = new Date(today.getFullYear(), 11, 26);
    return today >= advent && today <= christmasEnd ? "christmas" : "";
  }

  let currentSeason = null;
  let midnightTimer;
  function updateSeason() {
    const now = new Date();
    const season = seasonFor(now);
    const app = document.querySelector(".app-container");
    if (!app) return;
    if (season !== currentSeason) {
      app.querySelector(".seasonal-decoration")?.remove();
      currentSeason = season;
      app.classList.toggle("seasonal-christmas-active", season === "christmas");
      if (season) {
        const layer = document.createElement("div");
        layer.className = `seasonal-decoration seasonal-${season}`;
        layer.setAttribute("aria-hidden", "true");
        if (season === "christmas") {
          const landscape = document.createElement("div");
          landscape.className = "seasonal-winter-landscape";
          layer.appendChild(landscape);
          for (let i = 0; i < 30; i++) {
            const flake = document.createElement("span");
            flake.className = "seasonal-snowflake";
            flake.textContent = "❄";
            flake.style.setProperty("--snow-x", `${2 + ((i * 37) % 96)}%`);
            flake.style.setProperty("--snow-delay", `${-((i * 13) % 24)}s`);
            flake.style.setProperty("--snow-duration", `${13 + (i % 6) * 2}s`);
            flake.style.setProperty("--snow-size", `${6 + ((i * 7) % 15)}px`);
            layer.appendChild(flake);
          }
        }
        app.appendChild(layer);
      }
    }
    clearTimeout(midnightTimer);
    const nextDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    midnightTimer = setTimeout(updateSeason, nextDay - now + 100);
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) updateSeason(); });
  updateSeason();
})();
