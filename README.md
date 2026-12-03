# Kids Planner

A private family planner for the kids' classes, exams, school dates and weekly lunches. One parent keeps it up to date on their iPhone, and events go into a shared iPhone Calendar with alerts so the whole family sees them.

**Your data stays on your device.** Everything is saved in the browser's local storage on the phone. Nothing is sent to a server, and nothing personal is stored in this repository.

## What it does

| Area | What you get |
| --- | --- |
| Today | Today and tomorrow with times, a colour per kid, clash warnings, the day's lunch, and the next two weeks of exams, school dates and deadlines |
| Week and Month | Every class and event by day, a kid filter, and "No class" days shown struck through |
| Voice | Tap the blue mic and say it, like "Boo has RSM every Wednesday 5 to 7" or "Pooh has a class today 6:30 to 8:30". The app fills in kid, date, times and weekly days, and you check and fix it before saving. Nothing is sent anywhere: Safari turns speech into text, and simple rules on the phone read it |
| Add | One-off events and weekly series (until a date or for a number of sessions), grouped under programs such as RSM |
| Import | Paste a newsletter such as RSM's "Important Dates" email, or load a school .ics file. Grade tags like "Gr 4-9" suggest the right kid, and you review everything before it is saved |
| Lunch | A weekday lunch grid per kid, favourite lunches, copy last week |
| Family | Kids, programs, reminder lead times, "Add everything to iPhone Calendar", backup and restore |

"No class" and break dates in a program automatically skip that program's weekly sessions, both in the app and in the calendar file it creates.

## Use it

Open the GitHub Pages link: https://chandrukk.github.io/kids-planner/

- **iPhone:** open in Safari, tap Share, then **Add to Home Screen**.
- **Reminders:** in the Calendar app, create a calendar called "Kids" and share it with your partner. In Kids Planner, tap an event, then **Add to iPhone Calendar** (or Family, then **Add everything to iPhone Calendar**) and pick the "Kids" calendar. Alerts are included.
- **Backup:** Family, then **Save backup file**. Use **Restore from file** to move to a new phone.

## Run locally

No build step. From the repo folder:

```
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Tests

```
node tests/voice-parse.test.js
```

## Files

- `index.html`: page shell
- `voice-parse.js`: reads a spoken sentence into draft events (kid, date, times, weekly days, until or number of sessions)
- `app.js`: data model, recurrence and skip rules, views, newsletter and .ics import, iPhone Calendar (.ics) export, backup
- `styles.css`: phone-first layout, light and dark mode
- `sw.js`, `manifest.webmanifest`, `icons/`: installable app and offline support

## Project documents

- [Requirements and backlog](https://claude.ai/artifact/JmzmH6hh3ojF88qt9J5gmD): the one place for requirements and enhancement ideas
- [Development tracker](https://claude.ai/artifact/RTBcVALcmKSm57C9J6EUaY): what is built and what is not
