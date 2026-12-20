# مساعد SQL Server العربي

موقع عربي لتعلم Microsoft SQL Server وكتابة استعلامات T-SQL وحل الشيتات. يتضمن:

- مساعد Gemini لحل الأسئلة وشرح الكود وتصميم الجداول وتصحيح الأخطاء.
- حسابات Firebase بالبريد الإلكتروني وكلمة المرور.
- حفظ سجل المحادثات ونقاط التعلم في Cloud Firestore لكل حساب.
- واجهة عربية وRTL، ومرجع سريع ومسار تعلم واختبارات تفاعلية.
- رفع ملفات PDF وWord والصور وSQL/TXT؛ الحد الأقصى للملف 5 ميجابايت.

## إعداد Firebase

الواجهة مهيأة لمشروع Firebase `lead-art-gallery` في `firebase-config.js` و`.firebaserc`. الموقع الأمامي ثابت ويُستضاف عبر GitHub Pages، بينما يعمل Gemini من خلال Firebase Cloud Functions حتى لا يظهر مفتاحه في المتصفح.

1. من Firebase Console، فعّل **Authentication → Email/Password** وأنشئ قاعدة **Cloud Firestore**.
2. أضف `tomasebead-sudo.github.io` إلى **Authentication → Settings → Authorized domains**.
3. ثبّت Firebase CLI (`npm install -g firebase-tools`) وسجّل الدخول (`firebase login`)، ثم من جذر المشروع نفّذ:

   ```sh
   firebase functions:secrets:set GEMINI_API_KEY
   firebase deploy --only functions,firestore:rules
   ```

   أدخل مفتاح Gemini عند الطلب. نشر Cloud Functions يتطلب خطة Firebase تدعمها وقد يتطلب تفعيل الفوترة.
4. ارفع الملفات إلى GitHub لتحديث GitHub Pages. لا تضع مفتاح Gemini في `firebase-config.js` أو في ملفات الواجهة.

تقبل وظيفة الذكاء الاصطناعي المستخدمين المسجلين فقط، وتحدّ الاستخدام إلى 20 طلباً يومياً لكل حساب. قواعد Firestore تمنع المستخدم من قراءة بيانات حساب آخر. قيّد مفتاح Firebase Web API من Google Cloud عند الإمكان؛ فهو ليس بديلاً عن قواعد Firestore.

## تجربة محلية

بعد تثبيت Firebase CLI، شغّل خادماً محلياً من جذر المشروع (مثلاً `python3 -m http.server 5000`) ثم افتح `http://localhost:5000`. أضف `localhost` إلى Authorized domains عند اختبار تسجيل الدخول. استدعاء المساعد لن يعمل محلياً إلا بعد نشر الوظيفة.
