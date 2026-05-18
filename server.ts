import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenerativeAI } from "@google/generative-ai";
import dotenv from "dotenv";

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Ability Resolution Proxy
  app.post("/api/ai/resolve-ability", async (req, res) => {
    try {
      const { query } = req.body;
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) throw new Error("GEMINI_API_KEY is not set");

      const genAI = new GoogleGenerativeAI(apiKey);
      const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash" });

      const prompt = `
        ポケモンの特性名（日本語名、通称、カタカナ、カタカナ表記ミス、または英語名）を、PokeAPIで使用される正確な「英語の識別子（スラッグ）」に変換してください。
        
        入力: "${query}"
        
        回答は以下のJSON形式のみで返してください。他には何も含めないでください。
        {
          "abilityName": "intimidate",
          "japaneseName": "いかく"
        }
        
        変換ルール:
        - PokeAPIの識別子（小文字、ハイフン繋ぎ）を正確に特定してください。
        - 日本語名（例：いかく、かたやぶり）から英語名（intimidate, mold-breaker）を特定します。
        - カタカナ表記（例：サンパワー）から英語名（solar-power）を特定します。
        
        主要な変換例：
        - 「いかく」 -> "intimidate"
        - 「かたやぶり」 -> "mold-breaker"
        - 「ふゆう」 -> "levitate"
        - 「いたずらごころ」 -> "prankster"
        - 「へんげんじざい」 -> "protean"
        - 「マルチスケイル」 -> "multiscale"
        - 「ちからづく」 -> "sheer-force"
        - 「てんねん」 -> "unaware"
        - 「きもったま」 -> "scrappy"
        - 「マジックガード」 -> "magic-guard"
        - 「はやてのつばさ」 -> "gale-wings"
        - 「げきりゅう」 -> "torrent"
        - 「もうか」 -> "blaze"
        - 「しんりょく」 -> "overgrow"
        - 「あめうけざら」 -> "rain-dish"
        - 「すいすい」 -> "swift-swim"
        - 「ちくでん」 -> "volt-absorb"
        - 「ちょすい」 -> "water-absorb"
        - 「もらいび」 -> "flash-fire"

        不適切な入力や全く存在しない特性の場合は abilityName を空文字にしてください。
      `;

      const result = await model.generateContent(prompt);
      const text = result.response.text();
      const jsonStr = text.match(/\{[\s\S]*\}/)?.[0] || '{"abilityName": ""}';
      res.json(JSON.parse(jsonStr));
    } catch (error: any) {
      console.error("AI Ability Resolve Error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
