let products = [],
  cart = JSON.parse(localStorage.getItem("void-cart-v2") || "[]"),
  category = "Wszystko",
  discount = 0;

const $ = (s) => document.querySelector(s),
  money = (n) => (n / 100).toLocaleString("pl-PL", { style: "currency", currency: "PLN" });

async function load() {
  products = await fetch("/api/products").then((r) => r.json());
  renderCats();
  renderProducts();
  renderCart();
  renderAdminList();
}

function save() {
  localStorage.setItem("void-cart-v2", JSON.stringify(cart));
  renderCart();
}

function renderCats() {
  let cats = ["Wszystko", ...new Set(products.map((p) => p.category))];
  $("#categories").innerHTML = cats
    .map((c) => `<button data-cat="${c}" class="${c === category ? "active" : ""}">${c.toUpperCase()}</button>`)
    .join("");
}

function renderProducts() {
  let list = category === "Wszystko" ? products : products.filter((p) => p.category === category);
  $("#products").innerHTML = list
    .map(
      (p) => `<article class="product"><img src="${p.image}" alt="${p.name}"><div class="info"><div class="top"><h3>${p.name}</h3><b>${money(p.price)}</b></div><p>${p.description || ""}</p><div class="controls"><select id="size-${p.id}">${(p.sizes || ["ONE SIZE"]).map((s) => `<option>${s}</option>`).join("")}</select><button data-add="${p.id}">ADD +</button></div></div></article>`
    )
    .join("");
}

function renderCart() {
  let sub = cart.reduce((s, x) => s + (products.find((p) => p.id === x.id)?.price || 0) * x.quantity, 0);
  $("#count").textContent = cart.reduce((s, x) => s + x.quantity, 0);
  $("#total").textContent = money(Math.round((sub * (100 - discount)) / 100));
  $("#cartLines").innerHTML = cart
    .map((x) => {
      let p = products.find((y) => y.id === x.id);
      return p
        ? `<div class="cartLine"><div><b>${p.name}</b><small>Rozmiar ${x.size} · ${x.quantity} × ${money(p.price)}</small></div><button data-remove="${x.key}">Usuń</button></div>`
        : "";
    })
    .join("");
}

function renderAdminList() {
  const box = $("#adminList");
  if (!box) return;
  if (!products.length) {
    box.innerHTML = `<p style="color:#888;font-size:13px;margin:0;">Brak produktów.</p>`;
    return;
  }
  box.innerHTML = products
    .map(
      (p) => `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;background:#222;padding:8px 10px;border-radius:6px;">
        <span style="font-size:14px;"><b>${p.name}</b> — ${money(p.price)}</span>
        <button type="button" data-del="${p.id}" style="background:#b91c1c;color:#fff;border:0;padding:6px 10px;border-radius:4px;cursor:pointer;font-size:12px;">USUŃ</button>
      </div>`
    )
    .join("");
}

function showCart(v) {
  $("#cart").classList.toggle("open", v);
  $("#shade").classList.toggle("show", v);
}

document.addEventListener("click", (e) => {
  let c = e.target.closest("[data-cat]");
  if (c) {
    category = c.dataset.cat;
    renderCats();
    renderProducts();
  }
  let a = e.target.closest("[data-add]");
  if (a) {
    let p = products.find((x) => x.id === a.dataset.add),
      size = $("#size-" + p.id).value,
      key = p.id + "-" + size,
      x = cart.find((x) => x.key === key);
    if (x) x.quantity++;
    else cart.push({ id: p.id, size, quantity: 1, key });
    save();
  }
  let r = e.target.closest("[data-remove]");
  if (r) {
    cart = cart.filter((x) => x.key !== r.dataset.remove);
    save();
  }
  let del = e.target.closest("[data-del]");
  if (del) {
    const pw = $("#adminPassword").value;
    if (!pw) {
      $("#adminMsg").textContent = "Najpierw wpisz hasło administratora powyżej.";
      return;
    }
    fetch("/api/products/" + encodeURIComponent(del.dataset.del), {
      method: "DELETE",
      headers: { "x-admin-password": pw },
    })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw Error(d.error || "Błąd usuwania");
        $("#adminMsg").textContent = "Produkt usunięty.";
        await load();
      })
      .catch((err) => {
        $("#adminMsg").textContent = err.message;
      });
  }
});

$("#openCart").onclick = () => showCart(true);
$("#closeCart").onclick = () => showCart(false);
$("#shade").onclick = () => showCart(false);

$("#applyCoupon").onclick = () => {
  let code = $("#coupon").value.trim().toUpperCase();
  discount = code === "VOID10" ? 10 : code === "FIRST15" ? 15 : 0;
  $("#couponMsg").textContent = discount ? `Kod aktywny: -${discount}%` : "Nieprawidłowy kod";
  renderCart();
};

$("#checkout").onclick = async () => {
  try {
    let r = await fetch("/create-checkout-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: cart, coupon: $("#coupon").value }),
      }),
      d = await r.json();
    if (!r.ok) throw Error(d.error);
    location.href = d.url;
  } catch (e) {
    $("#checkoutMsg").textContent = e.message;
  }
};

$("#adminOpen").onclick = () => {
  $("#admin").style.display = "flex";
};
$("#adminClose").onclick = () => {
  $("#admin").style.display = "none";
};

$("#productForm").onsubmit = async (e) => {
  e.preventDefault();
  let body = {
    name: $("#pName").value,
    description: $("#pDesc").value,
    price: +$("#pPrice").value,
    category: $("#pCategory").value,
    image: $("#pImage").value,
    sizes: $("#pSizes")
      .value.split(",")
      .map((x) => x.trim())
      .filter(Boolean),
  };
  try {
    let r = await fetch("/api/products", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-password": $("#adminPassword").value,
        },
        body: JSON.stringify(body),
      }),
      d = await r.json();
    if (!r.ok) throw Error(d.error);
    $("#adminMsg").textContent = "Produkt dodany!";
    e.target.reset();
    $("#pSizes").value = "S, M, L, XL";
    await load();
  } catch (err) {
    $("#adminMsg").textContent = err.message;
  }
};

load();
