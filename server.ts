import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import { v2 as cloudinary } from "cloudinary";
import dotenv from "dotenv";

dotenv.config();

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build"
    }
  }
});

// Configure Cloudinary if credentials are provided in env
let cloudinaryConfigured = false;
if (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
  });
  cloudinaryConfigured = true;
  console.log("Cloudinary successfully configured.");
} else {
  console.warn("Cloudinary credentials missing from environment. Using mock/base64 fallback mode.");
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Middleware for parsing JSON with a higher limit for base64 images
  app.use(express.json({ limit: "50mb" }));

  // API Route for uploading images and videos to Cloudinary
  app.post("/api/upload", async (req, res) => {
    try {
      const { fileBase64, resourceType = "auto" } = req.body;
      if (!fileBase64) {
        return res.status(400).json({ error: "No file provided" });
      }

      if (!cloudinaryConfigured) {
        // Fallback pass-through or standard mock
        if (fileBase64.startsWith("data:")) {
          return res.json({ url: fileBase64, isMock: true });
        } else {
          return res.json({
            url: "https://res.cloudinary.com/dh5p70nco/image/upload/v1782802465/image_pbgs2d.jpg",
            isMock: true
          });
        }
      }

      const uploadResult = await cloudinary.uploader.upload(fileBase64, {
        resource_type: resourceType
      });

      res.json({ url: uploadResult.secure_url });
    } catch (error: any) {
      console.error("Cloudinary upload error:", error);
      res.status(500).json({ error: error.message || "Cloudinary upload failed" });
    }
  });

  // API Route for Gemini analysis
  app.post("/api/analyze-issue", async (req, res) => {
    try {
      const { mediaItems, location } = req.body;

      if (!mediaItems || !Array.isArray(mediaItems) || mediaItems.length === 0) {
        return res.status(400).json({ error: "Missing media items for analysis" });
      }

      let locationContext = "";
      if (location) {
        locationContext = `The user's reported coordinates are: Latitude ${location.lat}, Longitude ${location.lng}. Use this context to estimate duplicate risks or location cues if possible.`;
      }

      let prompt = `You are an expert civic issue analysis system.
Analyze the uploaded media files. There can be up to 3 files (images and/or keyframes from recorded videos).
Determine whether the media represents a genuine civic or infrastructure issue (such as pothole, garbage/waste, leak, streetlight failure, road blocks, public infrastructure challenges).

${locationContext}

If NOT a civic issue, return a JSON object with this exact structure:
{
  "valid": false,
  "reason": "Explain why this is not a valid civic issue"
}

If IT IS a genuine civic issue, return a JSON object with this exact structure:
{
  "valid": true,
  "title": "A short, descriptive title for the issue",
  "description": "A detailed, structured description of the issue seen in the media",
  "summary": "A concise one-sentence summary of the hazard or issue",
  "category": "Must be exactly one of: Pothole, Waste Management, Water Leakage, Broken Streetlight, Public Infrastructure Challenges, Other",
  "severity": 1-10,
  "confidence": 0-100,
  "recommendedAction": "Action recommendations",
  "estimatedImpact": "Description of impact on community",
  "duplicateRisk": "Low, Medium, or High"
}

Respond in clean, valid JSON format only. Do not wrap in markdown or add extra text outside the JSON.`;

      const contents: any[] = [prompt];

      for (const item of mediaItems) {
        if (item.base64) {
          // Remove data URL prefix if present
          const base64Data = item.base64.replace(/^data:(image|video)\/\w+;base64,/, "");
          const mimeTypeMatch = item.base64.match(/^data:((image|video)\/\w+);base64,/);
          const mimeType = mimeTypeMatch ? mimeTypeMatch[1] : "image/jpeg";
          contents.push({ inlineData: { data: base64Data, mimeType: mimeType } });
        }
      }
      
      const response = await ai.models.generateContent({
        model: "gemini-3.1-flash-lite",
        contents: contents,
        config: {
          responseMimeType: "application/json",
        }
      });

      if (response && response.text) {
        const jsonMatch = response.text.match(/```json\n([\s\S]*?)\n```/);
        const jsonStr = jsonMatch ? jsonMatch[1] : response.text;
        res.json(JSON.parse(jsonStr));
      } else {
        res.status(500).json({ error: "No response text from Gemini" });
      }
    } catch (error) {
      console.error("Gemini API Error:", error);
      res.status(500).json({ error: "🤖 AI Assistant Busy. Our AI assistant is currently analyzing many reports. Please try again shortly." });
    }
  });

  // API Route for Insights Generation (optimized to accept statistics and/or raw issues list)
  app.post("/api/generate-insights", async (req, res) => {
    try {
      const { stats, issues } = req.body;
      
      let computedStats = stats;
      if (!computedStats && Array.isArray(issues)) {
        let resolvedCount = 0;
        let activeCount = 0;
        const catCount: Record<string, number> = {};
        
        issues.forEach((issue: any) => {
          if (issue.status === "Resolved") {
            resolvedCount++;
          } else {
            activeCount++;
          }
          const cat = issue.category || "Other";
          catCount[cat] = (catCount[cat] || 0) + 1;
        });

        computedStats = {
          total: issues.length,
          active: activeCount,
          resolved: resolvedCount,
          byCategory: catCount
        };
      }

      const issuesListContext = Array.isArray(issues) && issues.length > 0
        ? `\nRecent Reported Issues (sample for contextual analysis):\n${issues.map((i: any) => `- [Category: ${i.category || "Other"}] "${i.title || "Untitled"}" - Status: ${i.status || "Reported"} (Severity: ${i.severity || 5}/10)`).join("\n")}`
        : "";

      const prompt = `You are an expert AI Civic Analyst. Analyze the following statistics and recent issue entries for our municipality and provide a short, engaging 3-paragraph summary of the community's health, trends, and what the local government or civic groups should focus on.
      
      Community Statistics:
      ${JSON.stringify(computedStats || {})}
      ${issuesListContext}
      
      Return a JSON object with this exact structure:
      {
        "summary": "A detailed 3-paragraph civic analysis. Break it down logically with paragraphs. Be professional, human-friendly, and highly encouraging.",
        "topTrend": "A concise, clear category trend like 'Rising Streetlight Issues' or 'Waste Collection Bottlenecks'",
        "recommendation": "A highly specific, realistic, and actionable recommendation for the local neighborhood or authorities"
      }
      
      Respond in clean, valid JSON format only. Do not wrap in markdown or add extra text outside the JSON.`;

      const response = await ai.models.generateContent({
        model: "gemini-3.1-flash-lite",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
        }
      });

      if (response.text) {
        const jsonMatch = response.text.match(/```json\n([\s\S]*?)\n```/);
        const jsonStr = jsonMatch ? jsonMatch[1] : response.text;
        res.json(JSON.parse(jsonStr));
      } else {
        res.status(500).json({ error: "No response text from Gemini" });
      }
    } catch (error) {
      console.error("Gemini Insights Error:", error);
      res.status(500).json({ error: "🤖 AI Assistant Busy. Please try again shortly." });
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
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
