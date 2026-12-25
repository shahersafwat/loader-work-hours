# ساعات اللودر — source, build and signing

Package `com.loader.workhours`. Current tree = versionName 9.20, versionCode 217
(shipped as release v9.20, asset `loader-work-hours-v9.20-build217-7dbff283.apk`,
sha256 `7dbff283576402033ee4d0c568432f5170239b14459245f4140462e6c2fcf855`).

versionName can now change length: `patch_manifest2.py` rebuilds the manifest string pool
instead of overwriting the old entry in place, so 9.9 -> 9.10 works (it patches the file's
root chunk size with it). `patch_manifest.py` is still there and still only accepts
same-length names. The build number is also shown in the app footer from `const APP_BUILD=N`
in `app.js`.

## What is in this tree

- `assets/` — the whole app. `index.html` (markup + inline SVG icons), `app.js`
  (all logic, ~2,300 lines), `styles.css` (Egypt-Trains-style light/dark, accent
  colours), `report-layout.js` (the company sheet layout used for the Excel
  export, generated), `xlsx.full.min.js` (SheetJS), the two Noto Arabic fonts and
  their notices.
- `AndroidManifest.xml` — binary AXML, versionCode 89 / versionName 7.8.
- `classes.dex` — the Java shell: WebView host plus the JS bridge
  (`read`, `store`, `saveExport`, `shareSaved`, `pickFile`, `restart`, version label,
  since build 126 `readKey` / `storeKey` / `removeKey` for the backup store, since build 127
  `openUrl`, since build 129 `openUrlPkg` and `shareApk` for the contact and share tiles,
  since build 137 `saveExportReplace` so a share rewrites the day's file instead of adding a
  copy) and `ExportProvider` for the share `content://` URI. **There are no Java sources for this
  dex.** It is the build-113 binary with those three methods hand-added; see
  `DEX-PATCH.md` for the baksmali/smali recipe. Do not rebuild it from the old v2.0 Java
  sources that may exist elsewhere; treat `classes.dex` as a binary.
- `resources.arsc`, `res/` — icons and theme.
- `patch_manifest.py` — sets versionCode / versionName inside the binary manifest.
- `patch_manifest2.py` — the same, but it rebuilds the string pool, so the versionName may
  change length; `build-sign.sh` uses this one.
- `build-sign.sh` — repack + zipalign + sign + verify.
- The signing keystore is **not** in this repository (see Signing).
- `test/verify.mjs` — browser harness, no device needed. `test/repro-136.mjs` reproduces the
  build-136 share failure against the shipped app.js (`test/fixtures/app-build136.js`),
  `test/share-proof.mjs` renders the before/after Downloads screenshots,
  `test/fake-device.mjs` is the simulated Downloads folder + MediaStore both of them use, and
  `test/rollover.mjs` drives the app on a fake clock across midnight (entry form, log month,
  month tab).

## Build

```
./build-sign.sh 90 7.9          # <versionCode> <versionName>
```

Needs `java`, `python3`, `zip`/`unzip`, and Android build-tools (default
`/tmp/hours/tools/android-14`, override with `ANDROID_BUILD_TOOLS=/path`).

It repacks the tree in the same entry order and compression as the shipped APK,
zipaligns, signs, and prints size, SHA-256, badging, certificate, v1/v2/v3,
alignment and a zip integrity test. Output goes to
`/downloads/loader-work-hours-v<name>-build<code>-<hash8>.apk`, where `<hash8>`
is the first 8 hex digits of the signed file's SHA-256.

A rebuild from this tree with an unchanged version reproduces the shipped build's
payload byte for byte (only the manifest differs, because of the version bump).

## Signing

- keystore: not stored in this repository; alias `androiddebugkey` (the standard
  Android debug key).
- certificate SHA-256 (builds 9.20 / 217 onwards):
  `b8e1145588c90a0cf3ca2f435e74bb4afd2212ab021d12a4d08893b7c5aa85fe`
  (DN `CN=Android Debug, O=Android, C=US`).
- The keystore for that key lives OUTSIDE this repository, in the agent workspace that
  survives environment rebuilds:
  `/workspace/signing/loader-work-hours.jks`, alias `androiddebugkey`, password in
  `/workspace/signing/keystore.pass` (mode 600). Read it from there; never commit it.
  The earlier sessions kept it in `/tmp`, which does not survive, so it was lost twice:
  - up to 9.18 / 215: `157568dc88c10c708f6066fd7ab3c4fe3607931a4f09f9d2938bebba792f5541` (lost)
  - 9.19 / 216: `ed2a8542bc4d21bb96642ed4fc81d4981db9eb94383263e45bfad71409565710` (lost)
  Each loss forces a full uninstall + reinstall, because Android refuses an update signed
  with a different key.
