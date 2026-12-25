# Space Enthusiast — Native iOS & TestFlight Setup Guide

**Space Enthusiast** ships as both a **fullscreen offline iPhone/iPad web app** (playable right now with zero Apple Developer account) and a **native Capacitor + Swift Xcode iOS app** (`ios/App/`) with native **Taptic Engine Haptics**, strict **Landscape-only fullscreen**, custom Retro-NASA App Icon & Launch Splash, and automated **GitHub Actions `macos-latest` TestFlight CI/CD**.

---

## Option 1: Play Fullscreen on Your iPhone Right Now (Free, 15 Seconds)

No Apple Developer account or Mac required:

1. Open **https://arafat01.github.io/space-enthusiast/** in **Safari** on your iPhone or iPad.
2. Tap the **Share** icon (square with upward arrow) at the bottom of Safari.
3. Scroll down and tap **Add to Home Screen** → **Add**.
4. Launch **Space Enthusiast** from your Home Screen and rotate your phone to **Landscape**!
   - Runs **edge-to-edge fullscreen** without Safari bars.
   - Works **100% offline** (cached automatically via Service Worker).
   - Uses the custom Retro-NASA App Icon.

---

## Option 2: Automated Cloud Build & Upload to TestFlight (No Mac Required)

Once you enroll in the **Apple Developer Program (\$99/year)** at https://developer.apple.com:

### Step 1 — Register App ID & Create App in App Store Connect
1. In **Apple Developer Portal → Certificates, Identifiers & Profiles → Identifiers**, create an App ID matching `capacitor.config.ts`:
   - **Bundle ID:** `com.arafat.spaceenthusiast`
2. In **App Store Connect → My Apps → + New App**, create **Space Enthusiast** (iOS, Bundle ID `com.arafat.spaceenthusiast`).

### Step 2 — Generate Signing Credentials
1. Create an **Apple Distribution** certificate and export it as a `.p12` file (with a password).
2. Create an **App Store Connect** Provisioning Profile for `com.arafat.spaceenthusiast` and download the `.mobileprovision` file.
3. In **App Store Connect → Users and Access → Integrations → App Store Connect API**, create a Team Key with **App Manager** role, download the `.p8` file, and note the **Key ID** and **Issuer ID**.

### Step 3 — Add 6 GitHub Repository Secrets
Go to **GitHub → `arafat01/space-enthusiast` → Settings → Secrets and variables → Actions → New repository secret** and add:

| Secret Name | Value |
|---|---|
| `APPLE_TEAM_ID` | Your 10-character Apple Team ID (e.g. `A1B2C3D4E5`) |
| `IOS_CERT_P12_BASE64` | Base64 of your `.p12` distribution certificate (`base64 -i dist.p12 \| pbcopy`) |
| `IOS_CERT_P12_PASSWORD` | Password you set when exporting the `.p12` |
| `IOS_PROVISION_PROFILE_BASE64` | Base64 of your `.mobileprovision` file (`base64 -i profile.mobileprovision \| pbcopy`) |
| `ASC_API_KEY_ID` | App Store Connect API Key ID |
| `ASC_API_ISSUER_ID` | App Store Connect API Issuer ID |
| `ASC_API_KEY_P8_BASE64` | Base64 of your `AuthKey_XXXX.p8` file |

### Step 4 — 1-Click TestFlight Deploy
1. Open **GitHub → Actions → `iOS Native Build & TestFlight`**.
2. Click **Run workflow**, check **`Upload signed build to TestFlight`**, and click **Run workflow**.
3. GitHub's `macos-latest` runner automatically builds the web bundle, runs `npx cap sync ios` + CocoaPods, archives the native Swift `.ipa`, and uploads directly to **TestFlight** (~5 minutes).
4. Open the **TestFlight** app on your iPhone and install **Space Enthusiast** with full native Taptic Engine Haptics!

---

## Option 3: Local Xcode Build on a Mac (Free Sideload or Direct TestFlight)

```bash
git clone https://github.com/arafat01/space-enthusiast.git
cd space-enthusiast
npm install
npm run ios:sync
npm run ios:open
```

In Xcode: select your Team under **Signing & Capabilities**, plug in your iPhone, and press **▶ Run** (or **Product → Archive → Distribute App → TestFlight**).
