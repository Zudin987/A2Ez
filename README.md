# A2Ez Combat Meter

A lightweight, replay-driven Aion 2 meter UI. Open `index.html` in a modern browser. It uses local files and requires no install or server.

Each of the eight Global classes uses a Lucide glyph in a beveled badge. Its DPS, damage and healing bars share the icon’s color, including after players change rank. The selected player’s icon also appears in the skill window.

The built-in Ludra demo starts partway through a fight. Watch the boss HP drain, player bars fill, and party rows slide as ranks change. Hover over the HP percentage for the exact remaining and maximum HP. The play/pause button in the title stops or resumes playback. The demo starts paused when reduced motion is enabled.

**DPS**, **DMG**, and **HPS** switch the rankings and footer aggregate. Click a player to see their rate, total, overall crit rate, and each skill's hits, crit rate, output and share of that player's output. In HPS mode these are healing stats. Select the same row again, press Escape, or use the close button to return to the meter.

The sliders icon in the title opens the replay controls, file picker and window opacity setting. Opacity affects the meter and skill window backgrounds while keeping the text fully visible. The browser saves the setting when local storage is available.

This version runs on recorded or synthetic combat events. Aion 2 live capture and a native always-on-top window are outside this UI implementation.

## Icon credits

A2Ez uses Lucide glyphs also used by AION2 Combat Meter and Daevalog. The SVG artwork is bundled for offline use. See the [upstream icon files](https://github.com/lucide-icons/lucide/tree/2f44fd7ca3943a86f73de4416ab316c8261eb232/icons) and [license notices](assets/lucide-LICENSE.txt).

## Replay files

Use **Open replay** to load a local JSON file. Combat time and event timestamps are in milliseconds. Each event represents one hit or heal. The event type defaults to `damage`, and the critical flag defaults to `false`. The meter computes DPS and HPS over the elapsed fight time, with a one-second minimum denominator. Files are processed locally.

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