- Every build from 9.20 on must keep this key, and always raise versionCode.
- The keystore is private. Keep it out of this repository, public links and anything he
  might share; it is the only thing that lets him update in place.

## versionName caveat

`patch_manifest.py` overwrites the versionName string in the manifest's string
pool in place, so the new name must encode to the same length as the current one
(7.8 → 7.9 → 8.0 are fine; 7.10 is not). For a longer name use `patch_manifest2.py`,
which rebuilds the pool and fixes the file's root chunk size; build 137 (9.9 → 9.10)
went through it, and `aapt2 dump xmltree` shows the manifest unchanged apart from the
two version attributes.

## Verify after every build

```
aapt2 dump badging <apk> | head -1          # package, versionCode, versionName
apksigner verify --print-certs <apk>        # certificate SHA-256 must match above
apksigner verify -v <apk>                   # v1 / v2 / v3 all true
zipalign -c 4 <apk>                         # alignment
unzip -tq <apk>                             # zip integrity
```

and diff the entry list against the previous build: only
`AndroidManifest.xml`, `assets/*` you edited, and `META-INF/*` may change.

## Things to know before touching the code

- **Storage.** `bridge.read()` / `bridge.store()` are one JSON string in the
  SharedPreferences file `ledger`, key `rows`. `normalizeState()` migrates old
  shapes (day-level diesel, sheet half-hours, notes → sheet column F). An
  in-progress entry is saved in the same blob as `draft`.
- **Shifts are keyed date + shift** (`am` / `pm`), so saving the same shift twice
  replaces it instead of duplicating.
- **Day totals.** `report.months[YYYY-MM].days[YYYY-MM-DD].hours` holds decimal
  hours (2 dp) for the day; `logDayMinutes()` prefers that value and falls back
  to summing the shift rows. `syncDayHours()` rewrites it from the rows on
  save / edit / delete. Anything that edits rows must keep that call in step or
  the day card, month total, overtime and export go stale.
- **`commitRows()`** writes the day's hours / diesel / area *before* it renders
  the log. That ordering is deliberate (v7.8): it makes the log show the new
  totals immediately after an update instead of on the next tab switch.
- **Excel export** is built from the same report records (`workbook()` +
  `report-layout.js`). It must keep matching the app's own numbers; check by
  exporting the same data from the old and new build and comparing bytes.
- Arabic RTL UI, 24-hour times, Arabic-Indic digits through `num()`, sized for
  his phone.

## What 9.20 / build 217 changed

- **H36 (اجمالي ساعات العمل) is a formula again**: `=SUM(H2:H33)`, exactly as in his own
  file, so editing a day by hand updates the total. The cached value written beside the
  formula is the arithmetic sum of the H cells the export writes, so the file never shows
  a number its own formula would not produce. J37 (`H36-H26`), J38 (`H36`) and D39
  (`J34/H36`) are cached off that same sum.
  Known consequence, inherited from his file's format: H is written hours.minutes
  (10.04 = 10h04), so SUM is only right while the minutes parts add up below 60. With
  15.34 + 5.04 it gives 20.38 (correct); with 15.34 + 5.30 it gives 20.64 where the real
  total is 21.04. He asked for the SUM, so the SUM ships.
- **A blank template imports.** A workbook whose twelve month sheets parse but hold no day
  rows (the empty 2027 export) used to be rejected with «الملف مفيش فيه أي يوم فيه بيانات».
  It now imports: the app ends up empty like the file, with its own sheet saying so.
  Files that are not understood at all (no month sheet) are still refused.
- The app's own month numbers (summary card, month footer, day log) stay on real minutes,
  not on the sheet's hours.minutes SUM, so the screen never contradicts itself.

## What v8.2 / build 93 changed

He wants the minutes as a column of their own, written literally (half an hour is
30, not 0.5). The hours column is now whole hours and a new minutes column holds
the leftover 0-59.

- App month tab: الساعات + دقايق side by side (٤ and ٠٤, ٤ and ٣٠, ٠ and ٤٥), with a
  tfoot total row carrying the same two columns (15 / 03). Column widths were
  retuned so date + the four time columns + hours + minutes all fit on his phone
  without scrolling; the table is 646 px wide.
