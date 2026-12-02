// Version 6 is additive: legacy artwork/coordinates are retained on import.
export const uid = (prefix) => `${prefix}_${crypto.randomUUID()}`;
export const blankScene = () => ({
  id: uid("scene"),
  description: "",
  sourceText: "",
  location: null,
  characterIds: [],
  duration: 8,
  speaker: "none",
  text: "",
  speechSource: "manual",
  speechApproved: false,
  action: "idle",
  actor: null,
  target: null,
  effect: "none",
});
export const emptyProject = () => ({
  version: 6,
  id: uid("project"),
  name: "Мой мультфильм",
  aspect: "16:9",
  targetSeconds: 60,
  prompt: "",
  narrator: { voice: "", rate: 1.05, pitch: 1 },
  characters: [],
  locations: [],
  scenes: [],
  warnings: [],
});

const fail = (message) => {
  throw new Error(message);
};
const string = (v, name, max = 50000) => {
  if (typeof v !== "string" || v.length > max)
    fail(`Некорректное поле: ${name}`);
};
const ids = (items, name) => {
  const set = new Set();
  for (const item of items) {
    if (!item || typeof item !== "object") fail(`Некорректный ${name}`);
    string(item.id, `${name}.id`, 120);
    if (!item.id || set.has(item.id) || ["none", "narrator"].includes(item.id))
      fail(`Повторный/зарезервированный ID: ${name}`);
    set.add(item.id);
  }
  return set;
};
export function validateProject(p) {
  if (!p || p.version !== 6) fail("Неподдерживаемая версия проекта");
  string(p.id, "project.id", 120);
  string(p.name, "name", 200);
  string(p.prompt, "prompt");
  if (!["16:9", "9:16"].includes(p.aspect)) fail("Некорректный формат");
  if (
    !Number.isFinite(p.targetSeconds) ||
    p.targetSeconds < 1 ||
    p.targetSeconds > 1920
  )
    fail("Некорректная целевая длительность");
  if (!p.narrator || typeof p.narrator !== "object")
    fail("Нет настроек рассказчика");
  string(p.narrator.voice, "narrator.voice", 1000);
  for (const [field, min, max] of [
    ["rate", 0.7, 1.5],
    ["pitch", 0.5, 1.8],
  ]) {
    if (
      !Number.isFinite(p.narrator[field]) ||
      p.narrator[field] < min ||
      p.narrator[field] > max
    )
      fail(`Некорректный ${field}`);
  }
  for (const key of ["characters", "locations", "scenes", "warnings"]) {
    if (!Array.isArray(p[key]) || p[key].length > 600)
      fail(`Некорректный список ${key} (максимум 600)`);
  }
  p.warnings.forEach((w) => string(w, "warning"));
  const chars = ids(p.characters, "character"),
    places = ids(p.locations, "location");
  ids(p.scenes, "scene");
  for (const c of p.characters) {
    string(c.name, "character.name", 200);
    if (!["unresolved", "procedural"].includes(c.visualStatus))
      fail("Некорректный статус внешности");
    if (!Number.isFinite(c.x) || c.x < 0 || c.x > 1)
      fail("Некорректная позиция персонажа");
    for (const field of ["skin", "hair", "shirt", "pants"])
      if (!/^#[a-f\d]{6}$/i.test(c[field])) fail("Некорректный цвет персонажа");
    string(c.voice, "character.voice", 1000);
  }
  for (const l of p.locations) {
    string(l.name, "location.name", 200);
    for (const field of ["wall", "floor"])
      if (!/^#[a-f\d]{6}$/i.test(l[field])) fail("Некорректный цвет локации");
    if (!Array.isArray(l.props) || l.props.length > 600)
      fail("Некорректные предметы");
    ids(l.props, "prop");
    for (const prop of l.props) {
      string(prop.name, "prop.name", 200);
      if (!["desk", "door", "window", "box"].includes(prop.type))
        fail("Неподдерживаемый процедурный предмет");
      for (const f of ["x", "y", "w", "h"])
        if (!Number.isFinite(prop[f]) || prop[f] < 0 || prop[f] > 1)
          fail("Некорректная геометрия предмета");
    }
  }
  for (const s of p.scenes) {
    string(s.description, "description");
    string(s.sourceText, "sourceText");
    string(s.text, "text");
    if (!Number.isFinite(s.duration) || s.duration < 1 || s.duration > 120)
      fail("Длительность кадра: от 1 до 120 секунд");
    if (s.location !== null && !places.has(s.location))
      fail("Неизвестная локация");
    if (
      !Array.isArray(s.characterIds) ||
      new Set(s.characterIds).size !== s.characterIds.length ||
      s.characterIds.some((c) => !chars.has(c))
    )
      fail("Неизвестный/повторный персонаж в кадре");
    if (![null, ...s.characterIds].includes(s.actor))
      fail("Действующий персонаж отсутствует в кадре");
    if (s.target !== null && !chars.has(s.target))
      fail("Неизвестная цель действия");
    if (!["none", "narrator", ...chars].includes(s.speaker))
      fail("Неизвестный говорящий");
    if (
      !["explicit", "manual", "legacy", "ambiguous"].includes(s.speechSource) ||
      typeof s.speechApproved !== "boolean"
    )
      fail("Неизвестное происхождение речи");
    if (
      !["idle", "walk", "wave", "angry", "jump", "exit"].includes(s.action) ||
      !["none", "zoom", "shake", "flash"].includes(s.effect)
    )
      fail("Неподдерживаемое движение/эффект");
  }
  if (p.scenes.reduce((n, s) => n + s.duration, 0) > 1920)
    fail("Превышено 32 минуты. Разделите историю на проекты.");
  return p;
}

export function importProject(input) {
  const p = structuredClone(input);
  if (p?.version === 6) return validateProject(p);
  if (
    p?.version !== 5 ||
    !Array.isArray(p.characters) ||
    !Array.isArray(p.locations) ||
    !Array.isArray(p.scenes)
  )
    fail("Ожидается проект версии 5 или 6");
  p.version = 6;
  p.id = uid("project");
  p.prompt = "";
  p.warnings = [
    "Проект v5 сохранён. Старый текст речи требует подтверждения: он мог содержать описание сцены.",
  ];
  p.characters.forEach((c) => {
    c.visualStatus = "procedural";
  });
  p.scenes = p.scenes.map((s) => ({
    ...blankScene(),
    ...s,
    description: "",
    sourceText: s.text || "",
    text: s.text || "",
    actor: s.actor || null,
    target: s.target || null,
    location: s.location || null,
    characterIds: p.characters.map((c) => c.id),
    speechSource: "legacy",
    speechApproved: false,
  }));
  return validateProject(p);
}

// Only this gate supplies storyboard speech to TTS. Descriptions never enter it.
export function speechForScene(scene) {
  if (!scene.speechApproved || scene.speaker === "none" || !scene.text.trim())
    return null;
  return { speaker: scene.speaker, text: scene.text };
}
