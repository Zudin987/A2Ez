# A2Ez Combat Meter

## Windows live overlay

Download and run `A2Ez-Setup-0.1.0-beta.3-x64.exe` from the **Windows overlay beta** GitHub Actions run. Setup installs Microsoft Edge WebView2 when needed.

1. Run A2Tools on the same PC as Aion 2. Enable **Stream overlay** once in **Settings → Streaming** if it is off.
2. Open **A2Ez Live Overlay** from Start or the desktop shortcut. A2Ez reads the enabled feed's settings from your Windows profile and connects automatically.
3. Drag the title bar to place the overlay over the game. Use A2Ez's lock to let clicks pass through. Opening the shortcut again brings back the existing window.

For a custom A2Tools setup, select the connection indicator to enter the Meter link manually.

A2Ez reads the current fight and rows from A2Tools' read-only stream. It uses A2Tools' class art, target HP, fight time and party stat when the stream supplies them. Set A2Tools to show Combat Power to get the cyan CP label. A2Ez can change the display metric and rank among the rows A2Tools supplies. Skill breakdowns, ping, FPS, and the other live widgets are available through the A2Tools host and the live add-on pack below.

## Browser replay

A lightweight, replay-driven Aion 2 meter UI. Extract the A2Ez ZIP and open `A2Ez.html` inside the extracted A2Ez folder. It starts the **Party Combat** demo in your browser and uses the files alongside it.

Each class has a matching bar color and badge. A2Ez displays the Aion 2 class PNGs from a local A2Tools folder when you load one. It uses the bundled Lucide glyphs as a fallback.

Combat Power appears in cyan beside the player name when a replay provides `combatPower` or `cp` on the player record. Hover over the compact value for the exact amount. The Ludra demo uses example values.

The built-in Ludra demo starts partway through a fight. Watch the boss HP drain, player bars fill, and party rows slide as ranks change. Hover over the HP percentage for the exact remaining and maximum HP. The play/pause button in the title stops or resumes playback. The demo starts paused when reduced motion is enabled.

**DPS**, **DMG**, and **HPS** switch the rankings and footer aggregate. Click a player to see their rate, total, overall crit rate, and each skill's hits, crit rate, output and share of that player's output. In HPS mode these are healing stats. Select the same row again, press Escape, or use the close button to return to the meter.

The sliders icon opens replay controls and file pickers. The gear opens **A2Ez Settings**. Changes apply immediately and the browser saves preferences when local storage is available. Export a settings JSON to share your layout or move it to another browser.

| Section | Controls |
| --- | --- |
| Meter | Starting metric, row limit, pin your row, party and inactivity filters, CP, share, HP, number formatting, and player name anonymization |
| Appearance | Vertical anchor, side or stacked details, row density, width, spacing, font, palette, opacity, bar colors and textures, title and skill icon size, and motion |
| Tools | Meter visibility, Tools dock, ping, 30-second average FPS, and individual replay tools |
| Advanced | Auto-play, loop, playback speed, update interval, and keyboard shortcuts |

Use **P** to play or pause, **R** to open replay controls, and **S** to open settings. **Esc** closes the active dialog or panel. Set your character name for recordings without a local player ID if you want to pin your own row or apply a texture to it. Pinning keeps the player's actual rank and leaves totals and shares based on the full roster.

This version runs in the browser on recorded or synthetic combat events. The live add-ons use A2Tools for game capture and for game-window visibility and plugin permissions.

## Browser beta

The **Browser beta** workflow checks the JavaScript and attaches the offline ZIP to the Actions run. Extract the ZIP and open `A2Ez.html` inside the versioned folder. Keep the files together. The build contains the browser replay meter and demo.

Build the same ZIP locally with Python 3. Run the settings tests with Node.js 22 or later.

```sh
node --test tests/*.test.cjs
python scripts/build-beta.py
```

The archive is written to `dist/`.

## Combat Tools

The strip under Party Combat shows the latest game-server ping and a rolling 30-second game FPS average from replay samples. Hover over ping for its 30-second average. **Tools** opens Event Timers, Hidden Cube Radar, Black Cloud Cards, Boss Telegraph, and Heal Alert. The demo includes example data for all five panels.

Replays can include a `hud` object. Its optional `timers` array contains `name`, `startMs`, and optional `endMs` using the replay clock. Its `samples` array contains snapshots keyed by `timeMs`. Each snapshot can include:

