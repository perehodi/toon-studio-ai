/** Version 6: source and visual description are never automatic speech. */
export interface Scene {
  id: string;
  sourceText: string;
  description: string;
  location: string | null;
  characterIds: string[];
  duration: number;
  speaker: "none" | "narrator" | string;
  text: string;
  speechSource: "explicit" | "manual" | "legacy" | "ambiguous";
  speechApproved: boolean;
  actor: string | null;
  target: string | null;
  action: "idle" | "walk" | "wave" | "angry" | "jump" | "exit";
  effect: "none" | "zoom" | "shake" | "flash";
}
export interface Character {
  id: string;
  name: string;
  visualStatus: "unresolved" | "procedural";
  x: number;
  skin: string;
  hair: string;
  shirt: string;
  pants: string;
  voice: string;
}
export interface Location {
  id: string;
  name: string;
  wall: string;
  floor: string;
  props: {
    id: string;
    name: string;
    type: "desk" | "door" | "window" | "box";
    x: number;
    y: number;
    w: number;
    h: number;
  }[];
}
export interface Project {
  version: 6;
  id: string;
  name: string;
  aspect: "16:9" | "9:16";
  prompt: string;
  targetSeconds: number;
  narrator: { voice: string; rate: number; pitch: number };
  characters: Character[];
  locations: Location[];
  scenes: Scene[];
  warnings: string[];
}
