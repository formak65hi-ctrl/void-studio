import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
const PRODUCTS_PATH = path.join(__dirname, "products.json");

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

app.get("/api/products", (req, res) => {
  try {
    res.json(readProducts());
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post("/api/products", (req, res) => {
  try {
    if (!checkAdmin(req, res)) return;
    const { name, description = "", price, category = "Drop", image, sizes = ["S", "M", "L", "XL"] } = req.body || {};
    if (!name || typeof price !== "number" || Number.isNaN(price) || price <= 0) {
      return res.status(400).json({ error: "Podaj poprawną nazwę i cenę produktu." });
    }
    const list = readProducts();
    const product = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: String(name).trim(),
      description: String(description).trim(),
      price: Math.round(price * 100),
      category: String(category || "Drop").trim(),
      image: String(image || "").trim(),
      sizes: Array.isArray(sizes) && sizes.length ? sizes : ["ONE SIZE"],
    };
    list.push(product);
    saveProducts(list);
    res.status(201).json(product);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.delete("/api/products/:id", (req, res) => {
  try {
    if (!checkAdmin(req, res)) return;
    const list = readProducts();
    const next = list.filter((p) => String(p.id) !== String(req.params.id));
    if (next.length === list.length) {
      return res.status(404).json({ error: "Nie znaleziono produktu." });
    }
    saveProducts(next);
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.post("/create-checkout-session", async (req, res) => {
  res.status(501).json({ error: "Skonfiguruj klucze Stripe po stronie serwera, aby uruchomić płatności." });
});

app.listen(PORT, () => {
  console.log(`VOID STUDIO server running on port ${PORT}`);
});
