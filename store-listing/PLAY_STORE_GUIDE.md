# Google Play Store Publishing Kit — ClearMail

Everything needed to publish **ClearMail** (`com.clearmail.app`) to the Google Play Console.

## Ready Assets
- **App Icon (512 × 512 PNG):** `store-listing/playstore-icon-512.png`
- **Feature Graphic (1024 × 500 PNG):** `store-listing/feature-graphic-1024x500.png`
- **Signed APK (for direct device testing / sideloading):** `dist/ClearMail-v1.0.0.apk`
- **Privacy Policy Draft:** `store-listing/PRIVACY_POLICY.md` (host on GitHub Pages or your website and paste the URL in Play Console)

## Suggested Store Listing Copy
- **App Name:** ClearMail
- **Short Description (≤80 chars):** Unsubscribe from clutter, auto-categorize your inbox, and summarize emails.
- **Category:** Productivity
- **Full Description:**
  ClearMail helps you reclaim a calm, focused inbox without sending your data to third-party servers.

  • **Subscription Discovery & Easy Unsubscribe:** Automatically detects mailing lists from RFC List-Unsubscribe / RFC 8058 One-Click headers and body links. Review sending frequency, read rates, and unsubscribe individually or in bulk with Undo.
  • **Smart Categorization & Custom Rules:** Sorts emails into Work & Priority, Newsletters, Receipts & Billing, Promotions, Social, Notifications, and Personal. Build your own sender, domain, subject, or body rules and export Gmail Filter XML.
  • **Instant Summaries & Daily Digest:** Built-in offline summarizer delivers a one-line TL;DR, key bullet takeaways, intent tags, reading time saved, and checkable action items.
  • **Private Local Import:** Drop `.eml`, `.mbox` (Google Takeout), or `.json` files straight into the app — everything stays on your device.

## Steps to Upload to Google Play Console
1. Sign up / open the **Google Play Console** (`https://play.google.com/console`).
   *(Requires a one-time \$25 Google Play Developer account.)*
2. Click **Create app** → App name: `ClearMail`, Default language: `English`, Type: `App`, Free/Paid: your choice.
3. **Generate your private Play Store upload key** (do **not** use a public/repo test keystore for production):
   ```bash
   keytool -genkeypair -v -keystore ~/clearmail-upload.jks -alias upload \
     -keyalg RSA -keysize 2048 -validity 10000
   ```
4. **Build the Play Store Android App Bundle (`.aab`)** in Android Studio (`android/` → *Build → Generate Signed Bundle / APK → Android App Bundle*) or via Gradle:
   ```bash
   cd android && gradle bundleRelease
   ```
   *(Google Play requires `.aab` for new app submissions; the prebuilt `.apk` in `dist/` is ready for direct Android device installation and testing.)*
5. Complete **Store listing** (upload `playstore-icon-512.png`, `feature-graphic-1024x500.png`, and at least 2 phone screenshots).
6. Complete **App content**: Privacy Policy URL, Ads declaration (*No*), Content rating, Target audience, and **Data safety** (*No data collected or shared*).
7. Upload the signed `.aab` under **Testing → Internal testing** (or **Production**), complete Google's review checklist, and click **Roll out**.
