import { adapters } from "./providers.js";
import {
  emptyProject,
  blankScene,
  importProject,
  speechForScene,
  uid,
} from "./src/project.js";
import { directPrompt } from "./src/prompt-director.js";
import {
  loadCurrent,
  saveCurrent,
  archiveProject,
  listHistory,
  saveDraft,
  loadDraft,
  clearDraft,
} from "./src/storage.js";
const $ = (id) => document.getElementById(id),
  ctx = $("screen").getContext("2d");
const id = uid,
  clamp = (n, a, b) => Math.max(a, Math.min(b, n)),
  safe = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    ),
  clock = (t) =>
    `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
const makeChar = (name, x, shirt) => ({
  id: id("char"),
  name,
  x,
  skin: "#e6ae80",
  hair: "#392d29",
  shirt,
  pants: "#35465e",
  voice: "",
  visualStatus: "procedural",
});
let project = emptyProject(),
  selected = 0,
  time = 0,
  playing = false,
  previous = 0,
  spoken = -1;
const total = () =>
    project.scenes.reduce((n, s) => n + Number(s.duration || 0), 0),
  loc = (key) => project.locations.find((l) => l.id === key);
function save() {
  project.name = $("name").value;
  try {
    saveCurrent(localStorage, project);
    notify("Сохранено в браузере. Для надёжности скачай JSON.");
  } catch (error) {
    notify("Не удалось сохранить: " + error.message + ". Скачай JSON.");
  }
}
function notify(s) {
  $("notice").textContent = s;
}
function download(data, name, type) {
  const url = URL.createObjectURL(new Blob([data], { type })),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
const option = (items, val) =>
  items
    .map(
      ([v, label]) =>
        `<option value="${safe(v)}" ${v === val ? "selected" : ""}>${safe(label)}</option>`,
    )
    .join("");
function voiceOptions(val) {
  const voices = window.speechSynthesis?.getVoices() || [];
  return option(
    [
      ["", "Автоматически (голос устройства)"],
      ...voices.map((v) => [v.voiceURI, `${v.name} (${v.lang})`]),
    ],
    val,
  );
}
function renderVoices() {
  $("narratorVoice").innerHTML = voiceOptions(project.narrator.voice);
  $("rate").value = project.narrator.rate;
  $("pitch").value = project.narrator.pitch;
}
function renderBible() {
  $("characters").innerHTML = project.characters
    .map(
      (c, i) =>
        `<div class="bibleItem"><strong>${i + 1}. ${safe(c.name)}</strong><label>Отображение</label><select data-ci="${i}" data-field="visualStatus">${option(
          [
            ["unresolved", "Внешность не создана"],
            ["procedural", "Использовать простую фигуру человека"],
          ],
          c.visualStatus,
        )}</select><div class="grid"><div><label>Имя</label><input data-ci="${i}" data-field="name" value="${safe(c.name)}"></div><div><label>Позиция 0–1</label><input type="number" min=".05" max=".95" step=".05" data-ci="${i}" data-field="x" value="${c.x}"></div>${["skin", "hair", "shirt", "pants"].map((f) => `<div><label>${{ skin: "Кожа", hair: "Волосы", shirt: "Одежда", pants: "Брюки" }[f]}</label><input type="color" data-ci="${i}" data-field="${f}" value="${safe(c[f])}"></div>`).join("")}<div><label>Постоянный голос</label><select data-ci="${i}" data-field="voice">${voiceOptions(c.voice)}</select></div></div></div>`,
    )
    .join("");
  $("locations").innerHTML = project.locations
    .map(
      (l, i) =>
        `<div class="bibleItem"><label>Локация ${i + 1}</label><input data-li="${i}" data-lfield="name" value="${safe(l.name)}"><div class="grid"><div><label>Стены</label><input type="color" data-li="${i}" data-lfield="wall" value="${safe(l.wall)}"></div><div><label>Пол</label><input type="color" data-li="${i}" data-lfield="floor" value="${safe(l.floor)}"></div></div>${l.props
          .map(
            (p, j) =>
              `<div class="grid"><div><label>Предмет ${j + 1}</label><input data-li="${i}" data-pi="${j}" data-pfield="name" value="${safe(p.name)}"></div><div><label>Тип</label><select data-li="${i}" data-pi="${j}" data-pfield="type">${option(
                [
                  ["desk", "Стол / препятствие"],
                  ["door", "Дверь"],
                  ["window", "Окно"],
                  ["box", "Предмет / препятствие"],
                ],
                p.type,
              )}</select></div>${["x", "y", "w", "h"].map((f) => `<div><label>${f} (0–1)</label><input type="number" min=".01" max=".99" step=".01" data-li="${i}" data-pi="${j}" data-pfield="${f}" value="${p[f]}"></div>`).join("")}</div>`,
          )
          .join("")}</div>`,
    )
    .join("");
  document.querySelectorAll("[data-ci]").forEach(
    (el) =>
      (el.onchange = () => {
        const c = project.characters[+el.dataset.ci],
          f = el.dataset.field;
        c[f] = f === "x" ? clamp(+el.value, 0.05, 0.95) : el.value;
        save();
        renderBoard();
        draw();
      }),
  );
  document.querySelectorAll("[data-li]").forEach(
    (el) =>
      (el.onchange = () => {
        const l = project.locations[+el.dataset.li];
        if (el.dataset.pi !== undefined) {
          const p = l.props[+el.dataset.pi],
            f = el.dataset.pfield;
          p[f] = ["x", "y", "w", "h"].includes(f)
            ? clamp(+el.value, 0.01, 0.99)
            : el.value;
        } else l[el.dataset.lfield] = el.value;
        save();
        renderBoard();
        draw();
      }),
  );
}
function renderBoard() {
  const pending = project.scenes.filter(
    (s) => s.text && !s.speechApproved,
  ).length;
  $("parseWarnings").textContent = [
    project.warnings[0] || "",
    pending
      ? `Кадров с неподтверждённой речью: ${pending}. Проверьте их в редакторе.`
      : "",
  ]
    .filter(Boolean)
    .join(" ");
  selected = clamp(selected, 0, Math.max(0, project.scenes.length - 1));
  $("shots").innerHTML =
    project.scenes
      .map(
        (s, i) =>
          `<button class="shot ${selected === i ? "selected" : ""}" data-shot="${i}"><strong>Кадр ${i + 1} · ${s.duration} с</strong><span>${safe(loc(s.location)?.name || "Локация не создана")} · ${safe(s.action)}</span><span>${safe((s.description || s.text).slice(0, 95))}</span><span>${s.text ? (s.speechApproved ? "Речь разрешена" : "Речь ждёт проверки") : "Без речи"}</span></button>`,
      )
      .join("") || '<p class="hint">Пока нет кадров. Создай раскадровку.</p>';
  document.querySelectorAll("[data-shot]").forEach(
    (el) =>
      (el.onclick = () => {
        stop();
        selected = +el.dataset.shot;
        time = project.scenes
          .slice(0, selected)
          .reduce((a, s) => a + s.duration, 0);
        renderBoard();
        draw();
      }),
  );
  renderEditor();
}
let renderingEditor = false;
function renderEditor() {
  if (renderingEditor) return;
  renderingEditor = true;
  try {
    const s = project.scenes[selected];
    if (!s) {
      $("editor").innerHTML = "";
      return;
    }
    const chars = project.characters.map((c) => [c.id, c.name]);
    $("editor").innerHTML =
      `<div class="editBox"><h3>Редактор кадра ${selected + 1}</h3><div class="grid"><div><label>Длительность, сек.</label><input type="number" min="1" max="120" data-s="duration" value="${s.duration}"></div><div><label>Локация</label><select data-s="location">${option(
        [["", "Не создана"], ...project.locations.map((l) => [l.id, l.name])],
        s.location || "",
      )}</select></div><div><label>Кто озвучивает</label><select data-s="speaker">${option([["narrator", "Рассказчик"], ["none", "Без голоса"], ...chars], s.speaker)}</select></div><div><label>Кто действует</label><select data-s="actor">${option([["", "Никто"], ...chars.filter(([id]) => s.characterIds.includes(id))], s.actor || "")}</select></div><div><label>Действие</label><select data-s="action">${option(
        [
          ["idle", "Стоит"],
          ["walk", "Идёт"],
          ["wave", "Машет рукой"],
          ["angry", "Злится"],
          ["jump", "Прыгает"],
          ["exit", "Идёт к двери"],
        ],
        s.action,
      )}</select></div><div><label>Камера / эффект</label><select data-s="effect">${option(
        [
          ["none", "Нет"],
          ["zoom", "Приближение"],
          ["shake", "Тряска"],
          ["flash", "Вспышка"],
        ],
        s.effect,
      )}</select></div></div><label>Описание и действия (не озвучиваются)</label><textarea data-s="description">${safe(s.description)}</textarea><details><summary>Исходная строка</summary><p>${safe(s.sourceText)}</p></details><fieldset><legend>Персонажи в кадре (выбираются вручную)</legend>${project.characters.map((c) => `<label class="check"><input type="checkbox" data-cast="${safe(c.id)}" ${s.characterIds.includes(c.id) ? "checked" : ""}>${safe(c.name)}</label>`).join("") || "<p>Персонажи не заданы.</p>"}</fieldset><label>Только произносимые слова (не выводятся на видео)</label><textarea data-s="text">${safe(s.text)}</textarea><label class="check"><input id="approveSpeech" type="checkbox" ${s.speechApproved ? "checked" : ""}>Разрешить озвучку этого текста</label><p class="hint">Уберите ремарки из речи. После изменения текста или говорящего разрешение нужно включить заново.</p><div class="buttons"><button id="clone" class="sub">Дублировать</button><button id="remove" class="sub">Удалить</button></div></div>`;
    document.querySelectorAll("[data-s]").forEach(
      (el) =>
        (el.onchange = () => {
          stop();
          const f = el.dataset.s,
            old = s[f];
          s[f] =
            f === "duration"
              ? clamp(+el.value || 1, 1, 120)
              : ["location", "actor"].includes(f)
                ? el.value || null
                : el.value;
          if (["text", "speaker"].includes(f)) {
            s.speechSource = "manual";
            s.speechApproved = false;
          }
          if (total() > 1920) {
            s[f] = old;
            alert("Максимум 32 минуты");
          }
          save();
          renderBoard();
          draw();
        }),
    );
    $("approveSpeech").onchange = (e) => {
      stop();
      s.speechApproved = e.target.checked;
      save();
      renderBoard();
    };
    document.querySelectorAll("[data-cast]").forEach(
      (el) =>
        (el.onchange = () => {
          stop();
          const key = el.dataset.cast;
          s.characterIds = el.checked
            ? [...s.characterIds, key]
            : s.characterIds.filter((c) => c !== key);
          if (!s.characterIds.includes(s.actor)) s.actor = null;
          save();
          renderBoard();
          draw();
        }),
    );
    $("clone").onclick = () => {
      stop();
      if (project.scenes.length >= 600) return alert("Максимум 600 кадров");
      if (total() + s.duration > 1920) return alert("Максимум 32 минуты");
      project.scenes.splice(selected + 1, 0, {
        ...structuredClone(s),
        id: id("scene"),
      });
      selected++;
      save();
      renderBoard();
    };
    $("remove").onclick = () => {
      stop();
      project.scenes.splice(selected, 1);
      selected = Math.max(0, selected - 1);
      save();
      renderBoard();
      draw();
    };
  } finally {
    renderingEditor = false;
  }
}

function sceneAt(t) {
  let start = 0;
  for (let i = 0; i < project.scenes.length; i++) {
    const s = project.scenes[i];
    if (t < start + s.duration || i === project.scenes.length - 1)
      return { s, i, elapsed: clamp(t - start, 0, s.duration) };
    start += s.duration;
  }
  return null;
}
function actorX(c, s, elapsed, l) {
  let x = c.x;
  if (s.actor === c.id) {
    if (s.action === "walk") x += Math.min(0.2, elapsed * 0.035);
    if (s.action === "exit") {
      const door = (l?.props || []).find((p) => p.type === "door");
      if (door)
        x +=
          (door.x - c.x) * Math.min(1, elapsed / Math.max(2, s.duration * 0.8));
    }
  }
  for (const p of l?.props || []) {
    if (!["desk", "box"].includes(p.type)) continue;
    const boundary = p.w / 2 + 0.065;
    if (Math.abs(x - p.x) < boundary && p.y > 0.55)
      x = p.x + (x >= p.x ? boundary : -boundary);
  }
  return clamp(x, 0.07, 0.93);
}
function drawActor(c, x, s, elapsed, w, h) {
  const px = x * w,
    ground = h * 0.84,
    active = s.actor === c.id,
    bob = active && s.action === "walk" ? Math.sin(elapsed * 10) * 5 : 0,
    jump =
      active && s.action === "jump" ? -Math.abs(Math.sin(elapsed * 4)) * 65 : 0,
    foot = ground + bob + jump,
    scale = h / 540;
  ctx.save();
  ctx.translate(px, foot);
  ctx.scale(scale, scale);
  ctx.lineCap = "round";
  ctx.lineWidth = 7;
  ctx.strokeStyle = c.pants;
  ctx.beginPath();
  const stride =
    active && ["walk", "exit"].includes(s.action)
      ? Math.sin(elapsed * 10) * 13
      : 0;
  ctx.moveTo(-12, -60);
  ctx.lineTo(-16 + stride, 0);
  ctx.moveTo(12, -60);
  ctx.lineTo(16 - stride, 0);
  ctx.stroke();
  ctx.fillStyle = c.shirt;
  ctx.fillRect(-27, -135, 54, 78);
  ctx.strokeStyle = c.skin;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(-26, -120);
  ctx.lineTo(
    -44,
    -83 -
      (active && ["wave", "angry"].includes(s.action)
        ? Math.abs(Math.sin(elapsed * 7)) * 45
        : 0),
  );
  ctx.moveTo(26, -120);
  ctx.lineTo(
    44,
    -83 -
      (active && s.action === "angry"
        ? Math.abs(Math.sin(elapsed * 7)) * 45
        : 0),
  );
  ctx.stroke();
  ctx.fillStyle = c.skin;
  ctx.beginPath();
  ctx.ellipse(0, -168, 32, 39, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = c.hair;
  ctx.beginPath();
  ctx.ellipse(0, -194, 33, 16, 0, Math.PI, 2 * Math.PI);
  ctx.fill();
  ctx.fillStyle = "#25242a";
  ctx.beginPath();
  ctx.arc(-11, -170, 3, 0, 7);
  ctx.arc(11, -170, 3, 0, 7);
  ctx.fill();
  ctx.strokeStyle = "#4b2d33";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, -150, 8, 0, Math.PI);
  ctx.stroke();
  if (active && s.action === "angry") {
    ctx.beginPath();
    ctx.moveTo(-20, -185);
    ctx.lineTo(-5, -180);
    ctx.moveTo(5, -180);
    ctx.lineTo(20, -185);
    ctx.stroke();
  }
  ctx.restore();
}
function draw() {
  const canvas = $("screen"),
    w = canvas.width,
    h = canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const at = sceneAt(time);
  $("clock").textContent = `${clock(time)} / ${clock(total())}`;
  $("currentScene").textContent = at
    ? `Сцена ${at.i + 1} из ${project.scenes.length}`
    : "";
  $("seek").value = total() ? Math.round((time / total()) * 1000) : 0;
  $("visualStatus").textContent = !at
    ? "Создайте раскадровку."
    : !loc(at.s.location)
      ? "Фон не создан. Изображения по тексту требуют подключённой модели или ручного оформления."
      : "Процедурный предпросмотр. Генеративная модель изображений не подключена.";
  if (!at) {
    ctx.fillStyle = "#bed7e5";
    ctx.fillRect(0, 0, w, h);
    $("clock").textContent = `${clock(time)} / ${clock(total())}`;
    return;
  }
  const { s, elapsed } = at,
    l = loc(s.location);

  ctx.save();
  if (s.effect === "shake" && elapsed < 1)
    ctx.translate(Math.sin(elapsed * 38) * 5, Math.cos(elapsed * 34) * 3);
  if (s.effect === "zoom") {
    const z = 1 + Math.min(0.1, elapsed * 0.025);
    ctx.translate(w / 2, h / 2);
    ctx.scale(z, z);
    ctx.translate(-w / 2, -h / 2);
  }
  const ground = h * 0.73;
  ctx.fillStyle = l?.wall || "#172236";
  ctx.fillRect(0, 0, w, ground);
  ctx.fillStyle = l?.floor || "#172236";
  ctx.fillRect(0, ground, w, h - ground);
  for (const p of l?.props || []) {
    const x = p.x * w,
      y = p.y * h,
      pw = p.w * w,
      ph = p.h * h;
    if (p.type === "door") {
      ctx.fillStyle = "#8c624b";
      ctx.fillRect(x - pw / 2, y - ph / 2, pw, ph);
      ctx.fillStyle = "#f0c95d";
      ctx.beginPath();
      ctx.arc(x + pw * 0.32, y, 4, 0, 7);
      ctx.fill();
    } else {
      ctx.fillStyle = p.type === "window" ? "#9ed8f0" : "#947257";
      ctx.fillRect(x - pw / 2, y - ph / 2, pw, ph);
      ctx.strokeStyle = "#49392f";
      ctx.strokeRect(x - pw / 2, y - ph / 2, pw, ph);
    }
  }
  project.characters
    .filter(
      (c) => s.characterIds.includes(c.id) && c.visualStatus === "procedural",
    )
    .forEach((c) => drawActor(c, actorX(c, s, elapsed, l), s, elapsed, w, h));
  ctx.restore();
  if (s.effect === "flash" && elapsed < 0.3) {
    ctx.fillStyle = `rgba(255,255,255,${0.6 * (1 - elapsed / 0.3)})`;
    ctx.fillRect(0, 0, w, h);
  }
  $("clock").textContent = `${clock(time)} / ${clock(total())}`;
  $("currentScene").textContent =
    `Сцена ${at.i + 1} из ${project.scenes.length}`;
  $("seek").value = total() ? Math.round((time / total()) * 1000) : 0;
}
function setAspect() {
  const portrait = project.aspect === "9:16",
    c = $("screen");
  c.width = portrait ? 540 : 960;
  c.height = portrait ? 960 : 540;
  c.style.aspectRatio = portrait ? "9 / 16" : "16 / 9";
  $("aspect").value = project.aspect;
  $("aspectText").textContent = project.aspect;
  draw();
}
function speak(speaker, text) {
  if (!text || speaker === "none" || !("speechSynthesis" in window)) return;
  const conf =
    speaker === "narrator"
      ? project.narrator
      : project.characters.find((c) => c.id === speaker) || project.narrator;
  const synth = speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text),
    voices = synth.getVoices();
  u.voice =
    voices.find((v) => v.voiceURI === conf.voice) ||
    voices.find((v) => v.lang.toLowerCase().startsWith("ru")) ||
    null;
  u.lang = u.voice?.lang || "ru-RU";
  u.rate = clamp(Number(conf.rate) || 1.05, 0.7, 1.5);
  u.pitch = clamp(Number(conf.pitch) || 1, 0.5, 1.8);
  synth.speak(u);
}
function speakAt() {
  const at = sceneAt(time);
  if (at && at.i !== spoken) {
    spoken = at.i;
    window.speechSynthesis?.cancel();
    const speech = speechForScene(at.s);
    if (speech) speak(speech.speaker, speech.text);
  }
}
function tick(ts) {
  if (playing) {
    if (previous) time += (ts - previous) / 1000;
    previous = ts;
    if (time >= total()) {
      time = total();
      playing = false;
      window.speechSynthesis?.cancel();
    } else speakAt();
    draw();
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
function stop() {
  playing = false;
  previous = 0;
  spoken = -1;
  window.speechSynthesis?.cancel();
}
function replaceProject(next) {
  // Archive first; quota/validation failures leave the active project untouched.
  archiveProject(localStorage, project);
  saveCurrent(localStorage, next);
  try {
    clearDraft(localStorage);
  } catch {
    /* Draft is optional; active project is saved. */
  }
  stop();
  project = next;
  selected = 0;
  time = 0;
  refresh();
}
$("generateBtn").onclick = () => {
  try {
    const next = directPrompt($("prompt").value, {
      name: $("name").value,
      aspect: $("aspect").value,
      targetSeconds: Number($("duration").value),
    });
    replaceProject(next);
    notify(
      `Создано ${project.scenes.length} кадров на ${clock(total())}. Прежний проект доступен в истории. Целевая длительность не заполняется повторами.`,
    );
  } catch (error) {
    notify(error.message + " Текущий проект сохранён без замены.");
  }
};
$("addScene").onclick = () => {
  if (total() + 8 > 1920) return alert("Максимум 32 минуты");
  stop();
  if (project.scenes.length >= 600) return alert("Максимум 600 кадров");
  project.scenes.push(blankScene());
  selected = project.scenes.length - 1;
  save();
  renderBoard();
  draw();
};
$("newCharacter").onclick = () => {
  project.characters.push(
    makeChar("Герой " + (project.characters.length + 1), 0.5, "#b3a0e9"),
  );
  save();
  renderBible();
  renderBoard();
  draw();
};
$("newLocation").onclick = () => {
  project.locations.push({
    id: id("loc"),
    name: "Новая локация",
    wall: "#dfe5e9",
    floor: "#b7a08a",
    props: [],
  });
  save();
  renderBible();
  renderBoard();
};
$("newProp").onclick = () => {
  const l = loc(project.scenes[selected]?.location);
  if (!l)
    return notify("Сначала создайте локацию и выберите её в редакторе кадра.");
  l.props.push({
    id: id("prop"),
    name: "Новый предмет",
    type: "box",
    x: 0.5,
    y: 0.76,
    w: 0.15,
    h: 0.13,
  });
  save();
  renderBible();
  draw();
};
$("aspect").onchange = (e) => {
  project.aspect = e.target.value;
  save();
  setAspect();
};
$("play").onclick = () => {
  if (!total()) return alert("Добавь сцены");
  if (time >= total()) time = 0;
  playing = true;
  previous = 0;
  spoken = -1;
  speakAt();
};
$("pause").onclick = () => {
  playing = false;
  previous = 0;
  window.speechSynthesis?.cancel();
  spoken = -1;
};
$("stop").onclick = () => {
  stop();
  time = 0;
  draw();
};
$("seek").oninput = (e) => {
  stop();
  time = (total() * Number(e.target.value)) / 1000;
  draw();
};
$("testVoice").onclick = () =>
  speak("narrator", "Привет! Это проверка голоса рассказчика.");
$("narratorVoice").onchange = (e) => {
  project.narrator.voice = e.target.value;
  save();
};
$("rate").onchange = (e) => {
  project.narrator.rate = clamp(+e.target.value || 1.05, 0.7, 1.5);
  save();
};
$("pitch").onchange = (e) => {
  project.narrator.pitch = clamp(+e.target.value || 1, 0.5, 1.8);
  save();
};
if ("speechSynthesis" in window)
  speechSynthesis.onvoiceschanged = () => {
    renderVoices();
    renderBible();
  };
$("save").onclick = save;
$("download").onclick = () => {
  save();
  download(
    JSON.stringify(project, null, 2),
    "toon-studio-project.json",
    "application/json",
  );
};
$("upload").onclick = () => $("file").click();
$("file").onchange = async (e) => {
  try {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 5_000_000) throw Error("JSON больше 5 МБ");
    const next = importProject(JSON.parse(await file.text()));
    replaceProject(next);
    notify("Проект импортирован");
  } catch (err) {
    alert("Ошибка импорта: " + err.message);
  }
};
$("adapters").innerHTML = adapters
  .map(
    (a) =>
      `<div class="adapter"><strong>${safe(a.name)}</strong> <span class="tag">${safe(a.status)}</span><p class="hint">${safe(a.description)}</p></div>`,
  )
  .join("");
function refresh() {
  $("name").value = project.name;
  $("prompt").value = project.prompt;
  renderHistory();
  $("duration").value = String(project.targetSeconds || 60);
  renderVoices();
  renderBible();
  renderBoard();
  setAspect();
}
function renderHistory() {
  try {
    $("history").innerHTML = option(
      [
        ["", "Выберите сохранённый проект"],
        ...listHistory(localStorage).map((p) => [
          p.id,
          p.name + " · " + p.scenes.length + " кадров",
        ]),
      ],
      "",
    );
  } catch (error) {
    notify(error.message);
  }
}
$("restoreProject").onclick = () => {
  try {
    const next = listHistory(localStorage).find(
      (p) => p.id === $("history").value,
    );
    if (next) {
      replaceProject(next);
      notify("Проект восстановлен из истории.");
    }
  } catch (error) {
    notify(error.message);
  }
};
$("name").onchange = save;
$("prompt").oninput = () => {
  try {
    saveCurrent(localStorage, project);
    saveDraft(localStorage, project.id, $("prompt").value);
  } catch {
    notify("Не удалось сохранить черновик. Скопируйте текст перед закрытием.");
  }
};
$("duration").onchange = () => {
  project.targetSeconds = Number($("duration").value);
  save();
};
try {
  const stored = loadCurrent(localStorage);
  if (stored) project = stored;
} catch (error) {
  notify(
    "Не удалось восстановить проект: " +
      error.message +
      ". Исходная запись не удалена.",
  );
}
refresh();
try {
  const draft = loadDraft(localStorage, project.id);
  if (draft !== null) $("prompt").value = draft;
} catch {
  notify("Не удалось восстановить черновик. Сохранённый проект не изменён.");
}
