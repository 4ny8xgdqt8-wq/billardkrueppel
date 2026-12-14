const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync("js/stats-renderer.js", "utf8");
const definition = source.split("\n").find((line) => line.startsWith("const escapePlayerHtml ="));
const escape = vm.runInNewContext(`${definition}\nescapePlayerHtml`);

test("Namen bleiben in HTML-Text und Attributen unschädlich", () => {
  assert.equal(escape(`O'Neil & <img src=x onerror="alert(1)">`),
    "O&#39;Neil &amp; &lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
});

test("normaler Spielername wird unverändert ausgegeben", () => {
  assert.equal(escape("Jörg Müller"), "Jörg Müller");
});