- Exported workbook (`buildWorkbook` -> `monthCellMap`): `report-layout.js` was
  transformed once to insert a column at I. That shifted الرصيد/المنصرف/الوارد/
  رصيد اول المده to J/K/L/M, moved the merges (L36:M36 and friends), widened the
  col list, and added the I header cell «الدقايق». Header row 1 now reads
  التاريخ | ورديه مساء | ورديه صاحيه | تغير الزيت | منطقه العمل | ساعات اللودر |
  الدقايق | الرصيد | المنصرف | الوارد | رصيد اول المده.
  Formulas follow the shift: balance J = M+L-K, opening M = J(previous row),
  K34 = SUM(K3:K33), L34 = SUM(L3:L33), M34 = J33, K36 = SUM(K3:K33),
  K42 = (K39+K40), K43 = K41-K42. H36/I36 hold the month totals as values
  (whole hours / leftover minutes) and D39 (diesel per hour) stays a ready value
  computed from real decimal hours.
- The write-into-his-company-file path (`exportSourceUpdates`) is untouched: same
  columns, same hours.minutes encoding (H16 4.04, H36 15.03) and the same ready
  D39. He writes the company file by hand; the app only updates his copy.
- The app still keeps decimal hours internally for totals, overtime, the oil
  counter and diesel-per-hour.

Harness covers the split (H/I per day, H36/I36, the shifted K/J/M columns, the
tfoot row) and still asserts the source payload is byte-identical to build 92.
The exported workbook was also checked structurally: every XML part parses, no
duplicate cell refs, 11 merges all inside A1:M43.

## What v8.1 / build 92 changed

He corrected the hours format: minutes are written as they are, not as a fraction
of an hour. 4h04 → 4.04, 1h14 → 1.14, 45m → 0.45, exactly half an hour → 0.5
(4h30 → 4.5), whole hours stay whole (6h → 6). Same shape as the times in B-E.

- `encHours(mins)` and `hoursToMins(v)` next to `encSheet()` are the only two places
  that know the format. `encHours` rounds to whole minutes first, so 4h04 can never
  come out as 4.03.
- Written in that form: every H cell in the built workbook, every H cell in the
  write-into-his-company-file payload, the month tab's الساعات cell, and the day
  editor's ساعات اللودر field (which now also *reads* 4,04 / 4,5 / 6 and still
  accepts 4:04).
- `rec.hours` stays decimal hours internally, because the oil counter, the totals
  and diesel-per-hour need real hours. Only the sheet/display boundary encodes.
- Totals: a SUM over hours.minutes cells is meaningless, so H36 is now written as
  a ready value in the same format (`encHours(totalMinutes)`, e.g. 15.03) instead of
  `SUM(H2:H33)`, and D39 (diesel per hour) is written as a ready value computed from
  the real decimal hours instead of `J36/H36`. Both are in the built workbook and in
  the source-file payload, so his own file's total is corrected too. Caveat: the
  native writer has to replace his file's H36/D39 formula cells with these values;
  that part of the dex cannot be tested here.
- Import reads H with `hoursToMins()`, so a typed-only day keeps meaning. Values
  written by older builds in decimal hours will read a few minutes off (4.07 →
  4h07); days that have shifts are exact because the shifts win.
- Log cards still speak in words. `duration()` no longer says «٠ ساعة و٤٥ دقيقة»;
  under an hour it says «٤٥ دقيقة».
- Harness: 14 December (4h04) must export 4.04, 4h30+1h30 → 5.5, 1h14 → 1.14,
  45m → 0.45, a typed 3h30 → 3.5, H36 = 15.03, D39 = 13.29 for 200 L, and the
  month tab shows ٤٫٠٤ / ١٫١٤ / ٠٫٤٥.

## What v8.0 / build 91 changed

He reported that the exported sheet did not match the log: row 14 read 7:36 → 11:40
(4h04) but the hours cell said 4.23.

Root cause: `report.months[key].days[dk].hours` (the H column) is a *stored* value.
When it came from the imported company sheet (or a save made before the times were
edited) it could disagree with the shift rows. `logDayMinutes()` preferred that
stored value, and the month table, the month total, the oil counter and both export
paths all read it, so every number followed the stale H while the row's times said
something else. `4.23` hours is 254 minutes, i.e. 4h14, for a 4h04 shift.

