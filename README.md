# ساعات اللودر

تطبيق أندرويد لتسجيل ساعات عمل اللودر: الورديات، الجاز، زيت المحرك، وحساب الشهر، مع تصدير Excel بنفس شكل شيت الشركة.

- الحزمة `com.loader.workhours`، يعمل بدون إنترنت.
- خمس تبويبات: تسجيل وردية، السجل اليومي، زيت المحرك، الجاز، الشهر.
- الوردية بتتسجل بتاريخها ونوعها (صباحي/مسائي)، والحفظ تاني لنفس الوردية بيستبدلها بدل ما يكررها.
- «جاز لاستخدام تاني» بيتخصم من جاز الساعة بس، والرصيد مايتأثرش.
- تصدير Excel مبني من نفس أرقام التطبيق، ونسخ احتياطي واسترجاع، ومشاركة الملف.
- واجهة عربية RTL، ومظهر تلقائي/فاتح/غامق.

## التحميل

آخر نسخة وملف الـ APK: [Releases](https://github.com/shahersafwat/loader-work-hours/releases)

## البناء

التطبيق WebView: الشل الأندرويدي (`classes.dex` و `AndroidManifest.xml` و `res/`) وكوده كله في `assets/`.

    ./build-sign.sh <versionCode> <versionName>

محتاج java و python3 و zip/unzip و Android build-tools. مفتاح التوقيع مش في الريبو، وبناء التحديث لازم بنفس المفتاح عشان يتركّب فوق القديم.
التفاصيل في [BUILD-AND-SIGN.md](BUILD-AND-SIGN.md)، والموارد في [RESOURCES.md](RESOURCES.md)، وتعديل الـ dex في [DEX-PATCH.md](DEX-PATCH.md).
مفيش شيت الشركة ولا بيانات المستخدم في الريبو.

---

# Loader Hours

Android WebView app that logs a loader's working hours and exports the month as the company's Excel sheet.

- Package `com.loader.workhours`, works offline.
- Five tabs: shift entry, daily log, engine oil, diesel, month.
- Shifts are keyed by date + shift (am/pm); saving the same shift again replaces it.
- "Diesel used again" subtracts from the per-hour diesel figure only; the balance is untouched.
- Excel export built from the app's own numbers, backup/restore, and file sharing.
- Arabic RTL UI, auto/light/dark theme.

## Download

Latest release and APK: [Releases](https://github.com/shahersafwat/loader-work-hours/releases)

## Build

The Android shell is binary (`classes.dex`, `AndroidManifest.xml`, `res/`) and the whole app lives in `assets/`.

    ./build-sign.sh <versionCode> <versionName>

Requires java, python3, zip/unzip and Android build-tools. The signing key is not in this repository, and an update must be signed with the same key so it installs over the old app.
See [BUILD-AND-SIGN.md](BUILD-AND-SIGN.md), [RESOURCES.md](RESOURCES.md) and [DEX-PATCH.md](DEX-PATCH.md).
No company spreadsheet or personal data is in this repository.

---

## الترخيص / License

MIT — شوف [LICENSE](LICENSE) / see [LICENSE](LICENSE).
