import express from "express";
import mongoose from "mongoose";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

// Fixed: __dirname doesn't exist in ESM — derive it from import.meta.url
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Fixed: use absolute path to .env so it works regardless of cwd
dotenv.config({ path: path.resolve(__dirname, ".env") });
console.log("MONGO_URI:", process.env.MONGO_URI);

const app = express();
app.use(express.json());

// Fixed: register static files BEFORE app.listen
app.use(express.static(path.join(__dirname, "..", "public")));

// Schema + Model
const scoreSchema = new mongoose.Schema(
  {
    playerName: { type: String, required: true, trim: true, maxlength: 30 },
    score:      { type: Number, required: true, min: 0 },
    result:     { type: String, enum: ["win", "lose"], required: true },
  },
  { timestamps: true }
);

scoreSchema.index({ score: -1, createdAt: -1 });

const Score = mongoose.model("Score", scoreSchema);

// GET leaderboard — Fixed: wrapped in try/catch
app.get("/api/scores", async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit || "10", 10), 50);
    const scores = await Score.find({})
      .sort({ score: -1, createdAt: -1 })
      .limit(limit)
      .lean();
    res.json(scores);
  } catch (err) {
    console.error("GET /api/scores error:", err);
    res.status(500).json({ error: "Greška pri čitanju rezultata." });
  }
});

// POST score — Fixed: wrapped in try/catch
app.post("/api/scores", async (req, res) => {
  try {
    const { playerName, score, result } = req.body;

    if (!playerName || typeof score !== "number" || !result) {
      return res
        .status(400)
        .json({ error: "playerName, score (number), result su obavezni" });
    }

    const doc = await Score.create({ playerName, score, result });
    res.status(201).json(doc);
  } catch (err) {
    console.error("POST /api/scores error:", err);
    res.status(500).json({ error: "Greška pri čuvanju rezultata." });
  }
});

// Connect to Mongo then start server
try {
  await mongoose.connect(process.env.MONGO_URI);
  console.log("Mongo connected");

  app.listen(process.env.PORT || 3000, () => {
    console.log(`Server pokrenut na http://localhost:${process.env.PORT || 3000}`);
  });
} catch (err) {
  console.error("Failed to connect to MongoDB:", err);
  process.exit(1);
}
