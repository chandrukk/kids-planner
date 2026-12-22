# Kids Planner

A private family planner for the kids' classes, exams, school dates and weekly lunches. One parent keeps it up to date on their iPhone, and events go into a shared iPhone Calendar with alerts so the whole family sees them.

**Your data stays on your device unless you turn on sharing.** Everything is saved in the browser's storage on the phone, and nothing personal is stored in this repository. Photo reading sends that photo to Google Gemini with your own API key. Sharing keeps an encrypted copy (AES-GCM, key only on your phones) in a private GitHub gist; the Kids calendar feed in that gist is not encrypted, because the Calendar app has to read it, so only give its link to family.

## What it does

| Area | What you get |
| --- | --- |
| Today | Today and tomorrow with times, a colour per kid, clash warnings, the day's lunch, and the next two weeks of exams, school dates and deadlines |
| Week and Month | Every class and event by day, a kid filter, and "No class" days shown struck through |
| Homework | A list per kid of what's due: overdue, today, tomorrow, the next 7 days and later. Tick it off when it's done. Homework can repeat every week (like RSM, leaving out the program's "No class" dates), and it shows under each day in Week and Month, on Today, and in the summaries. From a class, **Add homework for the next class** fills in the due date |
| Scores | Exam results and progress notes per kid and test (CML, MOEMS, RSM...), with the latest, average and best, a line chart of the trend, and what changed since last time. Results with different totals are compared as percentages. Exams from the planner that still need a score are listed. Scores are never put in the calendar feed |
| Voice | Tap the blue mic and say it, like "Boo has RSM every Wednesday 5 to 7" or "Pooh has a class today 6:30 to 8:30". The app fills in kid, date, times and weekly days, and you check and fix it before saving. It also takes homework ("Boo has math homework due Friday") and scores ("Boo got 24 out of 30 on CML"). Nothing is sent anywhere: Safari turns speech into text, and simple rules on the phone read it |
| Add | One-off events and weekly series (until a date or for a number of sessions), grouped under programs such as RSM |
| Import | Paste any email or newsletter (RSM, school, coach) and Google Gemini finds the dates, times and weekly classes; without a key, or if Gemini fails, a quick reader takes lines that start with a date. Pick the Edison district calendar **PDF** and Gemini reads the holidays, closings and early dismissals for every kid. A school .ics file works too. Grade tags like "Gr 4-9" go to the right kid, past and duplicate dates are left out, and you review everything before it is saved |
| Photos | Take or pick a photo of a school calendar or a flyer (RSM, Scholars...), say which kid it's for, and Google Gemini reads every date. School holidays and early dismissals go to every kid. You check and fix each date, remove any you don't want, then save them all. Each photo stays in a tagged photo library on the phone (School calendar, RSM flyer...) so you can look at it again later |
| Lunch | A weekday lunch grid per kid, favourite lunches, copy last week, lunch ideas, **Fill empty days with ideas**, and a **grocery list** built from the week's lunches, grouped by aisle, with ticks while you shop (kept on that phone) and **Send list**. Tap a lunch under "What's in each lunch" to set its items, or ask Gemini for lunches the app doesn't know |
| One date only | Tap a class in a weekly series, then **Change this date only** to move that one session to another day, time or place, add a note, or swap the driver. The rest of the series stays the same, and **Undo the change** puts it back |
| What to bring | Each event has a "What to bring" list (calculator for CML, cleats for soccer, permission slips), with ideas based on the event's name. Tick things off per date; what's left shows as "Bring 2" on the event and in the summaries |
| Drivers | Add drivers in Family (Dad, Mom, a carpool), then say who drops off and who picks up for each event or a single date. Today shows "Driving today" with when to leave for pick-up, and the calendar gets a pick-up alert before the class ends |
| Summaries | Today has **Today's summary** and **Week ahead**: classes, what to bring, who drives and lunch, ready to read or send by text. With sharing on, both phones also get them as 7am and Sunday-evening alerts from the Kids calendar (times are set in Family) |
| Sharing | Family, then **Share with your wife's phone**: the planner is encrypted on the phone and kept in a private GitHub gist with your own token. The other phone joins with a code and shows the planner (view only), updating when it's opened. Both phones can subscribe to the **Kids calendar feed**, which updates itself with every event, alert and summary |
| Family | Kids, programs, drivers, reminder lead times, Gemini key for reading photos, PDFs and emails, "Add everything to iPhone Calendar", backup and restore |

"No class" and break dates in a program automatically skip that program's weekly sessions, both in the app and in the calendar file it creates.

## Use it

Open the GitHub Pages link: https://chandrukk.github.io/kids-planner/

- **iPhone:** open in Safari, tap Share, then **Add to Home Screen**.
- **Reminders:** in the Calendar app, create a calendar called "Kids" and share it with your partner. In Kids Planner, tap an event, then **Add to iPhone Calendar** (or Family, then **Add everything to iPhone Calendar**) and pick the "Kids" calendar. Alerts are included.
- **Backup:** Family, then **Save backup file**. Use **Restore from file** to move to a new phone.

## Photo reading setup

Get a free Gemini API key at https://aistudio.google.com/apikey (or reuse the one from the price estimator), then paste it in Family, then **Gemini reading**. The key is kept on the phone only and is not in backup files. Photos are stored on the phone (IndexedDB) and are not in backup files either.

## Sharing setup

1. On GitHub: Settings, Developer settings, Personal access tokens, **Tokens (classic)**, Generate new token, tick only **gist**. (The Family tab has a link that opens this page with "gist" already ticked.)
2. In Kids Planner on your phone: Family, **Share with your wife's phone**, paste the token, **Turn on sharing**.
3. Send the join code to the other phone. There, open Kids Planner **from the home screen** (home screen apps keep their own storage, separate from Safari), go to Family, **Join a shared planner**, and paste the code.
4. On each phone, tap **Subscribe in Calendar** for the Kids calendar. When iPhone shows the new calendar, turn **Remove Alerts** off so the alerts ring. If you added events to iPhone Calendar before, delete those copies.

The token stays on your phone and is not in backup files or the join code.

## Run locally

No build step. From the repo folder:

```
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Releasing

Bump the version in three places together: `APP_VERSION` in app.js, `version.json`, and the `?v=` on the script and style tags in index.html (plus the cache name in sw.js). The home-screen app checks `version.json` each time it comes to the front and reloads itself when the version changed.

## Tests

```
node tests/voice-parse.test.js
node tests/photo-read.test.js
node tests/family.test.js
node tests/sync.test.js
node tests/lunch.test.js
node tests/study.test.js
```

## Files

- `index.html`: page shell
- `lunch.js`: lunch ideas, what goes into each lunch, the grocery list and filling empty days
- `voice-parse.js`: reads a spoken sentence into draft events (kid, date, times, weekly days, until or number of sessions)
- `photo-read.js`: builds the Gemini request for a photo and turns its answer into draft events (dates, times, weekly classes, whole-school dates)
- `family.js`: one-date changes to a series, what-to-bring lists and ideas, pick-up times, and the morning and week summaries
- `study.js`: homework due dates, score trends and their chart, and reading a spoken score
- `sync.js`: encryption and the GitHub gist calls for sharing between phones
- `app.js`: data model, recurrence and skip rules, views, newsletter and .ics import, iPhone Calendar (.ics) export, backup
- `styles.css`: phone-first layout, light and dark mode
- `sw.js`, `manifest.webmanifest`, `icons/`: installable app and offline support

## Project documents

- [Requirements and backlog](https://claude.ai/artifact/JmzmH6hh3ojF88qt9J5gmD): the one place for requirements and enhancement ideas
- [Development tracker](https://claude.ai/artifact/RTBcVALcmKSm57C9J6EUaY): what is built and what is not
