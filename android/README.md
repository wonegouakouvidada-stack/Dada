# DADA WORLD Android

This is a native Android WebView shell for the existing DADA WORLD website.

- Package: `com.dadaworld.app`
- Website: `https://dada-world.pages.dev`
- Android `FLAG_SECURE` is enabled immediately when the app opens.
- The React app calls `window.DadaNative.setScreenProtection(true|false)` after verifying the user's subscription. Free accounts remain protected; verified Premium accounts may capture normally.
- The protection is enforced by Android at the app-window level. Android may show a blank/blocked result for screenshots and screen recordings while secure mode is enabled. It cannot prevent an external camera from photographing the display.

Build locally with Android Studio (JDK 17, Android SDK 35, Gradle 8.9) or use the GitHub Actions workflow to produce a debug APK.
