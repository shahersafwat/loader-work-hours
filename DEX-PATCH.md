# Native code (classes.dex)

## Build 137: one file per day, and the name that is really stored

Two methods added, one call site changed; every other method is the same code.

    @JavascriptInterface String saveExportReplace(String base64, String name, String mime)
    private             String replaceInDownloads(byte[] bytes, String name)
    private             String downloadsJsonStored(Uri uri, String fallback)

`saveExportReplace` validates exactly like `saveExport` (same base64 size guard, same
`[\p{L}\p{N} ._()\-]{1,80}` name guard) and hands the bytes to `replaceInDownloads`:

* SDK 29+: `downloadsUri(name)` finds the row that already holds that name. If it is there the
  bytes are written over the file with `openOutputStream(uri, "wt")` and the row is reused, so
  Downloads keeps **one file per day** instead of `name (2).xlsx`, `name (3).xlsx` … (his
  build-136 Downloads held 17 copies of one day, which is why he was deleting files by hand).
* No row (file deleted, first share of the day, fresh install): it falls through to the ordinary
  `saveToDownloads`, the same path the export button uses.
* SDK < 29: `saveToDownloads` only; that branch writes the file itself with `FileOutputStream`.

`downloadsJsonStored` is the other half of the bug. Until build 136 the JSON reported the name the
app *asked* MediaProvider for. MediaProvider dedupes against the files actually on disk and can
store the file under a different name (`name.xlsx (1)`), so `shareSavedFile` → `downloadsUri`
looked up a name that did not exist, returned false, and the page printed
«المشاركة ما تمتش — بناء 136: share». `saveToDownloads` now builds its JSON from the row it just
wrote (`_display_name` of the returned uri), so the reported name is always the stored one.
The `SDK < 29` branch of `saveToDownloads` still calls `downloadsJson` directly and is untouched.

Rebuild recipe unchanged (baksmali/smali 2.5.2). Verified with `d8 --min-api 23` and by diffing
`dexdump -d` of build 136 against build 137 with addresses stripped: the only differences are the
three new methods and the shifted call in `saveToDownloads`.

## Build 126: three methods added for the backup store

`classes.dex` is the build-113 dex plus three methods on `MainActivity$Bridge`:

    @JavascriptInterface String  readKey(String name)
    @JavascriptInterface boolean storeKey(String name, String value)
    @JavascriptInterface boolean removeKey(String name)

Names starting with `bk:` go to a **second** SharedPreferences file, `ledger-backups`; every other name
goes to the existing `ledger` prefs (the one holding `rows`). That split matters: the daily backup is a
full copy of the data (~65 KB and growing), and SharedPreferences rewrites the whole file on every
commit. Keeping the backup in its own file means a normal save still rewrites only the small `ledger`
file, and the big file is touched once a day at most.

`storeKey` keeps the same 1.8 MB guard as `store`, and all three catch exceptions and return a safe
value ("" / false).
## Build 127: one more method, for the contact card

    @JavascriptInterface boolean openUrl(String url)

Starts `ACTION_VIEW` with the url as a Uri (plus `FLAG_ACTIVITY_NEW_TASK`), and only accepts strings
starting with `http`. No permission is involved: `ACTION_VIEW` on an https link is an ordinary intent,
and wa.me hands off to WhatsApp when it is installed and to the browser when it is not. It returns
false if nothing could be started, and the page then shows a toast instead of navigating: the WebView
has no `shouldOverrideUrlLoading`, so a plain link would load the page inside the app.

Both additions keep the class list and every other method identical; `d8` parses the result and the
shipped dex disassembles cleanly.
## Build 129: two more, for the bottom tiles

    @JavascriptInterface boolean openUrlPkg(String url, String pkg)
    @JavascriptInterface String  shareApk(String name)

`openUrlPkg` is `ACTION_VIEW` with an optional target package, so the page can ask for WhatsApp
specifically (`com.whatsapp`, then `com.whatsapp.w4b`) and know whether anything handled it; it returns
false when the intent throws, and the page then falls back to `tel:` on the dialer and finally to a
toast. `shareApk` reads the running APK (`ApplicationInfo.sourceDir`), hands the bytes to the existing
`saveToDownloads` through `access$3` (the same MediaStore path the Excel export uses), corrects the
stored mime type to `application/vnd.android.package-archive`, and shares that URI with the same
ACTION_SEND shape `shareSavedFile` uses (EXTRA_STREAM, ClipData, read grant), trying WhatsApp first and
falling back to a chooser. It never touches the data store.

## Build 135: the wrong descriptor, and device info

Build 134 called `Intent.setClipData` as if it returned an Intent. The framework method is
`setClipData(Landroid/content/ClipData;)V` - void. A method with the Intent return type exists on no
Android version, so both share paths died on `NoSuchMethodError` with the message pointing at
framework.jar. The app's own pre-existing share code (`lambda$5$com-loader-workhours-MainActivity`, the
"share the last saved file" path) calls it with `)V` and works, which is what proves the descriptor was
mine and not the ROM's. Both share methods no longer touch ClipData at all: the read grant rides on
FLAG_GRANT_READ_URI_PERMISSION together with EXTRA_STREAM.

New `@JavascriptInterface String deviceInfo()` returns `sdk=<SDK_INT> <Build.MODEL>`; the page reads it
when settings opens and puts it on the tap line and in the recorded error, so the next photo carries the
device's API level and model.

API audit of everything the share path touches, against the SDK's api-versions database: minSdk 23,
targetSdk 34, and the highest level in this code is Environment.getExternalStoragePublicDirectory /
DIRECTORY_DOWNLOADS at API 8. The only symbol above 23 is MediaStore.Downloads.EXTERNAL_CONTENT_URI
(API 29), which is the pre-existing export code, guarded at runtime by SDK_INT >= 29.

