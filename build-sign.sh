#!/usr/bin/env bash
# Build, align and sign the work-hours APK from this tree.
#   ./build-sign.sh <versionCode> <versionName>     e.g. ./build-sign.sh 90 7.9
# Output: /downloads/loader-work-hours-v<name>-build<code>-<hash8>.apk
set -euo pipefail
cd "$(dirname "$0")"
CODE="${1:?usage: build-sign.sh <versionCode> <versionName>}"
NAME="${2:?usage: build-sign.sh <versionCode> <versionName>}"
SDK="${ANDROID_BUILD_TOOLS:-/tmp/hours/tools/android-14}"
KS="${KEYSTORE:?set KEYSTORE to the signing keystore path}"
KS_PASS="${KEYSTORE_PASS:?set KEYSTORE_PASS to the keystore password}"
KS_ALIAS="${KEYSTORE_ALIAS:-androiddebugkey}"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

cp -r assets res AndroidManifest.xml classes.dex resources.arsc "$WORK"/
python3 patch_manifest2.py "$WORK/AndroidManifest.xml" "$CODE" "$NAME"

python3 - "$WORK" <<'PY'
import sys, zipfile, os
work=sys.argv[1]
# Same entry order and compression as the shipped build: resources.arsc and the
# png icons stored, everything else deflated.
stored={'resources.arsc'}
order=['AndroidManifest.xml']
res=[]
for root,dirs,files in os.walk(os.path.join(work,'res')):
    for f in sorted(files):
        res.append(os.path.relpath(os.path.join(root,f),work))
order += sorted(res)
order += ['resources.arsc','classes.dex']
assets=[]
for root,dirs,files in os.walk(os.path.join(work,'assets')):
    for f in sorted(files):
        assets.append(os.path.relpath(os.path.join(root,f),work))
out=os.path.join(work,'repacked.apk')
with zipfile.ZipFile(out,'w') as z:
    for rel in order+assets:
        zi=zipfile.ZipInfo(rel,date_time=(1980,1,1,2,0,0))
        zi.compress_type=zipfile.ZIP_STORED if (rel in stored or rel.endswith('.png')) else zipfile.ZIP_DEFLATED
        zi.external_attr=0o644<<16
        z.writestr(zi,open(os.path.join(work,rel),'rb').read())
print('repacked',out)
PY

"$SDK/zipalign" -f -p 4 "$WORK/repacked.apk" "$WORK/aligned.apk"
OUT="/downloads/loader-work-hours-v${NAME}-build${CODE}-tmp.apk"
"$SDK/apksigner" sign --ks "$KS" --ks-pass "pass:$KS_PASS" --ks-key-alias "$KS_ALIAS" --out "$OUT" "$WORK/aligned.apk"
rm -f "$OUT.idsig"
H=$(sha256sum "$OUT" | cut -c1-8)
FINAL="/downloads/loader-work-hours-v${NAME}-build${CODE}-${H}.apk"
mv "$OUT" "$FINAL"
echo "== built: $FINAL"
stat -c 'size: %s bytes' "$FINAL"
sha256sum "$FINAL"
"$SDK/aapt2" dump badging "$FINAL" | head -1
"$SDK/apksigner" verify --print-certs "$FINAL" | head -3
"$SDK/apksigner" verify -v "$FINAL" | head -5
"$SDK/zipalign" -c 4 "$FINAL" && echo "alignment: OK"
unzip -tq "$FINAL" | tail -1