Fix — the shift rows are now the only source of truth for a day that has them:

- `logDayMinutes(dk)` returns `shiftsUnionMins(rows)` when the day has shifts and
  falls back to the stored hours only for typed-only days (no times).
- `monthTotals()` sums minutes through `logDayMinutes` (so month total, overtime,
  per-hour diesel all agree), `oilDayMinutes()` delegates to it too.
- Month table الساعات cell and the day editor show the same number.
- Company-sheet export: `monthCellMap()` H cell and `exportSourceUpdates()` H value
  both come from the rows first, the stored hours second.
- `repairDayHoursFor()` runs inside `normalizeState()`: on load, every day that has
  shift rows gets `hours` rewritten from those rows, so his existing 4.23 becomes
  4.07 without him re-saving anything. `src.hours` is left alone, so the next export
  still knows what his file originally held and rewrites it.
- Sheet columns are unchanged and correct: C=pm from, B=pm to, E=am from, D=am to
  (matching row 2's آلى/من headers), row 3 = day 1, H = decimal hours (needed by
  H36=SUM(H2:H33) and D39=J36/H36). The comma he saw is the Arabic decimal
  separator of the app's month table; the xlsx cell holds a plain number.

Harness now covers it: a seeded state with stale hours (0.5 and 4.23) must come out
as 5h30 and 4h04 in the log, ٥٫٥ and ٤٫٠٧ in the month table, and 5.5 / 4.07 in
H15/H16 of the exported ديسمبر sheet, with H36 = 13.07 and a typed-only day keeping
its own hours.

## What v7.9 / build 90 changed

- Time sheet (`pickTime()`): a secondary **إعادة تعيين** button under تأكيد الوقت
  empties الساعة and الدقيقة on the spot and puts the caret back in الساعة, so a
  prefilled saved time can be cleared and retyped in one tap.
- Confirming with **both** fields empty now clears the time instead of failing
  validation: `times[which]` becomes `null`, the field goes back to «حدد الوقت»,
  the duration card and the draft update. Saved rows are not touched, and the
  save button stays disabled until a complete time pair exists.
- A minute without an hour still errors (الساعة من ٠ لـ٢٣). Closing the sheet with
  X, a swipe or a tap outside still changes nothing.
- Guard in `refreshEntry()`: the «وقت الرجوع في اليوم اللي بعده» note only shows
  when both times are valid, so a half-cleared entry cannot show it.
- Styles: `.time-actions` grid (1.55fr / 1fr) in `styles.css`; the confirm button
  keeps the primary weight, reset is secondary.
- Everything else (duration math, day/month totals, oil counter, Excel export)
  untouched; every v7.8 check in the harness still passes.

## What v7.8 / build 89 changed

- Entry tab prefill: opening تسجيل وردية on a date that already has a saved shift
  fills وقت العمل / وقت رجوع اللودر (and منطقة العمل) from that entry, editable.
  If the selected shift has nothing saved but the other one does, the tab opens
  on the saved shift. Switching صباحي/مسائي loads that shift's saved times.
  Saving updates the same entry: no duplicate row and no "already saved, replace?"
  prompt, because the times came from the saved entry. A day with no entry behaves
  exactly as before (fields stay "حدد الوقت", date and shift type kept).
- Fixed the ordering above so the log's day card and month total are correct on
  the first paint after saving an update.
- Duration arithmetic, month/overall totals and the export are untouched.
  Verified: identical export bytes and identical totals versus build 88 for the
  same dataset.

## What v9.19 / build 216 changed

He sent «ساعات اللودر 2027.xlsx» and said «عاوزك تخلي ده ديفولت تطبيق ساعات اللودر» — the app's
default Excel export must be that file.

- `assets/report-layout.js` regenerated from his file: same 12 sheet names, same 11 merges,
  same column widths / row heights / fills / borders / labels, rows 1–43 only (the trailing
  empty styled rows are gone).
- Column A is now plain text `01-Jan` … `31-Jan`, never a real date, so every month is 31 rows
  and February cannot spill into March. `sheetDayText()` is the only place that formats it.
- Number formats across rows 3–33 are General (two appended cellXfs: `DATA` and `DATE`); his
  file still carried stray `0.00` / date formats on some of those cells, which is the display
  bug he reported the same morning.
