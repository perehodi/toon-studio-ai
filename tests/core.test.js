import { test } from "node:test";
import assert from "node:assert/strict";
import { directPrompt } from "../src/prompt-director.js";
import {
  emptyProject,
  blankScene,
  validateProject,
  importProject,
  speechForScene,
} from "../src/project.js";
import {
  loadCurrent,
  saveCurrent,
  archiveProject,
  listHistory,
  CURRENT_KEY,
  HISTORY_KEY,
  LEGACY_KEY,
} from "../src/storage.js";
const memory = () => {
  const map = new Map();
  return {
    getItem: (k) => map.get(k) || null,
    setItem: (k, v) => map.set(k, v),
  };
};

test("new workspace contains no story, cast, room or objects", () => {
  const p = emptyProject();
  assert.deepEqual(p.characters, []);
  assert.deepEqual(p.locations, []);
  assert.deepEqual(p.scenes, []);
  validateProject(p);
});
test("generated diverse descriptions are silent and do not invent content", () => {
  for (let i = 0; i < 80; i++) {
    const raw = `Объект-${i} движется через пространство-${i * i}. Камера следует за ним!`;
    const p = directPrompt(raw);
    assert.equal(p.prompt, raw);
    assert.equal(p.scenes.length, 1);
    assert.equal(p.scenes[0].description, raw);
    assert.equal(p.scenes[0].text, "");
    assert.equal(speechForScene(p.scenes[0]), null);
    assert.deepEqual(p.characters, []);
    assert.deepEqual(p.locations, []);
    assert.equal(p.scenes[0].actor, null);
    assert.equal(p.scenes[0].action, "idle");
  }
});
test("speech boundaries preserve sentences, quoted actions stay silent", () => {
  const p = directPrompt(
    "Камера: общий план.\nПилот: «Стой! Где мы? Пойдём.» Он закрывает дверь.\nРассказчик: Прошёл час. Стало темнее.",
  );
  assert.equal(speechForScene(p.scenes[0]), null);
  assert.deepEqual(speechForScene(p.scenes[1]), {
    speaker: p.characters[0].id,
    text: "Стой! Где мы? Пойдём.",
  });
  assert.equal(p.scenes[1].description, "Он закрывает дверь.");
  assert.equal(speechForScene(p.scenes[2]).text, "Прошёл час. Стало темнее.");
});
test("unquoted character lines and stage directions require explicit review", () => {
  const p = directPrompt(
    "Механик: Где ключ?\nЗвук: раскат грома\nЛиса: «(шёпотом) Идём»\nНадпись: ПУСК",
  );
  for (const scene of p.scenes) assert.equal(speechForScene(scene), null);
  const s = p.scenes[0];
  s.speechApproved = true;
  assert.equal(speechForScene(s).text, "Где ключ?");
  s.speaker = "none";
  assert.equal(speechForScene(s), null);
});
test("one speaker identity within project, new IDs and content across projects", () => {
  const p = directPrompt("Облако: «Я плыву».\nОБЛАКО: «Я вернулось».");
  assert.equal(p.characters.length, 1);
  assert.equal(p.characters[0].visualStatus, "unresolved");
  assert.equal(p.scenes[0].speaker, p.scenes[1].speaker);
  assert.deepEqual(p.scenes[0].characterIds, []); // A voice does not imply a visible human.
  const q = directPrompt("Корабль движется в тумане");
  assert.deepEqual(q.characters, []);
  const r = directPrompt("Облако: «Новая история»");
  assert.notEqual(r.characters[0].id, p.characters[0].id);
});
test("technical labels, CRLF, emoji, quotes without speaker remain descriptions", () => {
  for (const line of [
    "Сцена 2: Пустыня",
    "Освещение: холодное",
    "«Это надпись»",
    "🚀 летит",
    "Звук: «Бум!»",
    "Камера: «приблизить»",
  ])
    assert.equal(speechForScene(directPrompt(line).scenes[0]), null);
  assert.equal(directPrompt("Описание\r\n\r\nЕщё описание").scenes.length, 2);
});
test("limits fail explicitly without truncating or accepting broken references", () => {
  assert.throws(() => directPrompt(" "));
  assert.throws(() => directPrompt("x".repeat(50001)));
  assert.throws(() => directPrompt(Array(601).fill("a").join("\n")));
  assert.throws(
    () => directPrompt(Array(500).fill("a").join("\n")),
    /32 минуты/,
  );
  const p = directPrompt("Описание");
  for (const field of ["speaker", "location", "actor"]) {
    const q = structuredClone(p);
    q.scenes[0][field] = "missing";
    assert.throws(() => validateProject(q));
  }
  const q = structuredClone(p);
  q.scenes[0].duration = NaN;
  assert.throws(() => validateProject(q));
  const r = structuredClone(p);
  r.scenes.push(structuredClone(r.scenes[0]));
  assert.throws(() => validateProject(r));
  assert.throws(() => importProject({ version: 99 }));
});
const legacy = () => ({
  version: 5,
  name: "Сохранённый проект",
  aspect: "16:9",
  targetSeconds: 60,
  narrator: { voice: "", rate: 1.05, pitch: 1 },
  characters: [
    {
      id: "actor",
      name: "Старый герой",
      x: 0.3,
      skin: "#abcdef",
      hair: "#123456",
      shirt: "#654321",
      pants: "#123123",
      voice: "voice-a",
    },
  ],
  locations: [
    {
      id: "place",
      name: "Старая сцена",
      wall: "#123456",
      floor: "#abcdef",
      props: [],
    },
  ],
  scenes: [
    {
      id: "shot",
      location: "place",
      duration: 8,
      speaker: "narrator",
      text: "Исходный текст, который нельзя терять.",
      actor: "actor",
      action: "walk",
      effect: "none",
    },
  ],
});
test("v5 migration preserves text/artwork and never auto-speaks uncertain legacy text", () => {
  const original = legacy(),
    snapshot = JSON.stringify(original),
    p = importProject(original);
  assert.equal(JSON.stringify(original), snapshot);
  assert.equal(p.version, 6);
  assert.equal(p.scenes[0].text, original.scenes[0].text);
  assert.equal(p.scenes[0].sourceText, original.scenes[0].text);
  assert.equal(p.characters[0].shirt, original.characters[0].shirt);
  assert.deepEqual(p.locations, original.locations);
  assert.deepEqual(p.scenes[0].characterIds, ["actor"]);
  assert.equal(speechForScene(p.scenes[0]), null);
  assert.deepEqual(importProject(JSON.parse(JSON.stringify(p))), p);
});
test("storage round-trip and archive isolate projects and leave legacy key untouched", () => {
  const db = memory(),
    old = JSON.stringify(legacy());
  db.setItem(LEGACY_KEY, old);
  const p = loadCurrent(db);
  saveCurrent(db, p);
  archiveProject(db, p);
  const q = directPrompt("Новый сюжет");
  saveCurrent(db, q);
  assert.deepEqual(loadCurrent(db), q);
  assert.equal(db.getItem(LEGACY_KEY), old);
  assert.deepEqual(listHistory(db), [p]);
  p.name = "Изменён";
  archiveProject(db, p);
  assert.equal(listHistory(db).length, 1);
  assert.equal(listHistory(db)[0].name, "Изменён");
});
test("corrupt saves and quota failures surface instead of deleting data", () => {
  const db = memory();
  db.setItem(CURRENT_KEY, "broken");
  assert.throws(() => loadCurrent(db));
  assert.equal(db.getItem(CURRENT_KEY), "broken");
  db.setItem(HISTORY_KEY, "{}");
  assert.throws(() => listHistory(db));
  assert.throws(
    () =>
      archiveProject(
        {
          getItem: () => null,
          setItem: () => {
            throw Error("quota");
          },
        },
        directPrompt("Текст"),
      ),
    /quota/,
  );
});
test("unsupported imported motion/geometry is rejected and empty manual scenes validate", () => {
  const p = emptyProject();
  p.scenes.push(blankScene());
  validateProject(p);
  const q = importProject(legacy());
  q.locations[0].props = [
    { id: "p", name: "p", type: "box", x: Infinity, y: 0, w: 1, h: 1 },
  ];
  assert.throws(() => validateProject(q));
  p.scenes[0].action = "fly";
  assert.throws(() => validateProject(p));
});

test("drafts do not overwrite source prompts or leak between projects", async () => {
  const { saveDraft, loadDraft } = await import("../src/storage.js");
  const db = memory(),
    p = directPrompt("Первая история"),
    q = directPrompt("Вторая история");
  saveCurrent(db, p);
  saveDraft(db, p.id, "Незаконченный новый запрос");
  assert.equal(loadCurrent(db).prompt, "Первая история");
  assert.equal(loadDraft(db, p.id), "Незаконченный новый запрос");
  assert.equal(loadDraft(db, q.id), null);
});
