# Kids Planner

A private family planner for the kids' classes, exams, school dates and weekly lunches. One parent keeps it up to date on their iPhone, and events go into a shared iPhone Calendar with alerts so the whole family sees them.

**Your data stays on your device.** Everything is saved in the browser's storage on the phone, and nothing personal is stored in this repository. The one exception is photo reading: when you read a photo, that photo is sent to Google Gemini with your own API key.

## What it does

| Area | What you get |
| --- | --- |
| Today | Today and tomorrow with times, a colour per kid, clash warnings, the day's lunch, and the next two weeks of exams, school dates and deadlines |
| Week and Month | Every class and event by day, a kid filter, and "No class" days shown struck through |
| Voice | Tap the blue mic and say it, like "Boo has RSM every Wednesday 5 to 7" or "Pooh has a class today 6:30 to 8:30". The app fills in kid, date, times and weekly days, and you check and fix it before saving. Nothing is sent anywhere: Safari turns speech into text, and simple rules on the phone read it |
| Add | One-off events and weekly series (until a date or for a number of sessions), grouped under programs such as RSM |
| Import | Paste a newsletter such as RSM's "Important Dates" email, or load a school .ics file. Grade tags like "Gr 4-9" suggest the right kid, and you review everything before it is saved |
| Photos | Take or pick a photo of a school calendar or a flyer (RSM, Scholars...), say which kid it's for, and Google Gemini reads every date. School holidays and early dismissals go to every kid. You check and fix each date, remove any you don't want, then save them all. Each photo stays in a tagged photo library on the phone (School calendar, RSM flyer...) so you can look at it again later |
| Lunch | A weekday lunch grid per kid, favourite lunches, copy last week |
| Family | Kids, programs, reminder lead times, Gemini key for photo reading, "Add everything to iPhone Calendar", backup and restore |

"No class" and break dates in a program automatically skip that program's weekly sessions, both in the app and in the calendar file it creates.

## Use it

Open the GitHub Pages link: https://chandrukk.github.io/kids-planner/

- **iPhone:** open in Safari, tap Share, then **Add to Home Screen**.
- **Reminders:** in the Calendar app, create a calendar called "Kids" and share it with your partner. In Kids Planner, tap an event, then **Add to iPhone Calendar** (or Family, then **Add everything to iPhone Calendar**) and pick the "Kids" calendar. Alerts are included.
- **Backup:** Family, then **Save backup file**. Use **Restore from file** to move to a new phone.

## Photo reading setup

Get a free Gemini API key at https://aistudio.google.com/apikey (or reuse the one from the price estimator), then paste it in Family, then **Photo reading**. The key is kept on the phone only and is not in backup files. Photos are stored on the phone (IndexedDB) and are not in backup files either.

## Run locally

No build step. From the repo folder:

```
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Tests

```
node tests/voice-parse.test.js
node tests/photo-read.test.js
```

## Files

- `index.html`: page shell
- `voice-parse.js`: reads a spoken sentence into draft events (kid, date, times, weekly days, until or number of sessions)
- `photo-read.js`: builds the Gemini request for a photo and turns its answer into draft events (dates, times, weekly classes, whole-school dates)
- `app.js`: data model, recurrence and skip rules, views, newsletter and .ics import, iPhone Calendar (.ics) export, backup
- `styles.css`: phone-first layout, light and dark mode
- `sw.js`, `manifest.webmanifest`, `icons/`: installable app and offline support

## Project documents

- [Requirements and backlog](https://claude.ai/artifact/JmzmH6hh3ojF88qt9J5gmD): the one place for requirements and enhancement ideas
- [Development tracker](https://claude.ai/artifact/RTBcVALcmKSm57C9J6EUaY): what is built and what is not
