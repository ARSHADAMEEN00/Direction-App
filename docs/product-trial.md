# Direction · 30-day product trial

**Recommendation** — Run the web trial before funding the Flutter build. The technical pieces work together. Whether people return for reflection and change their plans is still an open question.

## Who might choose it?

Start with Muslim students and early-career professionals balancing prayer, work or study, and family. Test the promise “Plan around prayer and learn what gives you energy.” Avoid assuming a single routine fits everyone. Ameen’s timetable includes an office day and time with a wife. For wider testing, offer a blank schedule and a student preset alongside it, then ask for location and timezone before calculating the day.

| What already exists | What to test in Direction |
|---|---|
| [Structured](https://structured.app/) combines tasks in a visual daily timeline. | Can someone see their next commitment and adapt the day in under 10 seconds? |
| [Rhemn](https://www.rhemn.com/muslim-planner/) places tasks between prayer times. [Deen Over Dunya](https://www.deenoverdunya.ca/planner/) describes splitting conflicting tasks around prayer windows. | Do mosque offsets, Friday rules and warnings make the schedule dependable? Record every wrong time or confusing overlap. |
| [Muslim Pro](https://www.muslimpro.com/) already covers prayer times and Quran reading. | Do people value seeing their reading bookmark alongside family, rest and work? |

These are product descriptions. They establish feature overlap. They do not establish demand, market size, retention or willingness to pay.

## The experiment

Keep a private note about friction once a day. Count days on which the app helped make a decision, never prayers completed. The following are proposed decision thresholds for a personal pilot.

| Period | Trial | Evidence to capture |
|---|---|---|
| Days 1–7 | Use the Now card, adjust the timetable and add one-off plans. Test a missed day. | Count unexpected schedule changes, incorrect times, sync problems and actions that took more than three taps. |
| Days 8–14 | Write a change at night and try the morning suggestion. | Mark whether it became a real action and whether it was worth seeing again. |
| Days 15–21 | Review meaningful moments and energy notes on Friday. | Name a specific change made to next week because of the review. |
| Days 22–30 | Revisit the direction statement. Try a day offline and restore an export using a separate test account. | Compare the first and last week. Record what would be missed if the app disappeared. |

**Proceed to a small beta** if there is no data loss, the app helps on at least four days in the last week, and two weekly reviews lead to a concrete decision. Otherwise, simplify the least-used steps first. Test with five other people before investing in social discovery. Ask them to create a routine, find the next prayer, add an unexpected task and find yesterday’s change without coaching. Repeat after one week. Personal adoption alone cannot validate a broader audience.

## Interface choices

| Option | Fit |
|---|---|
| [Konsta React](https://konstaui.com/react) | Selected for the React PWA. Its iOS mode and segmented control work with the existing Tailwind project. Direction supplies the schedule, artwork, sheet and floating tab layout. |
| [Ionic React](https://ionicframework.com/docs/theming/platform-styles) | Has platform-specific iOS styling. Reconsider if web navigation or native integrations become the product focus. |
| [cupertino_ui 1.1.8](https://pub.dev/packages/cupertino_ui) and [Flutter Cupertino](https://api.flutter.dev/flutter/cupertino/) | Dart options for the future Flutter client. Prototype navigation, date pickers and sheets on a physical iPhone before committing. |

The PWA uses the Apple system font where available and locally bundled Inter elsewhere. Test VoiceOver, large text, keyboard and date picker behavior, contrast, safe areas, and offline relaunch on a physical iPhone. Chromium emulation does not establish native iOS parity.

## Before public launch

- Replace the 4–6 character trial password policy, add verification and recovery, and review privacy and data retention. See [OWASP authentication guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html).
- Verify HTTPS deployment and backups outside the primary cluster. Measure transfer costs before scaling. Currently every edit writes a revision of the entire account document. Split day records and send smaller changes before broad use.
- Provide account deletion for the future iOS app and moderation before publishing user templates. Check [Apple’s review guidelines](https://developer.apple.com/app-store/review/guidelines/). Keep location, history, personal notes and worship records out of public copies.