| Field | Data |
| --- | --- |
| `pingMs`, `fps` | Recorded latency and FPS samples |
| `radar` | `keys` and `cubes` with `templateId`, `x`, and `y` offsets in metres |
| `merchant` | Optional `refreshAtMs` and `cards` with `name`, `kind`, prices, soul counts, and status flags |
| `callout` | `text` and optional `durationMs` |
| `heal` | `party` with `name`, `hpPercent`, and an optional `cleanse` label |

Timers follow play, pause, and seek. Set a snapshot field to `null` to clear it. Replays without HUD samples show an empty state.

### Live add-ons

The companion pack uses A2Tools as its live game-data host. It keeps the four supplied add-ons' existing behavior and adds the A2Ez theme. It includes A2Tools Event Timers and an A2Ez ping and average-FPS widget. Extract the live pack and load its individual folders through **A2Tools → Settings → Plugins → Load plugin folder** with developer mode enabled. Use the included `START-HERE.txt` for the folder list.

To rebuild locally with Python 3, supply your `Features.zip` and an [A2Tools-Plugins source ZIP](https://github.com/taengu/A2Tools-Plugins/archive/207c2d12ec80f24767605bd604e2f40f92497673.zip).

```sh
python companion/build.py Features.zip A2Tools-Plugins.zip A2Ez-Live-Tools.zip
```

## Icon credits

A2Ez uses Lucide glyphs also used by AION2 Combat Meter and Daevalog. The SVG artwork is bundled for offline use. See the [upstream icon files](https://github.com/lucide-icons/lucide/tree/2f44fd7ca3943a86f73de4416ab316c8261eb232/icons) and [license notices](assets/lucide-LICENSE.txt).

## A2Tools icons and ID catalogs

With **Party Combat** open in A2Ez, open the sliders menu and choose **Load A2Tools data**. Select your extracted [A2Tools source folder](https://github.com/taengu/A2Tools-DPS-Meter), which contains `public` and `src`. You can also select its class assets folder by itself. A2Ez recognizes class PNGs in `public/src/assets` or `public/assets`, the English skill and NPC name tables in `src/data/i18n`, and the skill icon lookup in `src/data/skill_icons.json`. Skill images appear when the selected folder contains the corresponding image files.

The import applies to the current page. It updates an open replay in place. A2Ez reads the selected files locally and the repository bundles only the Lucide fallback artwork.

ID-based A2Ez replays can use `targetId` for an NPC, `classPrefix` or `rosterClassId` for a class, and `skillId` for a skill. Class prefixes and roster IDs use separate ranges, as documented in [A2Tools’ class mapping](https://github.com/taengu/A2Tools-DPS-Meter/blob/33148547c743e2c54bff49799ea16b5deaafc990/src-tauri/src/entity/job_class.rs). Explicit replay names take precedence over catalog names. Unknown IDs remain visible as numbers.

An ID-based replay example loads as Punching Bag and shows Deadshot when the A2Tools catalogs are loaded.

```json
{
  "targetId": 2000000,
  "durationMs": 15000,
  "targetMaxHp": 45000,
  "players": [{ "id": "ranger", "name": "MrEz", "classPrefix": 14, "combatPower": 240900 }],
  "events": [
    { "timeMs": 1300, "playerId": "ranger", "skillId": 14010001, "amount": 21500 }
  ]
}
```

## Replay files

Use **Open replay** to load a local JSON file. Combat time and event timestamps are in milliseconds. Each event represents one hit or heal. The event type defaults to `damage`, and the critical flag defaults to `false`. Optionally add `selfPlayerId` at the top level to identify the local player by their roster ID. The meter computes DPS and HPS over the elapsed fight time, with a one-second minimum denominator. Files are processed locally.

For a recording of a single target that starts at full health, include its positive integer `targetMaxHp` to show the HP strip. The meter subtracts damage events from that value. Replays without the field still load, with the HP strip hidden.

```json
{
  "encounter": "Practice",
  "durationMs": 15000,
  "targetMaxHp": 45000,
  "players": [
    { "id": "ranger", "name": "MrEz", "class": "Ranger" }
  ],
  "events": [
    { "timeMs": 1300, "playerId": "ranger", "skill": "Gale Arrow", "amount": 21500, "critical": true },
    { "timeMs": 5500, "playerId": "ranger", "skill": "Recovery Tonic", "amount": 5200, "type": "healing" }
  ]
}
```
