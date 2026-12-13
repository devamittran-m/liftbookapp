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

## Install on iPhone
Open https://devamittran-m.github.io/liftbookapp/ in Safari → Share → Add to Home Screen.

No build step: plain HTML, CSS and JS modules (Preact + htm vendored in `vendor/`).