- `buildWorkbook(year)` writes all 12 sheets for that year, month *n* → sheet *n*, instead of
  mapping through `month.sheet`. The workbook also carries `docProps/core.xml` with
  `<dc:title>ساعات اللودر YYYY</dc:title>`, which is how the import knows the year of a
  text-date file.
- `I` formulas are `=L{r}+K{r}-J{r}` (his file's `+-J` quirk dropped, like the 2027 file).
- `H36` is written as a **value**, not `=SUM(H2:H33)`: hours are stored 4.04-style, so SUM gives
  a wrong total. Same choice as v8.1.
- Import understands both shapes: real dates (his company file, the old app export) and the new
  text dates (year from the sheet name / title cell / docProps title). Verified: an export from
  9.18 imports into 9.19 with opening balance, shifts, hours, diesel and notes intact.

## What v9.15 / build 212 changed

Launcher icon only. He sent a picture (loader + clock + gears on a warm dark plate) and said
it becomes the icon of ساعات اللودر, «من غير ما تغير حاجه» — nothing else in the app may change.

- `icon-src/loader-hours-icon-source.jpg` is the master art; `icon-src/make_icon.py` regenerates
  every icon resource from it. Crop inside the baked rounded-square frame, then the artwork sits
  on a 108dp canvas at 284/432 (65.8%): its edge midpoints land at 142px from the centre, inside
  the 144px radius of a circle mask, so circle, squircle and rounded-square masks all show the
  loader whole.
- `res-src/res/drawable-<dpi>/ic_launcher_foreground.png` replaces the old vector foreground; the
  adaptive icon keeps its `@drawable/ic_launcher_foreground` reference and resource id (0x7f020000)
  because a bitmap drawable set is still that one resource, just with density variants.
- `color/ic_launcher_background` moved from `#14161b` to `#141210` to match the plate.
- Legacy `mipmap-*/ic_launcher.png` (rounded square) and `ic_launcher_round.png` (circle) redrawn
  from the same art for launchers and system screens that still use bitmaps.
- Everything else is untouched: every file in `assets/` and `classes.dex` are byte-identical to
  9.14 build 211, and `res/drawable/ic_work.xml` and both adaptive-icon XMLs are unchanged.
  `APP_BUILD` in `app.js` is therefore still 211, so the footer says 211 while the package is 212.
- Resource table rebuilt with `res-src/ids.txt`, so color/drawable/mipmap/style/string keep the ids
  the dex and the manifest reference.

## What v9.10 / build 137 changed

He sent a photo of «تسجيل وردية» with the toast «المشاركة ما تمتش — بناء 136: share», right
after deleting old files from Downloads. Two faults, one cause: the share was keyed on a
file *name*.

- `shareCurrent()` wrote a **new numbered copy** on every tap (native `uniqueInDownloads`
  appends « (2)», « (3)» …) and then asked the native side to share it **by name**. Native
  `downloadsUri()` looks a file up with `_display_name=? AND relative_path=?`; when
  MediaProvider had stored the file under a different name (it dedupes against the files on
  disk) or the file was gone, the lookup found nothing, `shareSaved` returned false and the
  page printed the build-tagged error. His Downloads held 17 copies of one day, which is why
  he was clearing it by hand.
- Now: one stable name per day, `loader-hours-<device date>.xlsx`, written through the new
  `bridge.saveExportReplace` (dex 137), which overwrites the existing row instead of
  inserting a new one. `saveToDownloads` also reports the name MediaProvider really stored
  (`downloadsJsonStored`), so the share lookup can no longer miss.
- A missing file is not an error any more: `shareSaved(name)` and the settings button
  «مشاركة آخر ملف محفوظ» (`shareLast()`) fall back to rebuilding the day's file from the
  current data and sharing that. A second write+share attempt covers a file deleted in
  between, and a build without `saveExportReplace` still shares through `saveExport`.
- Messages are plain Arabic with no build tag: «مقدرتش أحفظ الملف في التنزيلات…» for a real
  write failure, «الملف اتحفظ في التنزيلات، بس شيت المشاركة ما فتحش…» when the intent itself
  fails. The technical token goes to `state.shareTrace` (hidden), the readable line to
  `state.shareErr` (settings).
- `test/verify.mjs` section 19 covers it against a simulated Downloads folder + MediaStore:
  two shares leave one file, a deleted file is regenerated and shared, a real write failure
  shows the plain message. `test/repro-136.mjs` reproduces the old failure from the shipped
  app.js.

## What v9.11 / build 138 changed

He opened the app at 00:30 on 15 December and the shift form still said «الاثنين، ١٤ ديسمبر ٢٠٢٦»:
«دلوقتى لما دخلت هنا المفروض دخلنا يوم جديد ليه مغيرش مع نفسه ليوم جديد».

The form's date was the one thing in the app that was fixed at load: `draftDate = dateKey()` ran
once, `#work-date` was set from it, and nothing recomputed "today" afterwards (`renderLog`,
`renderMonth`, the oil tab and every diesel/oil sheet already call `dateKey()` when they render).

- `rollToDate(d)` / `rollFormToToday()`: the form moves to the new day, loads that day's saved
  shift and re-runs the usual prefill. It runs at boot, when the app comes back to the foreground
  (`visibilitychange` + `focus`) and from a midnight timer (`scheduleMidnight`, re-armed after every
  fire and after every resume, so a phone that slept through midnight rolls when it wakes).
- It refuses to touch the form when `editing` (he is editing a saved row), when he picked the date
  himself, when the shown date is in the future, or when the form holds anything he typed.
  `entryDirty` tracks that: the time sheet, the diesel field, the area radios and the date picker
  set it; a draft persisted with `touched:true` restores it. A form that only holds values the app
  prefilled from the saved shift stays "untouched", which is the exact case in his photo.
- Month tabs: `month` (log) and `R.month` (month tab) are remembered as app-chosen (`monthAuto`,
  `reportAuto`) and follow the new month across a month boundary; stepping the month by hand, typing
  one in the month picker, or using the month-tab arrows drops the follow so his choice sticks.
- Not changed: switching to the entry tab still keeps the date it was on, because saving a shift
  leaves the form on that day on purpose (`resetEntry(draftDate, next)`) so the second shift can be
  added; and a saved row being edited is never moved.
- `test/rollover.mjs` covers it on a fake clock: midnight while open, resume after midnight, a typed
  form kept, a hand-picked date kept, an untouched prefilled draft dropped at boot, a typed draft
  kept, the month following into January, and a hand-picked month staying put.

## What v9.12 / build 139 changed

He asked for the refresh to be exactly the round-arrow button beside the date («كأنه بيدوس علي
زار الاعاده»), so the two are now one function.

`refreshToToday(user)` is the whole action: jump to today, drop a draft that belongs to another
date, keep a draft that belongs to today, load that day's saved shift, select صباحي, leave edit
mode, clear the title/labels back to «بيانات الوردية» / «حفظ اليوم», refresh and persist.

- the button (`resetToToday()` → `refreshToToday(true)`) behaves as before: same steps, opens the
  entry tab, and says «رجعنا لتاريخ النهارده.» (or «انت على تاريخ النهارده أصلًا.» when it is
  already today).
- the automatic refresh (`rollFormToToday()` → `refreshToToday(false)`) runs the same function, so
  the form lands in exactly the state the button would leave it in, but it does not switch tabs,
  does not toast, and returns without doing anything when the form holds something he typed or
  picked (`entryDirty`), when he is editing a saved shift, when a sheet is open, or when the shown
  date is today or later.

`test/rollover.mjs` section H asserts the two paths produce an identical form, that the automatic
one leaves the active tab alone, and that the button still toasts.

## Testing without a device

```
node test/verify.mjs
```

Serves `assets/` over http to headless Chrome with a fake `window.WorkHours`
bridge and checks: a blank day, saving, reopening the tab, editing and saving
again, two shifts, shift switching, app restart, deleting, and export. It needs
`puppeteer-core` (for example from `/tmp/hours/tools/node_modules`, the esm
build path) and `/usr/bin/google-chrome`; edit the import path if it moves.
It also covers the v7.9 reset button: prefilled values, reset, retyping, clearing
by confirming empty fields, and the minute-without-hour error.

`/tmp` does not survive between build sessions. If `/tmp/hours/tools` is missing:

```
mkdir -p /tmp/hours/tools && cd /tmp/hours/tools
curl -sL -o /tmp/bt.zip https://dl.google.com/android/repository/build-tools_r34-linux.zip
unzip -q /tmp/bt.zip -d /tmp/hours/tools        # lands as android-14
npm init -y && npm install puppeteer-core@23
```

The harness screenshots land in `/downloads`.

Nothing here installs the APK on a phone. Report it as a signature/package check
plus the harness, not as a device test.
