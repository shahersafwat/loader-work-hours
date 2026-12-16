import os, sys, zipfile, shutil, subprocess, hashlib

SRC = '/downloads/loader-work-hours-v9.12-build139-680ad2c6-f888d6db.apk'
ASSETS = '/tmp/pat912'
CODE = '210'
NAME = '9.12.7'
SDK = '/tmp/sdk/android-14'
KS = os.environ.get('WORKHOURS_KEYSTORE', '')   # signing key is not part of this source drop
WORK = '/tmp/repack210'

shutil.rmtree(WORK, ignore_errors=True)
os.makedirs(WORK)
with zipfile.ZipFile(SRC) as z:
    names = z.namelist()
    for n in names:
        if n.startswith('META-INF/'):
            continue
        z.extract(n, WORK)

# swap in the patched web assets
shutil.rmtree(os.path.join(WORK, 'assets'), ignore_errors=True)
shutil.copytree(ASSETS, os.path.join(WORK, 'assets'))

r = subprocess.run(['python3', '/tmp/lwh/patch_manifest2.py', os.path.join(WORK, 'AndroidManifest.xml'), CODE, NAME],
                   capture_output=True, text=True)
print(r.stdout.strip() or r.stderr.strip())
if r.returncode != 0:
    sys.exit(1)

order = ['AndroidManifest.xml']
res = []
for root, dirs, files in os.walk(os.path.join(WORK, 'res')):
    for f in sorted(files):
        res.append(os.path.relpath(os.path.join(root, f), WORK))
order += sorted(res)
order += ['resources.arsc', 'classes.dex']
assets = []
for root, dirs, files in os.walk(os.path.join(WORK, 'assets')):
    for f in sorted(files):
        assets.append(os.path.relpath(os.path.join(root, f), WORK))
stored = {'resources.arsc'}
out = os.path.join(WORK, 'repacked.apk')
with zipfile.ZipFile(out, 'w') as z:
    for rel in order + assets:
        zi = zipfile.ZipInfo(rel, date_time=(1980, 1, 1, 2, 0, 0))
        zi.compress_type = zipfile.ZIP_STORED if (rel in stored or rel.endswith('.png')) else zipfile.ZIP_DEFLATED
        zi.external_attr = 0o644 << 16
        z.writestr(zi, open(os.path.join(WORK, rel), 'rb').read())
print('repacked', os.path.getsize(out), 'bytes')

subprocess.run([SDK + '/zipalign', '-f', '-p', '4', out, os.path.join(WORK, 'aligned.apk')], check=True)
tmp = '/downloads/loader-work-hours-v%s-build%s-tmp.apk' % (NAME, CODE)
subprocess.run([SDK + '/apksigner', 'sign', '--ks', KS, '--ks-pass', 'env:WORKHOURS_KS_PASS',
                '--ks-key-alias', 'androiddebugkey', '--out', tmp,
                os.path.join(WORK, 'aligned.apk')], check=True)
if os.path.exists(tmp + '.idsig'):
    os.remove(tmp + '.idsig')
h = hashlib.sha256(open(tmp, 'rb').read()).hexdigest()[:8]
final = '/downloads/loader-work-hours-v%s-build%s-%s.apk' % (NAME, CODE, h)
os.replace(tmp, final)
print('built:', final, os.path.getsize(final), 'bytes')
print('sha256:', hashlib.sha256(open(final, 'rb').read()).hexdigest())
