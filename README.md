# A2Ez Combat Meter

A lightweight, replay-driven Aion 2 meter UI. Extract the A2Ez ZIP and open `A2Ez.html` inside the extracted A2Ez folder. It starts the **Party Combat** demo in your browser and uses the files alongside it.

Each class has a matching bar color and badge. A2Ez displays the Aion 2 class PNGs from a local A2Tools folder when you load one. It uses the bundled Lucide glyphs as a fallback.

Combat Power appears in cyan beside the player name when a replay provides `combatPower` or `cp` on the player record. Hover over the compact value for the exact amount. The Ludra demo uses example values.

The built-in Ludra demo starts partway through a fight. Watch the boss HP drain, player bars fill, and party rows slide as ranks change. Hover over the HP percentage for the exact remaining and maximum HP. The play/pause button in the title stops or resumes playback. The demo starts paused when reduced motion is enabled.

**DPS**, **DMG**, and **HPS** switch the rankings and footer aggregate. Click a player to see their rate, total, overall crit rate, and each skill's hits, crit rate, output and share of that player's output. In HPS mode these are healing stats. Select the same row again, press Escape, or use the close button to return to the meter.

The sliders icon in the title opens the replay controls, file picker and window opacity setting. Opacity affects the meter and skill window backgrounds while keeping the text fully visible. The browser saves the setting when local storage is available.

This version runs on recorded or synthetic combat events. Aion 2 live capture and a native always-on-top window are outside this UI implementation.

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
