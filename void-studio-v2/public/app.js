const $ = (selector) => document.querySelector(selector);

const state = {
  products: [],
  cart: loadCart(),
  adminPassword: sessionStorage.getItem("void_admin_pw") || "",
};

const FALLBACK_SVG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="750" viewBox="0 0 600 750">
      <rect width="600" height="750" fill="#d9d9d9"/>
      <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#555" font-family="sans-serif" font-size="24">VOID STUDIO</text>
    </svg>`
  );

function loadCart() {
  try {
    const raw = localStorage.getItem("void_cart");
    const parsed = JSON.parse(raw || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCart() {
  localStorage.setItem("void_cart", JSON.stringify(state.cart));
}

function formatPrice(value) {
  const num = Number(value) || 0;
  return `${num.toFixed(2).replace(".", ",")} zł`;
}

function resolveImage(src) {
  const val = String(src || "").trim();
  if (!val) return FALLBACK_SVG;
  if (val.startsWith("https://") || val.startsWith("http://") || val.startsWith("/")) {
    return val;
  }
  return FALLBACK_SVG;
}

function setAdminMessage(text, isError = false) {
  const el = $("#adminMsg");
  if (!el) return;
  el.textContent = text;
  el.style.color = isError ? "#ff6b6b" : "#7ee787";
}

function updateImagePreview() {
  const input = $("#pImage");
  const preview = $("#pImagePreview");
  if (!input || !preview) return;
  const val = input.value.trim();
  if (!val) {
    preview.style.display = "none";
    preview.removeAttribute("src");
    return;
  }
  preview.style.display = "block";
  preview.src = val;
  preview.onerror = () => {
    preview.style.display = "none";
  };
}

async function fetchProducts() {
  const res = await fetch("/api/products");
  if (!res.ok) throw new Error("Nie udało się pobrać produktów.");
  const data = await res.json();
  state.products = Array.isArray(data) ? data : [];
  renderProducts();
  renderAdminProducts();
}

function renderProducts() {
  const grid = $("#productsGrid") || $("#products") || $(".products-grid");
  if (!grid) return;

  if (!state.products.length) {
    grid.innerHTML = `<p style="opacity:0.7;">Brak produktów w sklepie.</p>`;
    return;
  }

  grid.innerHTML = state.products
    .map((p) => {
      const sizes = Array.isArray(p.sizes) && p.sizes.length ? p.sizes : ["S", "M", "L", "XL"];
      const sizeOptions = sizes
        .map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`)
        .join("");

      return `
        <article class="product-card" data-id="${escapeHtml(p.id)}">
          <img
            src="${escapeHtml(resolveImage(p.image))}"
            alt="${escapeHtml(p.name)}"
            onerror="this.onerror=null;this.src='${FALLBACK_SVG}';"
          />
          <div class="product-meta">
            <div>
              <h3>${escapeHtml(p.name)}</h3>
              ${p.description ? `<p>${escapeHtml(p.description)}</p>` : ""}
            </div>
            <strong>${formatPrice(p.price)}</strong>
          </div>
          <div class="product-actions">
            <select class="size-select">${sizeOptions}</select>
            <button type="button" class="add-to-cart-btn" data-id="${escapeHtml(p.id)}">ADD +</button>
          </div>
        </article>
      `;
    })
    .join("");
}

function renderAdminProducts() {
  const list = $("#adminProductsList");
  if (!list) return;

  if (!state.products.length) {
    list.innerHTML = `<p style="opacity:0.7;">Brak produktów.</p>`;
    return;
  }

  list.innerHTML = state.products
    .map(
      (p) => `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:8px 0;border-bottom:1px solid #333;">
          <span>${escapeHtml(p.name)} — ${formatPrice(p.price)}</span>
          <button type="button" class="delete-product-btn" data-id="${escapeHtml(p.id)}">Usuń</button>
        </div>
      `
    )
    .join("");
}

function addToCart(productId, size) {
  const product = state.products.find((p) => String(p.id) === String(productId));
  if (!product) return;

  const existing = state.cart.find(
    (item) => String(item.id) === String(product.id) && item.size === size
  );

  if (existing) {
    existing.qty += 1;
  } else {
    state.cart.push({
      id: product.id,
      name: product.name,
      price: Number(product.price) || 0,
      size: size || "L",
      qty: 1,
    });
  }

  saveCart();
  renderCart();
}

function changeCartQty(index, delta) {
  const item = state.cart[index];
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) {
    state.cart.splice(index, 1);
  }
  saveCart();
  renderCart();
}

