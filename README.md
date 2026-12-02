# Toon Studio AI v5

Free, static GitHub Pages prototype for iPhone. No API keys, paid services or server required.

## Deploy
Upload **index.html, style.css, app.js, providers.js** to the root of your GitHub repository, enable Settings > Pages > Deploy from branch > main > /(root). All four files must be uploaded together.

## Features
- 16:9 and 9:16 canvas with real layout, not CSS cropping
- Separate storyboard cards and per-scene editor
- Persistent character appearance, locations and fixed furniture coordinates
- Basic collision avoidance (not a full rigid-body physics engine)
- Browser speech synthesis for narrator or characters (not recorded to MP4)
- Local autosave and JSON backup/restore
- Video model adapter contracts only; Wan/Seedance/Omni are **not connected**

## Limitations
- Local rules-based prompt splitting, not AI script generation
- No reliable MP4 export, no background 32-minute render, no audio/video muxing
- iOS speech synthesis depends on installed voices and Safari behavior
- Browser local storage may be cleared; export JSON regularly
- Free model inference is not guaranteed. Never place API secrets in frontend files.

## Future backend
Add authenticated job API, private credentials, budget gates, scene queue, persistent asset storage, render worker, audio mux and verified provider adapters. Require explicit confirmation before paid inference.
