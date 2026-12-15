#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
bt="$ANDROID_HOME/build-tools/36.0.0"
jarfile="$ANDROID_HOME/platforms/android-36/android.jar"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
src=android/app/src
mkdir -p "$work/classes" "$work/gen" "$work/dex" build/android
python3 scripts/android_assets.py
python3 - "$work" <<'PY'
from pathlib import Path
import sys,json,os,xml.etree.ElementTree as ET
src=Path("android/app/src")
a=ET.parse(src/"main/AndroidManifest.xml")
d=ET.parse(src/"direct/AndroidManifest.xml")
a.getroot().set('package','com.highhx.app.direct')
a.find('application/provider').set('{http://schemas.android.com/apk/res/android}authorities','com.highhx.app.direct.scan')
a.getroot().insert(0,d.find("uses-permission"))
a.find("application").extend(d.find("application"))
a.write(Path(sys.argv[1])/"AndroidManifest.xml",encoding="utf-8")
PY
"$bt/aapt2" compile --dir "$src/main/res" -o "$work/res.zip"
"$bt/aapt2" link -I "$jarfile" --manifest "$work/AndroidManifest.xml" --custom-package com.highhx.app --java "$work/gen" --min-sdk-version 29 --target-sdk-version 36 --version-code "${HIGHHX_VERSION_CODE:-1}" --version-name "$(python3 -c 'import json;print(json.load(open("highhxapp/resources/release.json"))["version"])')" -A "$src/main/assets" -o "$work/raw.apk" "$work/res.zip"
javac --release 17 -classpath "$jarfile" -d "$work/classes" "$src"/{main,direct}/java/com/highhx/app/*.java "$work/gen/com/highhx/app/R.java"
jar cf "$work/app.jar" -C "$work/classes" .
"$bt/d8" --min-api 29 --lib "$jarfile" --output "$work/dex" "$work/app.jar"
(cd "$work/dex"; zip -q -0 ../raw.apk classes.dex)
"$bt/zipalign" -f -p 4 "$work/raw.apk" build/android/HIGHHXAPP-direct-unsigned.apk
"$bt/aapt" dump badging build/android/HIGHHXAPP-direct-unsigned.apk |grep '^package:'
