#!/usr/bin/env bash
# Builds a signed debug APK of the Demo HRMS Android shell without Gradle.
# Needs: JDK 17+, aapt2, zipalign, apksigner, dalvik-exchange (dx) and an android.jar (API 23 or later).
# On Ubuntu: sudo apt install android-sdk-build-tools android-sdk-platform-23 dalvik-exchange default-jdk
# For a store release use the Capacitor project in ../mobile with Android Studio instead.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ANDROID_JAR="${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}"
[ -f "$ANDROID_JAR" ] || ANDROID_JAR="$(ls /usr/lib/android-sdk/platforms/*/android.jar | head -1)"
WEB_DIST="${WEB_DIST:-$HERE/../web/dist}"
OUT="${OUT:-$HERE/build}"
VERSION_CODE="${VERSION_CODE:-1}"; VERSION_NAME="${VERSION_NAME:-1.0.0}"
KEYSTORE="${KEYSTORE:-$HERE/debug.keystore}"
rm -rf "$OUT"; mkdir -p "$OUT/compiled" "$OUT/gen" "$OUT/classes" "$OUT/assets/www"
[ -f "$WEB_DIST/index.html" ] || { echo "Build the web app first: npm run build (in the repository root)"; exit 1; }
cp -r "$WEB_DIST/." "$OUT/assets/www/"
rm -f "$OUT/assets/www/sw.js"   # the app serves its own files, no service worker needed
aapt2 compile --dir "$HERE/res" -o "$OUT/compiled/res.zip"
aapt2 link -o "$OUT/base.apk" -I "$ANDROID_JAR" --manifest "$HERE/AndroidManifest.xml" -A "$OUT/assets" \
  --java "$OUT/gen" --min-sdk-version 23 --target-sdk-version 34 --version-code "$VERSION_CODE" --version-name "$VERSION_NAME" \
  "$OUT/compiled/res.zip"
javac -nowarn -Xlint:-options --release 8 -classpath "$ANDROID_JAR" -d "$OUT/classes" $(find "$HERE/src" "$OUT/gen" -name '*.java') 2>/dev/null || \
javac -nowarn -source 8 -target 8 -bootclasspath "$ANDROID_JAR" -d "$OUT/classes" $(find "$HERE/src" "$OUT/gen" -name '*.java')
dalvik-exchange --dex --min-sdk-version=23 --output="$OUT/classes.dex" "$OUT/classes"
cp "$OUT/base.apk" "$OUT/unsigned.apk"
(cd "$OUT" && zip -q -j unsigned.apk classes.dex)
zipalign -f -p 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"
if [ ! -f "$KEYSTORE" ]; then
  keytool -genkeypair -keystore "$KEYSTORE" -storepass android -keypass android -alias androiddebugkey \
    -dname "CN=Demo HRMS Debug,O=Demo,C=IN" -keyalg RSA -keysize 2048 -validity 10000 >/dev/null 2>&1
fi
apksigner sign --ks "$KEYSTORE" --ks-pass pass:android --key-pass pass:android --ks-key-alias androiddebugkey \
  --out "$OUT/demo-hrms-debug.apk" "$OUT/aligned.apk"
apksigner verify --print-certs "$OUT/demo-hrms-debug.apk" | head -3
echo "APK: $OUT/demo-hrms-debug.apk"
