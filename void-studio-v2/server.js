import express from "express";
import dotenv from "dotenv";
import Stripe from "stripe";
import fs from "node:fs";

dotenv.config();

const app = express();
const file = "./products.json";
const read = () => JSON.parse(fs.readFileSync(file, "utf8"));
const save = (x) => fs.writeFileSync(file, JSON.stringify(x, null, 2));

const stripe = process.env.STRIPE_SECRET_KEY?.startsWith("sk_")
  ? new Stripe(process.env.STRIPE_SECRET_KEY)
  : null;

const coupons = { VOID10: 10, FIRST15: 15 };
const adminPassword = process.env.ADMIN_PASSWORD;

app.use(express.json());

app.get("/api/products", (q, s) => s.json(read()));
app.get("/api/coupons", (q, s) => s.json(Object.keys(coupons)));

app.post("/api/products",app.delete("/api/products/:id", (req, res) => {
  try {
    if (adminPassword && req.headers["x-admin-password"] !== adminPassword) {
      return res.status(401).json({ error: "Nieprawidłowe hasło administratora." });
    }
    const list = read();
    const next = list.filter((p) => p.id !== req.params.id);
    if (next.length === list.length) {
      return res.status(404).json({ error: "Nie znaleziono produktu." });
    }
    save(next);
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
}); (req, res) => {
  try {
    if (adminPassword && req.headers["x-admin-password"] !== adminPassword) {
      return res.status(401).json({ error: "Nieprawidłowe hasło administratora." });
    }
    const { name, description, price, category, image, sizes } = req.body || {};
    if (!name || price === undefined || Number.isNaN(+price)) {
      return res.status(400).json({ error: "Podaj nazwę i cenę produktu." });
    }
    const list = read();
    const p = {
      id: "item-" + Date.now(),
      name: String(name).slice(0, 80),
      description: String(description || "").slice(0, 180),
      price: Math.round(+price * 100),
      category: String(category || "Inne").slice(0, 40),
      image: String(image || "").slice(0, 1000),
      sizes:
        Array.isArray(sizes) && sizes.length
          ? sizes.map(String).slice(0, 12)
          : ["ONE SIZE"],
    };
    list.push(p);
    save(list);
    res.json({ ok: true, product: p });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.post("/create-checkout-session", async (req, res) => {
  try {
    if (!stripe) {
      return res
        .status(503)
        .json({ error: "Płatności nie są skonfigurowane — sklep działa w podglądzie." });
    }
    const { items, coupon } = req.body || {};
    if (!Array.isArray(items) || !items.length) {
      return res.status(400).json({ error: "Koszyk pusty" });
    }
    const discount = coupons[String(coupon || "").toUpperCase()] || 0;
    const line_items = items.map((x) => {
      const p = read().find((y) => y.id === x.id);
      if (!p) throw new Error("Nie znaleziono produktu");
      const size = p.sizes.includes(x.size) ? x.size : p.sizes[0];
      return {
        quantity: Math.max(1, Math.min(10, +x.quantity || 1)),
        price_data: {
          currency: "pln",
          unit_amount: Math.max(1, Math.round((p.price * (100 - discount)) / 100)),
          product_data: { name: p.name + " — " + size },
        },
      };
    });
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items,
      billing_address_collection: "required",
      shipping_address_collection: { allowed_countries: ["PL"] },
      success_url: `${process.env.BASE_URL}/success.html`,
      cancel_url: `${process.env.BASE_URL}/`,
    });
    res.json({ url: session.url });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.post("/stripe-webhook", express.raw({ type: "application/json" }), (req, res) => {
  if (!stripe || !process.env.STRIPE_WEBHOOK_SECRET) {
    return res.status(503).send("Webhook nie skonfigurowany");
  }
  try {
    const e = stripe.webhooks.constructEvent(
      req.body,
      req.headers["stripe-signature"],
      process.env.STRIPE_WEBHOOK_SECRET
    );
    if (e.type === "checkout.session.completed") {
      console.log("Opłacone:", e.data.object.id);
    }
    res.json({ received: true });
  } catch (e) {
    res.status(400).send(e.message);
  }
});

app.use(express.static("public"));

app.listen(process.env.PORT || 4242, () =>
  console.log("VOID STUDIO działa: http://localhost:" + (process.env.PORT || 4242))
);
