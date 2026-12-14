const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync("js/firebase-service.js", "utf8");
const code = source.slice(source.indexOf("function stableValue"), source.indexOf('window.addEventListener("online"'));

function setup() {
  const first = { d: "01.12.2026, 12:00", p1: "A", p2: "B", w: 1 };
  const second = { d: "01.12.2026, 12:01", p1: "A", p2: "B", w: 1 };
  let stats = [first, second];
  let daily = { days: { "2026-12-01": { A: ["two"] }, "2026-11-30": { B: ["old"] } } };
  const window = {
    currentAppMode: "main", stats, dailyAchivs: daily,
    processData: (matches) => ({ pData: { A: { wins: matches.filter((m) => m.w === 1).length } } }),
    dailyFamePool: [{ t: "two", cond: (data) => data.wins >= 2 }], dailyShamePool: [],
  };
  const context = {
    window, db: {}, console, doc: (_db, _collection, name) => name,
    runTransaction: async (_db, callback) => {
      const writes = [];
      const result = await callback({
        get: async (ref) => ({ exists: () => true, data: () => ref === "stats" ? { matches: stats } : daily }),
        set: (ref, value) => writes.push([ref, value]),
      });
      for (const [ref, value] of writes) {
        if (ref === "stats") stats = value.matches;
        else daily = value;
      }
      return result;
    },
  };
  vm.runInNewContext(code, context);
  return { window, first, second, current: () => ({ stats, daily }) };
}

test("Löschen aktualisiert nur den betroffenen Tag", async () => {
  const state = setup();
  await state.window.changeStoredMatch("main", 1, state.second, null);
  assert.equal(state.current().stats.length, 1);
  assert.equal(state.current().daily.days["2026-12-01"], undefined);
  assert.deepEqual(state.current().daily.days["2026-11-30"], { B: ["old"] });
});

test("Bearbeiten berechnet Tageserfolge neu", async () => {
  const state = setup();
  await state.window.changeStoredMatch("main", 1, state.second, { ...state.second, w: 2 });
  assert.equal(state.current().stats[1].w, 2);
  assert.equal(state.current().daily.days["2026-12-01"], undefined);
});

test("gleichzeitige Änderung wird abgewiesen, ohne Daten zu überschreiben", async () => {
  const state = setup();
  await assert.rejects(state.window.changeStoredMatch("main", 1, { ...state.second, w: 2 }, null), /zwischenzeitlich geändert/);
  assert.equal(state.current().stats.length, 2);
  assert.deepEqual(state.current().daily.days["2026-12-01"], { A: ["two"] });
});
