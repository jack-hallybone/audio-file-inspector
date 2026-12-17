# Audio File Inspector

**[Open the app](https://jack-hallybone.github.io/audio-file-inspector/)**

Play an audio file and see what it actually is. Drop in a WAV, MP3, FLAC, OGG, M4A or WebM file and it starts playing at once, while the app reads the file's own bytes to tell you its format, duration, sample rate and bit depth, and whether the file is intact.

It is for the quick "what is this file, and is it OK?" check: a take that won't import, a delivery that has to be 48 kHz 24-bit, or a recording that might have been cut short. Everything runs in the browser, and the file never leaves your device.

## What it does

- **Plays** the file straight away, with a waveform you click or drag to seek, loop, and autoplay you can switch off.
- **Reads WAV headers byte by byte** (RIFF, RF64 and BW64, including Extensible, float, A-law and µ-law) and shows every field it found under **Details**, along with INFO tags and Broadcast WAV descriptions.
- **Checks the file against itself**: the header against the bytes actually present, the browser's decoder against the header, and a full sample scan for the true length, peak and RMS level, and clipped samples. One line sums it up as **✓ Passed** or **✕ Failed**, with each problem spelt out below.
- **Withholds rather than guesses.** A value the file contradicts, or that only a decoder could know, is marked as such instead of being estimated.
- **Edit…** opens the file in the [Multitrack Audio Editor](https://jack-hallybone.github.io/web-multitrack-audio-editor/) in a new tab, ready to trim, fade or mix.
- Works offline after the first visit, and can be installed as an app that opens audio files from your file manager.

For other formats (MP3, FLAC and so on) it plays the file and measures what the browser's decoder reports, but makes no header checks.

## Keys

| Key                              | Action                            |
| -------------------------------- | --------------------------------- |
| <kbd>Space</kbd> or <kbd>K</kbd> | Play or pause                     |
| <kbd>←</kbd> / <kbd>→</kbd>      | Back or forward 1 s (Shift: 10 s) |
| <kbd>Home</kbd>                  | Back to the start                 |
| <kbd>↑</kbd> / <kbd>↓</kbd>      | Volume                            |
| <kbd>L</kbd> / <kbd>A</kbd>      | Loop / autoplay                   |
| <kbd>O</kbd> / <kbd>E</kbd>      | Open… / Edit…                     |

## How Edit… works

Both apps are published on the same github.io origin. **Edit…** opens the editor at `../web-multitrack-audio-editor/` beside this app. When the editor has loaded, it asks this window for the file, and the file is posted to that tab only, on this origin only. The editor imports it with the same checks as a file dropped onto it, then lets go of its link back to this window. Nothing is uploaded.

Locally the two apps run on separate ports, which are separate origins, so **Edit…** only works once both are deployed (or served together under one origin).

## Run it

Everything runs in Docker, so only Docker is needed:

- `docker compose up preview` serves the built app at http://localhost:4173 to try it.
- `docker compose run --rm build` builds it into `dist/`.
- `docker compose run --rm verify` is the full check: lint, formatting, unit and browser tests, vulnerability audit, licence check and secrets scan.

Pushing to `main` builds, verifies and publishes the app to GitHub Pages through `.github/workflows/deploy.yml`. Dependabot is switched on in `.github/dependabot.yml` for monthly version updates.

## Code layout

- `src/wav-parser.js` walks the RIFF chunks through `Blob.slice()`, so only headers reach memory, and cross-checks every field.
- `src/wav-scan.js` streams the sample data in 4 MiB slices for the waveform and levels; `src/waveform.js` does the same over a decoded buffer.
- `src/main.js` is the page: playback, the verdict, the details list and the hand-off to the editor.
- `src/no-frame.js` refuses to run inside another site's frame, and `sw/sw.js` is the offline worker, which serves only files whose hashes match the build.
- `tests/` holds the Node and Playwright tests that `verify` runs.

This project was written by an AI agent, directed and reviewed by a human.

## Licence

UNLICENSED — all rights reserved. Third-party notices are generated at build time (`scripts/notices.mjs`) and shipped with the app as `THIRD-PARTY-NOTICES.md`, so the repository keeps no copy. The licences of the Lucide icons copied into `src/` are in `licenses/`.
