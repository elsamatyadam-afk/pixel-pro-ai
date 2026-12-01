import express from "express";
import rateLimit from "express-rate-limit";
import path from "node:path";
import { fileURLToPath } from "node:url";

const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));

app.use(express.json({ limit: "1mb" }));

// Serve only the homepage, not server source files or environment files.
app.get("/", (_req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

const limiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "وصلت للحد التجريبي مؤقتًا. حاول لاحقًا." }
});

app.post("/api/generate", limiter, async (req, res) => {
  try {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return res.status(503).json({ error: "لم يتم إعداد خدمة الصور على الخادم بعد." });
    }

    const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
    if (prompt.length < 5 || prompt.length > 1200) {
      return res.status(400).json({ error: "اكتب وصفًا من 5 إلى 1200 حرف." });
    }

    const upstream = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "gpt-image-2.5-flare",
        prompt,
        n: 1,
        size: "1024x1024",
        quality: "low"
      })
    });

    const payload = await upstream.json();
    if (!upstream.ok) {
      console.error("Image API error:", upstream.status, payload?.error?.type || "unknown");
      return res.status(502).json({ error: "تعذر إنشاء الصورة. تحقق من إعداد حساب الخدمة وإمكانية استخدام النموذج." });
    }

    const image = payload?.data?.[0]?.b64_json;
    if (!image) return res.status(502).json({ error: "لم تصل صورة من خدمة التوليد." });
    res.json({ image });
  } catch (error) {
    console.error("Generation error:", error?.message || "unknown");
    res.status(500).json({ error: "حدث خطأ داخلي أثناء إنشاء الصورة." });
  }
});

const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`Pixel Pro AI running on port ${port}`));
