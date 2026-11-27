# מערכת הזמנת עגלות מחשבים לבית ספר

אפליקציית ווב מינימליסטית, נקייה ומהירה בעברית (RTL) לניהול והזמנת עגלות מחשבים בבית הספר — ללא צורך בהתחברות למורים, בשקיפות מלאה ובסנכרון בזמן אמת מול Firebase Firestore (עם גיבוי LocalStorage אוטומטי לבדיקה מיידית).

קוד PIN ברירת מחדל לכניסת **רכז תקשוב**: `1234`

---

## 1. פרסום האתר בחינם דרך GitHub Pages (ללא צורך ב-Vercel או ב-Node מקומי)

הפרויקט כולל תהליך בנייה אוטומטי (`.github/workflows/deploy.yml`) שבונה ומפרסם את האתר ישירות בשרתי GitHub בכל פעם שמעלים שינוי:

1. צרו Repository חדש ב-**GitHub** (ציבורי – Public, כדי ש-GitHub Pages יהיה חינמי).
2. ב-GitHub, היכנסו ללשונית **Settings → Pages** ובסעיף **Build and deployment → Source** בחרו **GitHub Actions**.
3. העלו את קבצי הפרויקט ל-GitHub:
   ```bash
   git init
   git add .
   git commit -m "Initial school computer carts app"
   git branch -M main
   git remote add origin https://github.com/<YOUR_USER>/<YOUR_REPO>.git
   git push -u origin main
   ```
4. תוך כדקה תראו בלשונית **Actions** שהבנייה הסתיימה בירוק, ותקבלו קישור קבוע לשיתוף עם המורים:
   `https://<YOUR_USER>.github.io/<YOUR_REPO>/`

---

## 2. חיבור ל-Firebase Firestore (כדי שכל המורים יראו את ההזמנות בזמן אמת)

1. היכנסו ל-[Firebase Console](https://console.firebase.google.com/) וצרו פרויקט חדש (אפשר ללא Google Analytics).
2. הוסיפו אפליקציית **Web (`</>`)** והעתיקו את הערכים של `firebaseConfig`.
3. הדביקו את הפרטים בקובץ `src/firebaseConfig.js` (או הגדירו אותם ב-GitHub תחת **Settings → Secrets and variables → Actions** לפי השמות שב-`.env.example`), ודחפו את השינוי ל-GitHub (`git commit` + `git push`).
4. בתפריט הצד ב-Firebase גשו אל **Build → Firestore Database**, לחצו **Create database**, בחרו מיקום (למשל `me-west1` או `eur3`), ובלשונית **Rules** הדביקו ולחצו **Publish**:

```text
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /settings/schoolConfig {
      allow read, write: if true;
    }
    match /weeks/{weekId}/bookings/{bookingId} {
      allow read, write: if true;
    }
  }
}
```
*(ההיסטוריה נשמרת תחת `weeks/{weekId}/bookings` ולא נמחקת במעבר שבוע).*

---

## 3. הרצה מקומית במחשב (אופציונלי, לפיתוח)

```bash
npm install
npm run dev
```
