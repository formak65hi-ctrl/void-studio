import express from "express";
import fs from "fs";
import path from "path";
import multer from "multer";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
const PRODUCTS_PATH = path.join(__dirname, "products.json");
const UPLOADS_DIR = path.join(__dirname, "public", "uploads");

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const safeExt = [".jpg", ".jpeg", ".png", ".webp", ".gif"].includes(ext) ? ext : ".jpg";
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith("image/")) {
      cb(null, true);
    } else {
      cb(new Error("Dozwolone są tylko pliki graficzne."));
    }
  },
});

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

function readProducts() {
  if (!fs.existsSync(PRODUCTS_PATH)) return [];
  const raw = fs.readFileSync(PRODUCTS_PATH, "utf8").trim();
  if (!raw) return [];
  const data = JSON.parse(raw);
  return Array.isArray(data) ? data : [];
}

function saveProducts(list) {
  fs.writeFileSync(PRODUCTS_PATH, JSON.stringify(list, null, 2), "utf8");
}

function checkAdmin(req, res) {
  if (ADMIN_PASSWORD && req.headers["x-admin-password"] !== ADMIN_PASSWORD) {
    res.status(401).json({ error: "Nieprawidłowe hasło administratora." });
    return false;
  }
  return true;
}

app.get("/api/products", (_req, res) => {
  try {
    res.json(readProducts());
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post("/api/products", (req, res, next) => {
  if (!checkAdmin(req, res)) return;
  upload.single("image")(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || "Błąd przesyłania pliku." });
    }
    try {
      const body = req.body || {};
      const name = String(body.name || "").trim();
      const description = String(body.description || "").trim();
      const price = Number(body.price);
      const category = String(body.category || "Drop").trim() || "Drop";
      const sizesRaw = Array.isArray(body.sizes)
        ? body.sizes
        : String(body.sizes || "S, M, L, XL")
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);

      if (!name || Number.isNaN(price) || price <= 0) {
        return res.status(400).json({ error: "Podaj poprawną nazwę i cenę produktu." });
      }
      if (!req.file) {
        return res.status(400).json({ error: "Wybierz plik zdjęcia produktu." });
      }

      const list = readProducts();
      const product = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name,
        description,
        price: Math.round(price * 100),
        category,
        image: `/uploads/${req.file.filename}`,
        sizes: sizesRaw.length ? sizesRaw : ["ONE SIZE"],
      };
      list.push(product);
      saveProducts(list);
      res.status(201).json(product);
    } catch (e) {
      next(e);
    }
  });
});

app.delete("/api/products/:id", (req, res) => {
  try {
    if (!checkAdmin(req, res)) return;
    const list = readProducts();
    const target = list.find((p) => String(p.id) === String(req.params.id));
    if (!target) {
      return res.status(404).json({ error: "Nie znaleziono produktu." });
    }
    const next = list.filter((p) => String(p.id) !== String(req.params.id));
    saveProducts(next);

    if (typeof target.image === "string" && target.image.startsWith("/uploads/")) {
      const filePath = path.join(UPLOADS_DIR, path.basename(target.image));
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.post("/create-checkout-session", async (_req, res) => {
  res.status(501).json({ error: "Skonfiguruj klucze Stripe po stronie serwera, aby uruchomić płatności." });
});

app.listen(PORT, () => {
  console.log(`VOID STUDIO server running on port ${PORT}`);
});
