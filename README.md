# workhours 9.12 line, source of build 210

This is the web app that ships inside `loader-work-hours-v9.12.7-build210-d8a76b0c.apk`
(versionCode 210, versionName 9.12.7, package com.loader.workhours).

The app is a WebView: the Android shell is unchanged from 9.12, and everything that
changed since lives in `assets/`. To build:

1. Take the 9.12 APK the shell came from (versionCode 139 in this line).
2. Replace its `assets/` folder with the one here.
3. Set versionCode/versionName in `AndroidManifest.xml` (binary XML; `build/patch_manifest.py`
   does the string and integer swap in place).
4. Repack the zip, zipalign, and sign with the project keystore (`build/repack.py` is the
   script used for 210; it expects the keystore path and the SDK build-tools on disk).

`diff-from-9.12/` holds unified diffs of the four files that changed against the 9.12
assets, so the changes can be read without the binary.

What changed in this line, in order:

- «جاز لاستخدام تاني» in the gas tab: a third button, a sheet with date, litres, an
  optional reason and a live preview of the day's F cell, its own filter chip, a movement
  row with تعديل that can edit or delete it. It subtracts from the per-hour diesel figure
  only; the balance is untouched. Stored per day as a list, written into column F as a line
  in front of his own note, and recognised again on import so a re-import cannot duplicate it.
- The per-hour figure is computed in one place (`monthDiesel`) and the caption reads the
  same numbers, so the two cannot drift apart.
- The export builds the workbook itself from the app's own template, in the company's twelve
  columns, carrying the company's formulas: the date chain, the balance chain with his double
  sign up to row 28, the totals row, the hours total, the per-hour cell, and the entitlement
  block. The app writes data cells only and never writes a formula of its own into a cell
  that holds one of his. Times use the app's notation (10.5 for half past ten), an explicit
  zero in his file is written as a zero, and a genuinely empty cell stays empty.
- `report-layout.js` was regenerated from his December-era sheet structure so the generated
  workbook has his columns and headers, not the shifted layout with an extra minutes column.

Nothing in here contains his spreadsheet or his data.
