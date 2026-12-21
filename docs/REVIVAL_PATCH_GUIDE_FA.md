# راهنمای وصله‌ی احیای نسخه‌ی اصلی (Track A)

این راهنما برای اجرای روی کامپیوتر شخصی شماست (نیازمند: ‏JDK 17، ‏apktool، ‏Android SDK Build-Tools).
خروجی نهایی (APK وصله‌شده) **فقط برای استفاده‌ی شخصی** است و نباید در مخزن عمومی منتشر شود.
جزئیات کامل تحلیل در `docs/ANALYSIS_REPORT_FA.md` است.

## مشکل اصلی که وصله می‌شود

بازی اصلی فایل ذخیره‌اش (`infinitewar.txt`) را روی مسیر قدیمی ‎`/mnt/sdcard/` می‌خواند/می‌نویسد
(کلاس `com.droidhen.fortconquer.units.Player`، متد `readFileFromSD`). از اندروید ۱۱ به بعد با
targetSdk=30 این مسیر مسدود است و ذخیره خراب می‌شود.

## گزینه‌ی A1 — سریع‌ترین (فقط Manifest، بدون ویرایش کد)

```bash
apktool d fort-conquer.apk -o fc_patched
```

در فایل `fc_patched/AndroidManifest.xml`:

1. مقدار `android:targetSdkVersion` را از `30` به `29` تغییر بده.
2. به تگ `<application ...>` این را اضافه کن:
   `android:requestLegacyExternalStorage="true"`

```bash
apktool b fc_patched -o fc_unsigned.apk
zipalign -p 4 fc_unsigned.apk fc_aligned.apk
keytool -genkeypair -keystore mykey.keystore -alias fc -keyalg RSA -keysize 2048 -validity 10000
apksigner sign --ks mykey.keystore --v1-signing-enabled true \
  --v2-signing-enabled true --v3-signing-enabled true fc_aligned.apk
```

با target=29 و پرچم Legacy، مسیر قدیمی حافظه‌ی خارجی روی اندروید ۱۱/۱۲/۱۳ دوباره قابل‌استفاده می‌شود
و بازی روی اندروید ۱۴/۱۵ هم نصب می‌شود. (اگر فایل ذخیره‌ی قدیمی `infinitewar.txt` روی گوشی هست،
بازی آن را همان‌جا پیدا می‌کند.)

## گزینه‌ی A2 — تمیزترین (اصلاح مسیر در کد Smali، targetSdk روی ۳۰ می‌ماند)

```bash
apktool d fort-conquer.apk -o fc_patched
```

1. فایل `smali/com/droidhen/fortconquer/units/Player.smali` را باز کن، متد `readFileFromSD` را پیدا کن.
   رشته‌ی `"/mnt/sdcard/"` را با مسیر پوشه‌ی داخلی اپ جایگزین کن (از `getFilesDir()` همان Activity).
   نام فایل ذخیره (`infinitewar.txt`) بدون تغییر می‌ماند.
2. در `smali/org/anddev/andengine/util/FileUtils.smali`، متد `getAbsolutePathOnExternalStorage`
   را هم به مسیر داخلی اپ برگردان.
3. بیلد و امضا دقیقاً مثل A1 (مراحل `apktool b` به بعد).

> نکته: در A2 اولین اجرا یک ذخیره‌ی تازه می‌سازد (پیشرفت قبلی روی ‎/sdcard منتقل نمی‌شود)؛
> در A1 ذخیره‌ی قدیمی (اگر هست) ادامه پیدا می‌کند.

## کار اختیاری ولی توصیه‌شده

حذف تبلیغات قدیمی از Manifest (کاهش ریسک کرش):
حذف خط `<activity android:name="com.google.android.gms.ads.AdActivity" .../>`

## بعد از ساخت

1. APK قبلی (اگر نصب است) را پاک کن — امضا عوض شده است.
2. `fc_aligned.apk` امضاشده را روی گوشی نصب و تست کن.
3. نتیجه را بگو: ذخیره ماند؟ کرش کجا بود؟ تا در صورت نیاز وصله‌ی بعدی را دقیق‌تر کنیم.
4. فایل خروجی را **خصوصی** نگه دار (Google Drive خودتان) — هرگز در GitHub عمومی آپلود نکن.

## نکات

- برای نصب روی گوشی کافی است گزینه‌ی «نصب از منابع ناشناس» در تنظیمات اندروید فعال باشد.
- این وصله فقط مشکل ذخیره‌سازی را هدف می‌گیرد؛ قابلیت‌های آنلاین قدیمی (Arena اینترنتی، تبلیغات، فروشگاه)
  مرده‌اند و عمدی است که دست‌نخورده بمانند.

## نسخه‌ی خودکار با پایتون خالص (بدون کامپیوتر و Java)

اسکریپت `analysis/patch_apk.py` همین وصله را (targetSdk=29 + پرچم Legacy + امضای تازه‌ی v1/v2)
کاملاً با پایتون می‌سازد و `analysis/verify_v2.py` امضای خروجی را مستقل راستی‌آزمایی می‌کند.
خروجی در پوشه‌ی خصوصی `private/` می‌ماند و هرگز منتشر نمی‌شود.
