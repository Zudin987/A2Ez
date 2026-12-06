# A2Ez Combat Meter

A lightweight, replay-driven Aion 2 meter UI. Open `index.html` in a modern browser. It uses local files and requires no install or server.

The built-in Ludra demo starts paused. Press **Play** to see the DPS bars update and party ranks reorder as the fight unfolds. Click a player for skill totals, hit counts and crit rate. The **Damage** and **HPS** buttons switch the meter and breakdown to the corresponding totals. **Compact view** fits the meter into a narrow window, and selecting a player opens their full breakdown.

This version runs on recorded or synthetic combat events. Aion 2 live capture and a native always-on-top window are outside this UI implementation.

## Replay files

Use **Open replay** to load a local JSON file. Combat time and event timestamps are in milliseconds. Each event represents one hit or heal. The event type defaults to `damage`, and the critical flag defaults to `false`. The meter computes DPS and HPS over the elapsed fight time, with a one-second minimum denominator. Files are processed locally.

```json
{
  "encounter": "Practice",
  "durationMs": 15000,
  "players": [
    { "id": "ranger", "name": "MrEz", "class": "Ranger" }
  ],
  "events": [
    { "timeMs": 1300, "playerId": "ranger", "skill": "Gale Arrow", "amount": 21500, "critical": true },
    { "timeMs": 5500, "playerId": "ranger", "skill": "Recovery Tonic", "amount": 5200, "type": "healing" }
  ]
}
```
