#!/usr/bin/env bash
# Build a release and copy it to Publish/Task-Tracker-<YYYY-MM-DD-HH-MM>.<ext>
# Usage: scripts/publish.sh linux|windows|android
# Run through scripts/publish.mjs (bun run publish:<target>), which calls this on Linux; on a
# Windows machine it builds the .exe itself instead. `windows` here cross-compiles from Linux.
#
# android: needs ANDROID_HOME, NDK_HOME (or an NDK under $ANDROID_HOME/ndk/), JDK 21
# (JAVA_HOME, or /usr/lib/jvm/java-21-openjdk) and the four Rust Android targets.
# If ANDROID_HOME is unset, the SDK is looked up in $ANDROID_SDK_ROOT, ~/Android/Sdk, /opt/android-sdk.
# ANDROID_TARGETS selects the ABI(s) to build (default: aarch64, i.e. arm64 phones).
# The APK is signed with the Android debug key so it can be side-loaded. This is for
# side-loading only, not for a store release.
set -euo pipefail

cd "$(dirname "$0")/.."

die() { echo "publish: error: $*" >&2; exit 1; }

target="${1:-}"
stamp="$(date +%Y-%m-%d-%H-%M)"
mkdir -p Publish

case "$target" in
  linux)
    # linuxdeploy's bundled strip fails on newer ELF sections (common on Arch)
    export NO_STRIP=true
    bun run tauri build --bundles appimage
    shopt -s nullglob
    built=(src-tauri/target/release/bundle/appimage/*.AppImage)
    shopt -u nullglob
    [ "${#built[@]}" -ge 1 ] || die "no AppImage found in src-tauri/target/release/bundle/appimage/"
    src="$(ls -t "${built[@]}" | head -n1)"
    out="Publish/Task-Tracker-$stamp.appimage"
    ;;
  windows)
    command -v x86_64-w64-mingw32-gcc >/dev/null 2>&1 \
      || die "MinGW linker 'x86_64-w64-mingw32-gcc' not found. Install it with: sudo pacman -S mingw-w64-gcc"
    rustup target list --installed 2>/dev/null | grep -qx x86_64-pc-windows-gnu \
      || die "Rust target missing. Install it with: rustup target add x86_64-pc-windows-gnu"
    bun run tauri build --no-bundle --target x86_64-pc-windows-gnu
    src="src-tauri/target/x86_64-pc-windows-gnu/release/task-tracker.exe"
    [ -f "$src" ] || die "expected binary not found: $src"
    out="Publish/Task-Tracker-$stamp.exe"
    ;;
  android)
    # --- preconditions ---
    # IDE run configurations do not load ~/.bashrc, so look for the SDK in the usual places.
    if [ -z "${ANDROID_HOME:-}" ]; then
      for sdk in "${ANDROID_SDK_ROOT:-}" "$HOME/Android/Sdk" /opt/android-sdk; do
        if [ -n "$sdk" ] && [ -d "$sdk" ]; then
          export ANDROID_HOME="$sdk"
          echo "publish: using Android SDK $ANDROID_HOME"
          break
        fi
      done
    fi
    [ -n "${ANDROID_HOME:-}" ] \
      || die "ANDROID_HOME is not set and no Android SDK was found in \$ANDROID_SDK_ROOT (${ANDROID_SDK_ROOT:-unset}), \$HOME/Android/Sdk or /opt/android-sdk. Install the Android SDK (e.g. Android Studio, or the command-line tools) and set ANDROID_HOME to its folder, e.g. export ANDROID_HOME=\$HOME/Android/Sdk"
    [ -d "$ANDROID_HOME" ] \
      || die "ANDROID_HOME is set to '$ANDROID_HOME', which is not a directory. Point it at the Android SDK folder."

    if [ -z "${NDK_HOME:-}" ]; then
      shopt -s nullglob
      ndk_dirs=("$ANDROID_HOME"/ndk/*/)
      shopt -u nullglob
      [ "${#ndk_dirs[@]}" -ge 1 ] \
        || die "NDK_HOME is not set and no NDK is installed under $ANDROID_HOME/ndk/. Install one with: sdkmanager --install \"ndk;<version>\" (or Android Studio > SDK Manager > NDK), then set NDK_HOME."
      NDK_HOME="$(printf '%s\n' "${ndk_dirs[@]}" | sed 's:/*$::' | sort -V | tail -n1)"
      export NDK_HOME
      echo "publish: using NDK $NDK_HOME"
    fi
    [ -d "$NDK_HOME" ] \
      || die "NDK_HOME is set to '$NDK_HOME', which is not a directory. Point it at an installed NDK, e.g. $ANDROID_HOME/ndk/<version>."

    if [ -z "${JAVA_HOME:-}" ] && [ -d /usr/lib/jvm/java-21-openjdk ]; then
      # Gradle does not run on JDK 27, the machine's default; use the JDK 21 install
      export JAVA_HOME=/usr/lib/jvm/java-21-openjdk
    fi
    [ -n "${JAVA_HOME:-}" ] \
      || die "JAVA_HOME is not set. Gradle needs JDK 21. Install it (e.g. sudo pacman -S jdk21-openjdk) and set JAVA_HOME to it, e.g. export JAVA_HOME=/usr/lib/jvm/java-21-openjdk"
    java_ver="$("$JAVA_HOME/bin/java" -version 2>&1 || true)"
    case "$java_ver" in
      *'version "21.'*) ;;
      *) die "JAVA_HOME ('$JAVA_HOME') is not a JDK 21. Gradle needs JDK 21: set JAVA_HOME to a JDK 21 folder, e.g. /usr/lib/jvm/java-21-openjdk." ;;
    esac

    ANDROID_TARGETS="${ANDROID_TARGETS:-aarch64}"
    rust_android_targets="aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android"
    installed_targets="$(rustup target list --installed 2>/dev/null || true)"
    missing=""
    for t in $rust_android_targets; do
      grep -qx "$t" <<<"$installed_targets" || missing="$missing $t"
    done
    [ -z "$missing" ] \
      || die "Rust Android targets missing:$missing. Install them with: rustup target add $rust_android_targets"

    # --- first-time project setup ---
    if [ ! -d src-tauri/gen/android ]; then
      bun run tauri android init
    fi

    # --- build ---
    bun run tauri android build --apk --target "$ANDROID_TARGETS"

    apk_dir="src-tauri/gen/android/app/build/outputs/apk"
    src="$(find "$apk_dir" -type f -name '*.apk' ! -name '*unaligned*' -printf '%T@ %p\n' 2>/dev/null \
      | sort -rn | head -n1 | cut -d' ' -f2-)" || true
    [ -n "$src" ] || die "no APK found under $apk_dir"

    # An unsigned release APK cannot be installed. Sign it with the Android debug key
    # so it can be side-loaded. This is for side-loading only, not for a store release.
    if [[ "$(basename "$src")" == *unsigned* ]]; then
      shopt -s nullglob
      bt_dirs=("$ANDROID_HOME"/build-tools/*/)
      shopt -u nullglob
      [ "${#bt_dirs[@]}" -ge 1 ] \
        || die "no build-tools under $ANDROID_HOME/build-tools/. Install them in the SDK manager (sdkmanager --install \"build-tools;<version>\")."
      build_tools="$(printf '%s\n' "${bt_dirs[@]}" | sed 's:/*$::' | sort -V | tail -n1)"
      zipalign="$build_tools/zipalign"
      apksigner="$build_tools/apksigner"
      [ -x "$zipalign" ] && [ -x "$apksigner" ] \
        || die "zipalign/apksigner not found in $build_tools"

      keystore="${ANDROID_KEYSTORE:-$HOME/.android/debug.keystore}"
      alias_name="${ANDROID_KEY_ALIAS:-androiddebugkey}"
      key_pass="${ANDROID_KEYSTORE_PASS:-android}"
      if [ ! -f "$keystore" ]; then
        mkdir -p "$(dirname "$keystore")"
        keytool -genkeypair -keystore "$keystore" -storepass "$key_pass" \
          -alias "$alias_name" -keypass "$key_pass" -keyalg RSA -keysize 2048 \
          -validity 10000 -dname "CN=Android Debug,O=Android,C=US"
      fi

      sign_tmp="$(mktemp -d)"
      trap 'rm -rf "$sign_tmp"' EXIT
      "$zipalign" -p -f 4 "$src" "$sign_tmp/aligned.apk"
      export ANDROID_SIGN_PASS="$key_pass"
      "$apksigner" sign --ks "$keystore" --ks-key-alias "$alias_name" \
        --ks-pass env:ANDROID_SIGN_PASS --key-pass env:ANDROID_SIGN_PASS \
        --out "$sign_tmp/signed.apk" "$sign_tmp/aligned.apk"
      src="$sign_tmp/signed.apk"
    fi
    out="Publish/Task-Tracker-$stamp.apk"
    ;;
  *)
    echo "Usage: $0 linux|windows|android" >&2
    exit 2
    ;;
esac

[ -f "$src" ] || die "expected artifact not found: $src"
cp -f "$src" "$out"
echo "Published: $(pwd)/$out"
