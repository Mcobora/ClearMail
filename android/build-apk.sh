#!/usr/bin/env bash
set -euo pipefail

# Builds and signs a genuine ClearMail Android APK directly with Android SDK
# build-tools (no external Maven downloads required).

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
APP_DIR="$SCRIPT_DIR/app"
MAIN_DIR="$APP_DIR/src/main"
BUILD_DIR="$SCRIPT_DIR/build"
DIST_DIR="$ROOT_DIR/dist"

ANDROID_HOME="${ANDROID_HOME:-/opt/android-sdk}"
BUILD_TOOLS="${BUILD_TOOLS:-$ANDROID_HOME/build-tools/35.0.0}"
PLATFORM_JAR="${PLATFORM_JAR:-$ANDROID_HOME/platforms/android-35/android.jar}"

AAPT2="$BUILD_TOOLS/aapt2"
D8="$BUILD_TOOLS/d8"
ZIPALIGN="$BUILD_TOOLS/zipalign"
APKSIGNER="$BUILD_TOOLS/apksigner"

echo "==> Syncing ClearMail web app assets into Android assets/www"
rm -rf "$BUILD_DIR" "$MAIN_DIR/assets/www"
mkdir -p "$BUILD_DIR/compiled" "$BUILD_DIR/gen" "$BUILD_DIR/classes" "$BUILD_DIR/dex" "$MAIN_DIR/assets/www" "$DIST_DIR"

cp "$ROOT_DIR/index.html" "$ROOT_DIR/manifest.json" "$MAIN_DIR/assets/www/"
cp -r "$ROOT_DIR/styles" "$ROOT_DIR/src" "$ROOT_DIR/assets" "$MAIN_DIR/assets/www/"

echo "==> Compiling Android resources with aapt2"
"$AAPT2" compile --dir "$MAIN_DIR/res" -o "$BUILD_DIR/resources.zip"

echo "==> Linking APK resources and generating R.java"
"$AAPT2" link \
  -o "$BUILD_DIR/base.apk" \
  -I "$PLATFORM_JAR" \
  --manifest "$MAIN_DIR/AndroidManifest.xml" \
  -A "$MAIN_DIR/assets" \
  --java "$BUILD_DIR/gen" \
  --auto-add-overlay \
  "$BUILD_DIR/resources.zip"

echo "==> Compiling Java sources"
javac --release 11 \
  -cp "$PLATFORM_JAR" \
  -d "$BUILD_DIR/classes" \
  "$BUILD_DIR/gen/com/clearmail/app/R.java" \
  "$MAIN_DIR/java/com/clearmail/app/MainActivity.java"

echo "==> Converting bytecode to DEX with d8"
mapfile -t CLASS_FILES < <(find "$BUILD_DIR/classes" -name "*.class")
"$D8" \
  --lib "$PLATFORM_JAR" \
  --min-api 24 \
  --output "$BUILD_DIR/dex" \
  "${CLASS_FILES[@]}"

echo "==> Packaging classes.dex into APK"
(cd "$BUILD_DIR/dex" && zip -q "$BUILD_DIR/base.apk" classes.dex)

echo "==> Aligning APK with zipalign"
"$ZIPALIGN" -f -p 4 "$BUILD_DIR/base.apk" "$BUILD_DIR/aligned.apk"

KEYSTORE="$SCRIPT_DIR/clearmail-release.keystore"
KEY_ALIAS="clearmail"
KEY_PASS="${CLEARMAIL_KEYSTORE_PASS:-clearmail-dev-key}"

if [[ ! -f "$KEYSTORE" ]]; then
  echo "==> Generating signing keystore (replace with your private upload key before Play Store release!)"
  keytool -genkeypair -v \
    -keystore "$KEYSTORE" \
    -storepass "$KEY_PASS" \
    -keypass "$KEY_PASS" \
    -alias "$KEY_ALIAS" \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -dname "CN=ClearMail, O=ClearMail, C=KE" >/dev/null 2>&1
fi

OUT_APK="$DIST_DIR/ClearMail-v1.0.0.apk"
echo "==> Signing APK with apksigner"
"$APKSIGNER" sign \
  --ks "$KEYSTORE" \
  --ks-key-alias "$KEY_ALIAS" \
  --ks-pass "pass:$KEY_PASS" \
  --key-pass "pass:$KEY_PASS" \
  --out "$OUT_APK" \
  "$BUILD_DIR/aligned.apk"

echo "==> Verifying APK signature"
"$APKSIGNER" verify --verbose "$OUT_APK" | head -n 6
ls -lh "$OUT_APK"
echo "Done: $OUT_APK"
