# Liftbook

A personal workout tracker for iPhone (installable web app, works offline).

- 880 exercises with photos and instructions (from [free-exercise-db](https://github.com/yuhonas/free-exercise-db), public domain)
- Routines with folders, plus starter programs
- Live workout logging: sets, reps, weight, set types, previous values, rest timer
- Plan tab: a weekly training plan built from your height, weight, goal weight, experience, schedule and equipment
  - Daily calories and protein (Mifflin-St Jeor), a weekly rate toward the goal weight and a timeline
  - 3-week blocks that rotate rep focus and accessory exercises, with deload weeks
  - Suggested weights from your logged sets, and calories that adjust to your weigh-in trend
- History, calendar, personal records, charts, weekly volume, sets per muscle, body weight
- kg / lbs, follows the iPhone's light or dark mode
- Data stays on the phone; export/import backups from Settings

- Today dashboard: activity rings (steps, active calories, move minutes), calories burned vs eaten, timeline
- Voice logging: say sets during a workout ("bench press 80 for 5", "same again", "undo") or log food, activities, steps and weight
- Steps: sync from Apple Health with an iPhone Shortcut, or enter/speak them
- Food and activity log (built-in common foods incl. Indian dishes; activity calories from the 2024 Compendium of Physical Activities)
- Stats: week / month / year steps and calories, daily and monthly totals, plus training charts

## Install on iPhone
Open https://devamittran-m.github.io/liftbookapp/ in Safari → Share → Add to Home Screen.

No build step: plain HTML, CSS and JS modules (Preact + htm vendored in `vendor/`).
