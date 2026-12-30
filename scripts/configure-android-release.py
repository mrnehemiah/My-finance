#!/usr/bin/env python3
"""Configure an optional GitHub-Secrets-backed Android release signing setup."""
from pathlib import Path
import os
import sys

gradle = Path("android/app/build.gradle")
if not gradle.exists():
    raise SystemExit("Generated Android app/build.gradle was not found.")

required = ("ANDROID_KEYSTORE_PATH", "ANDROID_KEY_ALIAS", "ANDROID_KEYSTORE_PASSWORD", "ANDROID_KEY_PASSWORD")
configured = all(os.environ.get(key) for key in required)
if not configured:
    Path("android/app/build/outputs").mkdir(parents=True, exist_ok=True)
    Path("android/app/build/outputs/SIGNING_STATUS.txt").write_text(
        "UNSIGNED RELEASE: Configure ANDROID_KEYSTORE_BASE64, ANDROID_KEYSTORE_PASSWORD, "
        "ANDROID_KEY_ALIAS, and ANDROID_KEY_PASSWORD in GitHub Actions Secrets to produce a signed release.\\n",
        encoding="utf-8",
    )
    print("Release signing secrets are not configured; building an unsigned release APK/AAB.")
    sys.exit(0)

content = gradle.read_text(encoding="utf-8")
if "signingConfigs {" in content and "signingConfigs.release" in content:
    raise SystemExit("Release signing configuration already exists; refusing to duplicate it.")

content += """

// My Finance release signing: credentials are injected only by GitHub Actions Secrets.
android {
    signingConfigs {
        release {
            storeFile file(System.getenv("ANDROID_KEYSTORE_PATH"))
            storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
            keyAlias System.getenv("ANDROID_KEY_ALIAS")
            keyPassword System.getenv("ANDROID_KEY_PASSWORD")
        }
    }
    buildTypes {
        release {
            signingConfig signingConfigs.release
        }
    }
}
"""
gradle.write_text(content, encoding="utf-8")
Path("android/app/build/outputs").mkdir(parents=True, exist_ok=True)
Path("android/app/build/outputs/SIGNING_STATUS.txt").write_text(
    "SIGNED RELEASE: APK and AAB were configured with the repository's protected Android signing secrets.\\n",
    encoding="utf-8",
)
print("Configured release signing from protected environment variables.")
