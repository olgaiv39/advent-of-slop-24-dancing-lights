# Winter Nocturne

*Let the darkness dance.*

An empty winter concert hall with 24 individually animated Advent candles. Bring a file, use a microphone or watch a 36-second silent lighting score.

[Open the live concert hall](https://olgaiv39.github.io/advent-of-slop-24-dancing-lights/)

![Gothic Christmas concert hall](public/preview.png)

[Opening scene](https://github.com/olgaiv39/advent-of-slop-24-dancing-lights/blob/nocturne-review/screenshots/opening.jpg) · [Midwinter](https://github.com/olgaiv39/advent-of-slop-24-dancing-lights/blob/nocturne-review/screenshots/midwinter.jpg) · [Symphonic Metal](https://github.com/olgaiv39/advent-of-slop-24-dancing-lights/blob/nocturne-review/screenshots/metal.jpg) · [Mobile](https://github.com/olgaiv39/advent-of-slop-24-dancing-lights/blob/nocturne-review/screenshots/mobile.jpg)

## Controls

- **Play your music** or drop a local track. The player supports seeking, restart, pause, volume and mute. Available audio formats depend on the browser.
- **Use microphone** requests permission on click. Stop the microphone or return to Sources to release it.
- **Experience demo** plays a silent, 36-second lighting sequence. It works without a media device.
- Switch between **Midwinter**, **Gothic Christmas** and **Symphonic Metal** mid-performance. Preferences include lighting intensity, low intensity and reduced motion.
- Move the pointer or tap the hall to restore the controls. Space toggles playback when the hall has focus.
- **Save this moment** downloads the rendered hall as a PNG. Choose postcard to add a greeting. Landscape exports are 2400 × 1350 pixels and portrait exports are 1600 × 2400.

## Audio and privacy

Web Audio calculates RMS, FFT bands, positive spectral flux and a rough rhythmic pulse. Rolling peaks and a microphone noise floor adapt to input levels. Separate attack and release times map these measurements to the stage, windows, vault, chandelier and transient accents. Each personality has its own beam motion and response. FFT features describe frequency ranges and energy. They cannot identify individual instruments.

Files use temporary object URLs and play through a local audio graph. Microphone samples go to an analyser with no speaker connection. The app does not record or upload either source. Local storage contains only interface preferences.

## Rendering and artwork

The Canvas renderer composites original landscape and portrait ImageGen backplates with coordinate-aligned illumination, window-clipped snow, practical fixture beams and independent candle flames and reflections. A rendering budget limits resolution on slower devices, and drawing pauses when the tab is hidden. The exported PNG uses the same scene compositor.

The two fictional hall backplates were generated with the built-in OpenAI ImageGen tool and encoded as WebP. The [Advent of AI Slop template](https://github.com/QuesmaOrg/advent-of-slop-template) supplies the badge and publishing workflow. No soundtrack is included.

Made with GPT-6 in Codex. Token usage was unavailable in the session.

Run `pnpm install --frozen-lockfile`, then `pnpm dev` or `pnpm build`.

<details>
<summary>ImageGen prompts</summary>

**Landscape**
Use case: historical-scene. Generate one landscape 3:2 hero background for a cinematic interactive light show. Original fictional European Gothic concert hall in winter, sophisticated architectural photograph, premium cinematic realism. Front-row centered perfectly level wide-angle view looking straight at the low concert stage, symmetry of architecture with asymmetric real instruments, deep blue ribbed vaults, two tall tall pointed traceried moonlit windows flanking a darker arched central apse, winter snow and silver bare branches visible beyond their glass. Large unlit but readable antique crystal chandelier hanging in upper center above apse, ornamental side balconies, brass and stone carvings, restrained evergreen garland on balconies, midnight blue shadows with subtle gold reflected on wet-looking polished dark wood plank floor. Stage surface and stage front clearly visible across lower third, entire stage at a realistic medium distance: black grand piano left, wooden cello in stand just left of center, slender central microphone and standalone electric guitar and restrained drum kit right. A pair of small black theatrical spot fixtures visibly mounted on either side under balcony and two near the stage floor. Stage edge is completely clear with NOTHING on it (live program adds 24 candle flames and candles there). NO candles, NO light beams, NO people, NO title, NO text. Dramatic but well exposed details across foreground and sides, preserve broad dark tonal range for animated lighting, no blown windows. The entire stage floor and its lip should sit between 65 and 82 percent of image height, not at bottom. Portal, microphone and chandelier are aligned centrally. Important: static camera, elegant concert space, neutral midnight blue ambient illumination.

**Portrait**, with the landscape image as reference
Use case: historical-scene. Create a 2:3 portrait mobile companion view of the exact fictional European concert hall in reference. Recompose for portrait by viewing from a little farther away with tall soaring vaulted midnight navy roof above. Center stage, crystal chandelier, central mic stand and the two blue traceried Gothic windows must all be completely visible within middle 85% width. Same glossy black grand piano left, cello near it, same electric guitar and restrained drum kit right. Same stone arches, carved brass, evergreen balconies and moonlit windows with snow and branches. Stage front lip is clearly visible at 73% height, timber floor below. Camera straight on, symmetrical, realistic photographic material and restrained moonlit grading. Stage is empty of performers. Same clean stage lip with no candles. No light beams, no text. Mobile screen full-bleed asset for an audio reactive concert.

</details>
