# Resources (build 125 onwards)

`res/`, `resources.arsc` and `AndroidManifest.xml` in this tree are the compiled output of the
source tree in `res-src/`. Until build 124 they were compiled artifacts with no source kept, so the
resource sources were reconstructed from the build-124 APK before the app name could be localized.

## Source tree (`res-src/`)

    AndroidManifest.xml            label is @string/app_name
    ids.txt                        stable ids so every existing resource keeps its number
    res/values/colors.xml          ic_launcher_background
    res/values/strings.xml         app_name = Loader Hours
    res/values-ar/strings.xml      app_name = ساعات اللودر
    res/values/styles.xml          AppTheme (light, parent Theme.Material.Light.NoActionBar)
    res/values-night/styles.xml    AppTheme (night, parent Theme.Material.NoActionBar)
    res/drawable/*.xml             the two vector drawables
    res/mipmap-anydpi-v26/*.xml    the adaptive icons
    res/mipmap-*-v4/*.png          launcher bitmaps (unchanged from the original build)

## Rebuild

Needs `aapt2` (android-14 build tools) and a platform `android.jar` (API 35) as the framework:

    aapt2 compile --dir res-src/res -o compiled.zip
    aapt2 link -o base.apk -I android.jar --manifest res-src/AndroidManifest.xml \
        --stable-ids res-src/ids.txt --min-sdk-version 23 --target-sdk-version 34 \
        --version-code <code> --version-name 9.9 compiled.zip

Then take `AndroidManifest.xml`, `resources.arsc` and `res/` out of `base.apk` into this tree and
run `./build-sign.sh <code> 9.9`, which repacks them with `assets/` and `classes.dex` and signs.

`ids.txt` pins color/drawable/mipmap/style to the ids they had before the rebuild (0x7f010000 …
0x7f040000), so the manifest's theme and icon references stay valid. `string/app_name` takes the
next free id (0x7f050000).
