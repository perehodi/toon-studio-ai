import { emptyProject, blankScene, uid, validateProject } from "./project.js";

// Conservative, line-oriented fallback. This is NOT a natural-language model.
// A quoted utterance has an explicit boundary; unquoted NAME: text is pending review.
const narrator = /^(рассказчик|за кадром|закадровый текст|narrator)$/iu;
const technical =
  /^(сцена(?:\s+\d+)?|кадр(?:\s+\d+)?|локация|место|время|камера|фон|действие|описание|звук|звуки|музыка|эффект|свет|освещение|интерьер|экстерьер|надпись|титр|титры|субтитры|текст на экране|scene|camera|sound|location|action|background)$/iu;
const quoted = /^(?:«([^»]*)»|“([^”]*)”|"([^"]*)")(.*)$/u;

export function directPrompt(raw, settings = {}) {
  if (typeof raw !== "string" || raw.length > 50000)
    throw Error("Промпт: максимум 50 000 символов");
  if (!raw.trim()) throw Error("Введите описание или реплики");
  const p = emptyProject();
  p.name = settings.name || p.name;
  p.aspect = settings.aspect || p.aspect;
  p.targetSeconds = settings.targetSeconds || p.targetSeconds;
  p.prompt = raw;
  const known = new Map();
  const speakerId = (name) => {
    const key = name.normalize("NFC").toLocaleLowerCase("ru");
    if (!known.has(key)) {
      const c = {
        id: uid("char"),
        name,
        visualStatus: "unresolved",
        x: 0.5,
        skin: "#e6ae80",
        hair: "#392d29",
        shirt: "#65a8d7",
        pants: "#35465e",
        voice: "",
      };
      p.characters.push(c);
      known.set(key, c.id);
    }
    return known.get(key);
  };
  for (const line of raw
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)) {
    const s = blankScene();
    s.sourceText = line;
    s.description = line;
    // Labels are deliberately short. Unknown prose stays description, without guessed actions.
    const match = line.match(/^([^:：]{1,60})[:：]\s*(.+)$/u);
    if (match && !technical.test(match[1].trim())) {
      const name = match[1].trim(),
        body = match[2].trim(),
        q = body.match(quoted);
      const isNarrator = narrator.test(name);
      // Complex labels and embedded stage directions are left for the editor.
      if (isNarrator || /^[\p{L}\p{N}_ -]{1,60}$/u.test(name)) {
        s.speaker = isNarrator ? "narrator" : speakerId(name);
        s.text = q ? (q[1] ?? q[2] ?? q[3]) : body;
        s.description = q ? q[4].trim() : "";
        s.speechSource = q || isNarrator ? "explicit" : "ambiguous";
        s.speechApproved = Boolean(q || isNarrator);
        if (/[\[\]()]/u.test(s.text)) {
          s.speechSource = "ambiguous";
          s.speechApproved = false;
        }
        if (!s.speechApproved)
          p.warnings.push(
            `Кадр ${p.scenes.length + 1}: проверьте реплику и подтвердите озвучку; возможны ремарки или техническая метка.`,
          );
      }
    }
    s.duration = Math.max(4, Math.min(120, Math.ceil(s.text.length / 14) + 3));
    p.scenes.push(s);
  }
  p.warnings.unshift(
    "Локальный разбор по строкам: смысл, движения и изображения не генерируются. Внешность и локации пока не созданы.",
  );
  return validateProject(p);
}
