import { importProject, validateProject } from "./project.js";
export const CURRENT_KEY = "toon-studio-v6";
export const HISTORY_KEY = "toon-studio-v6-history";
export const LEGACY_KEY = "toon-studio-v5";
export function loadCurrent(storage) {
  const current = storage.getItem(CURRENT_KEY);
  const legacy = storage.getItem(LEGACY_KEY);
  return current
    ? importProject(JSON.parse(current))
    : legacy
      ? importProject(JSON.parse(legacy))
      : null;
}
export function saveCurrent(storage, project) {
  storage.setItem(CURRENT_KEY, JSON.stringify(validateProject(project)));
}
export function listHistory(storage) {
  const value = JSON.parse(storage.getItem(HISTORY_KEY) || "[]");
  if (!Array.isArray(value)) throw Error("Повреждена история проектов");
  return value.map(importProject);
}
export function archiveProject(storage, project) {
  if (
    !project.scenes.length &&
    !project.characters.length &&
    !project.locations.length &&
    !project.prompt
  )
    return;
  const history = listHistory(storage);
  // Replacing a project is allowed only after its full snapshot has been saved.
  const old = history.findIndex((p) => p.id === project.id);
  if (old >= 0) history[old] = structuredClone(validateProject(project));
  else history.push(structuredClone(validateProject(project)));
  storage.setItem(HISTORY_KEY, JSON.stringify(history));
}

// Draft input is separate from the prompt that produced the active storyboard.
export const DRAFT_KEY = "toon-studio-prompt-draft";
export function saveDraft(storage, projectId, text) {
  storage.setItem(DRAFT_KEY, JSON.stringify({ projectId, text }));
}
export function loadDraft(storage, projectId) {
  const draft = JSON.parse(storage.getItem(DRAFT_KEY) || "null");
  return draft?.projectId === projectId && typeof draft.text === "string"
    ? draft.text
    : null;
}
export function clearDraft(storage) {
  storage.removeItem(DRAFT_KEY);
}
