const { initializeApp } = require("firebase-admin/app");
const { getFirestore, Timestamp } = require("firebase-admin/firestore");
const { defineSecret } = require("firebase-functions/params");
const { HttpsError, onCall } = require("firebase-functions/v2/https");
const { logger } = require("firebase-functions");

initializeApp();

const db = getFirestore();
const geminiApiKey = defineSecret("GEMINI_API_KEY");
const allowedModes = new Set(["solve", "explain", "schema", "debug"]);
const instructions = {
  solve: "حل الشيت كاملاً بلغة T-SQL واشرح الحل بالعربية.",
  explain: "اشرح كود T-SQL سطراً بسطر، واذكر النتيجة المتوقعة.",
  schema: "صمم الجداول باستخدام CREATE TABLE والمفاتيح والقيود، ثم أضف بيانات INSERT مناسبة.",
  debug: "اكتشف أخطاء T-SQL واشرحها وقدّم نسخة مصححة."
};
const allowedMimeTypes = new Set([
  "application/pdf",
  "image/gif",
  "image/jpeg",
  "image/png",
  "image/webp"
]);
const maxFileBytes = 5 * 1024 * 1024;
const dailyRequestLimit = 20;

exports.askGemini = onCall({
  region: "us-central1",
  cors: [
    "https://tomasebead-sudo.github.io",
    "http://localhost:5000",
    "http://127.0.0.1:5000"
  ],
  secrets: [geminiApiKey],
  maxInstances: 5
}, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Sign in to use the assistant.");
  }

  const { mode, text = "", extractedText = "", file = null } = request.data || {};
  if (!allowedModes.has(mode)) {
    throw new HttpsError("invalid-argument", "Choose a supported assistant mode.");
  }
  if (typeof text !== "string" || typeof extractedText !== "string") {
    throw new HttpsError("invalid-argument", "The prompt must be text.");
  }
  if (text.length + extractedText.length > 20000) {
    throw new HttpsError("invalid-argument", "The prompt is too long.");
  }
  if (!text.trim() && !extractedText.trim() && !file) {
    throw new HttpsError("invalid-argument", "Enter a question or attach a file.");
  }

  const parts = [{
    text: [
      `المهمة: ${instructions[mode]}`,
      extractedText ? `محتوى الملف:\n${extractedText}` : "",
      `السؤال/الكود:\n${text}`
    ].filter(Boolean).join("\n\n")
  }];

  if (file !== null) {
    if (!file || typeof file !== "object"
      || !allowedMimeTypes.has(file.mimeType)
      || typeof file.data !== "string"
      || file.data.length > Math.ceil(maxFileBytes * 4 / 3) + 8
      || !/^[A-Za-z0-9+/]+={0,2}$/.test(file.data)) {
      throw new HttpsError("invalid-argument", "The attached file is not supported.");
    }
    const fileBuffer = Buffer.from(file.data, "base64");
    if (fileBuffer.length > maxFileBytes) {
      throw new HttpsError("invalid-argument", "The attached file is too large.");
    }
    parts.push({ inlineData: { mimeType: file.mimeType, data: file.data } });
  }

  const date = new Date().toISOString().slice(0, 10);
  const usageRef = db.collection("aiUsage").doc(`${request.auth.uid}_${date}`);
  const requestTime = Timestamp.now();
  await db.runTransaction(async (transaction) => {
    const usage = await transaction.get(usageRef);
    const count = usage.exists ? usage.data().count : 0;
    if (count >= dailyRequestLimit) {
      throw new HttpsError("resource-exhausted", "Daily assistant limit reached.");
    }
    transaction.set(usageRef, {
      uid: request.auth.uid,
      count: count + 1,
      updatedAt: requestTime
    });
  });

  let response;
  try {
    response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": geminiApiKey.value()
        },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          systemInstruction: {
            parts: [{
              text: "أنت مهندس SQL Server خبير. استخدم T-SQL فقط مثل TOP وIDENTITY وNVARCHAR وGETDATE. ضع الأكواد في بلوكات sql واشرح بالعربية."
            }]
          },
          generationConfig: { maxOutputTokens: 8192 }
        })
      }
    );
  } catch (error) {
    logger.error("Gemini request failed to connect.", { uid: request.auth.uid });
    throw new HttpsError("unavailable", "The AI service is temporarily unavailable.");
  }

  if (!response.ok) {
    logger.error("Gemini returned an unsuccessful response.", {
      status: response.status,
      uid: request.auth.uid
    });
    throw new HttpsError("unavailable", "The AI service is temporarily unavailable.");
  }

  const result = await response.json();
  const answer = result.candidates?.[0]?.content?.parts
    ?.map((part) => part.text || "")
    .join("")
    .trim();
  if (!answer) {
    throw new HttpsError("unavailable", "The AI service did not return an answer.");
  }

  return { answer };
});
