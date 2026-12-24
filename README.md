# Winter Nocturne

*Let the darkness dance.*

An empty winter concert hall with 24 individually animated Advent candles. Bring a file, use a microphone or watch a 36-second silent lighting score.

[Open the live concert hall](https://olgaiv39.github.io/advent-of-slop-24-dancing-lights/)

![Gothic Christmas concert hall](public/preview.png)

[Opening scene](docs/screenshots/opening.jpg) · [Midwinter](docs/screenshots/midwinter.jpg) · [Symphonic Metal](docs/screenshots/metal.jpg) · [Mobile](docs/screenshots/mobile.jpg)

## Controls

- **Play your music** or drop a local track. The player supports seeking, restart, pause, volume and mute. Available audio formats depend on the browser.
- **Use microphone** requests permission on click. Stop the microphone or return to Sources to release it.
- **Watch silent demo** plays a silent, 36-second lighting sequence. It works without a media device.
- Switch between **Midwinter**, **Gothic Christmas** and **Symphonic Metal** mid-performance. Preferences include lighting intensity, low intensity and reduced motion.
- Move the pointer or tap the hall to restore the controls. Space toggles playback when the hall has focus.
- **Save this moment** downloads the rendered hall as a PNG. Choose postcard to add a greeting. Landscape exports are 2400 × 1350 pixels and portrait exports are 1600 × 2400.

## Audio and privacy

Web Audio calculates RMS, FFT bands, positive spectral flux and a rough rhythmic pulse. Rolling peaks and a microphone noise floor adapt to input levels. Separate attack and release times map these measurements to the stage, windows, vault, chandelier and transient accents. Each personality has its own beam motion and response. FFT features describe frequency ranges and energy. They cannot identify individual instruments.

Files use temporary object URLs and play through a local audio graph. Microphone samples go to an analyser with no speaker connection. The app does not record or upload either source. Local storage contains only interface preferences.

## Rendering and artwork

The Canvas renderer composites original landscape and portrait ImageGen backplates with coordinate-aligned illumination, window-clipped snow, practical fixture beams and independent candle flames and reflections. A rendering budget limits resolution on slower devices, and drawing pauses when the tab is hidden. The exported PNG uses the same scene compositor.

The two fictional hall backplates were generated with the built-in OpenAI ImageGen tool and encoded as WebP. Winter Nocturne was made for [Advent of AI Slop, Day 24](https://advent-of-slop.quesma.com/day/24/). The in-page Advent badge links to the event and provides sharing controls.

Made with GPT-6 in Codex. Token usage was unavailable in the session.

Run `pnpm install --frozen-lockfile`, then `pnpm dev` or `pnpm build`.

## Docker

Run `docker compose up --build` to serve the production build locally. See the [Docker guide](docs/docker.md) for the port, development and validation commands.