## Build 134: the guard bug, and a direct share

Build 132's `shareApk` had three inverted null guards. `if-eqz p1, :cond_name` jumps to the
continuation when p1 is **null**, so a perfectly good file name fell through to `return "no-name"`
on the first instruction and the method never reached the read, the copy or the intent. That is why
the button did nothing on the phone and why the trace read `no-name` twice. All three are now
`if-nez` (jump over the failure when the value is present):

    :cond_name  (name)   :cond_path (sourceDir)   :cond_saved (saveToDownloads JSON)

New `@JavascriptInterface String shareApkDirect(String name)`, tried before the copy:

* reads `ApplicationInfo.sourceDir`, checks `File.isFile()`, takes the byte count
* builds `content://com.loader.workhours.exports/<name>` with `Uri.Builder` (appendPath encodes it),
  so the receiver's `_display_name` is the real file name we passed
* ACTION_SEND, type `application/vnd.android.package-archive`, EXTRA_STREAM, EXTRA_SUBJECT,
  ClipData read grant, chooser, `startActivity`
* returns `ok:direct:<bytes>:<path>`, or `direct:noname` / `direct:nopath` / `direct:nofile`, or the
  throwable's text. No `resolveActivity` check: with package visibility on Android 11+ it reports a
  false "no handler".

`ExportProvider` now serves that uri: `resolve` maps any path segment ending in `.apk` to
`getContext().getApplicationInfo().sourceDir`, `getType` returns the apk mime type, and the existing
`query` already answers `_display_name` (last path segment) and `_size`. Nothing is copied for this
path.

The page calls `shareApkDirect` first and only calls `shareApk` (the Downloads copy) when the direct
share did not answer `ok`. Tokens from the copy path are now prefixed `copy:` (`copy:noname`,
`copy:nopath`, `copy:save-null`, `copy:save-empty`, `copy:no-uri`, `copy:no-uri-end`) and it answers
`ok:copy:<bytes>`.

## Build 132: shareApk speaks

`shareApk` keeps its name and its `String` argument but now returns a **status string** instead of a
boolean: `"ok"` when the file was written and the chooser started, otherwise one short token naming the
step that failed. Nothing returns silently any more:

    no-name       empty filename argument
    no-path       ApplicationInfo.sourceDir is null
    read          <exception from reading the APK bytes>   (caught below, reported as its class+message)
    save-null     access$3 returned null
    save-empty    access$3 returned "" (its own internal failure: no Downloads row, no stream,
                  write/close/update failure, or no write permission on API < 29)
    no-uri        the JSON from saveToDownloads has no "uri" key
    no-uri-end    the uri value has no closing quote
    ok            saved and shared

The whole body sits in a single `try` with `.catch Ljava/lang/Throwable;` (not `Exception`, which is what
let build 131 die silently on the Java bridge thread) and the handler returns
`throwable.toString()`, so even an `Error` such as `NoSuchMethodError` comes back to the page as text.

Two fixes went in with the reporting: the APK bytes are read with `DataInputStream.readFully` (build 131
used a single `FileInputStream.read([B)`, which may legally return fewer bytes than the file length and
then fell into the silent `return false`), and the post-write `ContentResolver.update` that rewrote the
stored mime type from xlsx to apk is gone, so a rejected update can no longer abort the share before the
intent is built. The intent itself is unchanged: ACTION_SEND, type
`application/vnd.android.package-archive`, EXTRA_STREAM, ClipData read grant, chooser.

 The other 115 methods are byte-for-byte the same code: baksmali → smali → dexdump
comparison of every method's instructions shows no change, and the class list is identical.

Rebuild recipe (tool jars from Maven, baksmali/smali 2.5.2 + dexlib2, util, guava, jcommander,
antlr-runtime):

    CP=/tmp/smalitool/baksmali.jar:/tmp/smalitool/dexlib2.jar:/tmp/smalitool/util.jar:/tmp/smalitool/guava.jar:/tmp/smalitool/jcommander.jar:/tmp/smalitool/antlr.jar
    java -cp "$CP" org.jf.baksmali.Main d classes.dex -o /tmp/sm
    # edit /tmp/sm/com/loader/workhours/MainActivity\$Bridge.smali
    CP2=/tmp/smalitool/smali.jar:/tmp/smalitool/dexlib2.jar:/tmp/smalitool/util.jar:/tmp/smalitool/guava.jar:/tmp/smalitool/jcommander.jar:/tmp/smalitool/antlr.jar
    java -cp "$CP2" org.jf.smali.Main a /tmp/sm -o classes.dex
    /tmp/hours/tools/android-14/d8 --min-api 23 --output /tmp/d8out classes.dex   # parse check
    ./build-sign.sh <code> 9.9

## Build 124: no native changes

`classes.dex` in that tree was the original build-113 dex, byte for byte (md5
117e87e0672eeea6c1b4f0c0f6caf53b, 11 @JavascriptInterface methods, no onResume override).

Builds 114-123 hand-patched the dex (a cache/app-dir share writer, a chunked transport, a provider
fallback and a Downloads cleanup in onResume). All of it was removed in build 124, when the share
was reduced to the two calls the app already had and had always worked on the device:

    bridge.saveExport(base64, "loader-hours-<device date>.xlsx", xlsx mime)
    bridge.shareSaved(thatName)

The share button therefore writes a normal export file into التنزيلات, shares it, and leaves it
there, exactly like the export button. No cleanup, no deletion, no extra native surface.