function renderCart() {
  const itemsEl = $("#cartItems");
  const totalEl = $("#cartTotal");
  const countEl = $("#cartCount");

  const totalQty = state.cart.reduce((sum, i) => sum + (i.qty || 1), 0);
  const totalPrice = state.cart.reduce((sum, i) => sum + (Number(i.price) || 0) * (i.qty || 1), 0);

  if (countEl) countEl.textContent = String(totalQty);
  if (totalEl) totalEl.textContent = formatPrice(totalPrice);
  if (!itemsEl) return;

  if (!state.cart.length) {
    itemsEl.innerHTML = `<p style="opacity:0.7;">Koszyk jest pusty.</p>`;
    return;
  }

  itemsEl.innerHTML = state.cart
    .map(
      (item, idx) => `
        <div class="cart-row" data-idx="${idx}">
          <div>
            <strong>${escapeHtml(item.name)}</strong>
            <small> (${escapeHtml(item.size)})</small>
            <div>${formatPrice(item.price)}</div>
          </div>
          <div class="cart-qty">
            <button type="button" class="qty-minus" data-idx="${idx}">-</button>
            <span>${item.qty}</span>
            <button type="button" class="qty-plus" data-idx="${idx}">+</button>
          </div>
        </div>
      `
    )
    .join("");
}

async function checkoutCart() {
  if (!state.cart.length) {
    alert("Koszyk jest pusty.");
    return;
  }

  const btn = $("#checkoutBtn");
  if (btn) btn.disabled = true;

  try {
    const res = await fetch("/api/create-checkout-session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: state.cart.map((item) => ({
          id: item.id,
          size: item.size,
          qty: item.qty || 1,
        })),
      }),
    });

    const data = await res.json();
    if (!res.ok || !data.url) {
      alert(data.error || "Nie udało się uruchomić płatności.");
      return;
    }

    window.location.href = data.url;
  } catch {
    alert("Błąd połączenia podczas uruchamiania płatności.");
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function handleAddProduct(e) {
  e.preventDefault();

  const pwInput = $("#adminPassword");
  const password = (pwInput?.value || state.adminPassword || "").trim();
  if (!password) {
    setAdminMessage("Podaj hasło administratora.", true);
    return;
  }

  const payload = {
    name: $("#pName")?.value.trim() || "",
    description: $("#pDesc")?.value.trim() || "",
    price: Number($("#pPrice")?.value || 0),
    category: $("#pCategory")?.value.trim() || "",
    image: $("#pImage")?.value.trim() || "",
    sizes: $("#pSizes")?.value.trim() || "S,M,L,XL",
  };

  try {
    const res = await fetch("/api/products", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-admin-password": password,
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    if (!res.ok) {
      setAdminMessage(data.error || "Nie udało się dodać produktu.", true);
      return;
    }

    state.adminPassword = password;
    sessionStorage.setItem("void_admin_pw", password);
    setAdminMessage("Dodano produkt.");

    $("#adminForm")?.reset();
    if (pwInput) pwInput.value = password;
    updateImagePreview();
    await fetchProducts();
  } catch {
    setAdminMessage("Błąd sieci przy dodawaniu produktu.", true);
  }
}

async function handleDeleteProduct(id) {
  const pwInput = $("#adminPassword");
  const password = (pwInput?.value || state.adminPassword || "").trim();
  if (!password) {
    setAdminMessage("Podaj hasło administratora, aby usunąć produkt.", true);
    return;
  }

  try {
    const res = await fetch(`/api/products/${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: { "x-admin-password": password },
    });

    const data = await res.json();
    if (!res.ok) {
      setAdminMessage(data.error || "Nie udało się usunąć produktu.", true);
      return;
    }

    state.adminPassword = password;
    sessionStorage.setItem("void_admin_pw", password);
    setAdminMessage("Usunięto produkt.");
    await fetchProducts();
  } catch {
    setAdminMessage("Błąd sieci przy usuwaniu produktu.", true);
  }
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function handleCheckoutReturnBanner() {
  const params = new URLSearchParams(window.location.search);
  const status = params.get("checkout");
  if (status === "success") {
    state.cart = [];
    saveCart();
    renderCart();
    alert("Płatność zakończona sukcesem. Dziękujemy za zamówienie w VOID STUDIO.");
  } else if (status === "cancel") {
    alert("Płatność została anulowana.");
  }
}

document.addEventListener("click", (e) => {
  const addBtn = e.target.closest(".add-to-cart-btn");
  if (addBtn) {
    const card = addBtn.closest(".product-card");
    const size = card?.querySelector(".size-select")?.value || "L";
    addToCart(addBtn.dataset.id, size);
    return;
  }

  const minusBtn = e.target.closest(".qty-minus");
  if (minusBtn) {
    changeCartQty(Number(minusBtn.dataset.idx), -1);
    return;
  }

  const plusBtn = e.target.closest(".qty-plus");
  if (plusBtn) {
    changeCartQty(Number(plusBtn.dataset.idx), 1);
    return;
  }

  const delBtn = e.target.closest(".delete-product-btn");
  if (delBtn) {
    handleDeleteProduct(delBtn.dataset.id);
    return;
  }

  if (e.target.closest("#checkoutBtn")) {
    checkoutCart();
  }
});

$("#adminForm")?.addEventListener("submit", handleAddProduct);
$("#pImage")?.addEventListener("input", updateImagePreview);

const pwField = $("#adminPassword");
if (pwField && state.adminPassword) {
  pwField.value = state.adminPassword;
}

handleCheckoutReturnBanner();
renderCart();
fetchProducts().catch((err) => {
  console.error(err);
});
