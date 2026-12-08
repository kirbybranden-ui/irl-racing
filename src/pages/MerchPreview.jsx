import React, { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import "./MerchPreview.css";

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const money = cents => dollars.format(cents / 100);
const fields = "id,name,description,price_cents,image_url,image_path,published";
const imageBucket = "brl-merch-images";
const imageTypes = ["image/jpeg", "image/png", "image/webp"];
const imageSizeLimit = 5 * 1024 * 1024;

function ProductImage({ product }) {
  const [signedUrl, setSignedUrl] = useState(null);

  useEffect(() => {
    if (!product.image_path) return;
    let current = true;
    async function loadImage() {
      try {
        const { data } = await supabase.storage.from(imageBucket)
          .createSignedUrl(product.image_path, 3600);
        if (current) setSignedUrl(data?.signedUrl ?? null);
      } catch {
        if (current) setSignedUrl(null);
      }
    }
    loadImage();
    const timer = setInterval(loadImage, 55 * 60 * 1000);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [product.image_path]);

  const src = product.image_path ? signedUrl : product.image_url;
  return src ? <img src={src} alt={product.name} loading="lazy" referrerPolicy="no-referrer" /> : null;
}

export default function MerchPreview() {
  const [invite] = useState(() => {
    const key = new URLSearchParams(window.location.hash.slice(1)).get("key");
    if (key) sessionStorage.setItem("brl-merch-link", key);
    return key || sessionStorage.getItem("brl-merch-link");
  });
  const [shipping, setShipping] = useState(0);
  const [checkoutPending, setCheckoutPending] = useState(false);
  const checkoutRequest = React.useRef(null);
  const checkoutResult = new URLSearchParams(window.location.search).get("checkout");
  const [access, setAccess] = useState("checking");
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("featured");
  const [cartMessage, setCartMessage] = useState("");
  const [cart, setCart] = useState(() => {
    if (new URLSearchParams(window.location.search).get("checkout") === "complete") return {};
    try {
      return JSON.parse(sessionStorage.getItem("brl-merch-cart") || "{}");
    } catch {
      return {};
    }
  });
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let current = true;
    async function load() {
      const { data: allowed, error: permissionError } = await supabase.rpc("brl_can_preview_merch");
      if (!current) return;
      if (permissionError || allowed !== true) {
        if (!invite) {
          setAccess("unavailable");
          return;
        }
        const { data: store, error: storeError } = await supabase.functions.invoke("brl-merch-store", {
          body: { action: "catalog", key: invite },
        });
        if (!current) return;
        if (storeError) {
          setAccess("unavailable");
          return;
        }
        setProducts(store.products);
        setShipping(store.shipping_cents);
        setAccess("shopper");
        return;
      }
      const { data, error: catalogError } = await supabase.from("brl_merch_products")
        .select(fields).order("created_at");
      if (!current) return;
      if (catalogError) setError(catalogError.message);
      else setProducts(data);
      setAccess("allowed");
    }
    load().catch(() => { if (current) setAccess("unavailable"); });
    return () => { current = false; };
  }, [invite]);

  useEffect(() => {
    if (access === "shopper") sessionStorage.setItem("brl-merch-cart", JSON.stringify(cart));
  }, [access, cart]);

  const inCart = products.filter(product => cart[product.id] > 0);
  const itemCount = inCart.reduce((count, product) => count + cart[product.id], 0);
  const query = search.trim().toLowerCase();
  const visibleProducts = products.filter(product =>
    `${product.name} ${product.description || ""}`.toLowerCase().includes(query));
  if (sort === "price-low") visibleProducts.sort((a, b) => a.price_cents - b.price_cents);
  if (sort === "price-high") visibleProducts.sort((a, b) => b.price_cents - a.price_cents);
  const total = inCart.reduce((sum, product) => sum + product.price_cents * cart[product.id], 0);

  function updateQuantity(id, change) {
    checkoutRequest.current = null;
    setCart(previous => ({ ...previous, [id]: Math.max(0, Math.min(99, (previous[id] || 0) + change)) }));
  }

  async function saveProduct(event) {
    event.preventDefault();
    if (saving) return;
    const form = new FormData(event.currentTarget);
    const price = Number(form.get("price"));
    const image = form.get("image");
    const hasImage = image instanceof File && image.size > 0;
    if (hasImage && (!imageTypes.includes(image.type) || image.size > imageSizeLimit)) {
      setError("Choose a JPG, PNG, or WebP image up to 5 MB.");
      return;
    }

    const values = {
      name: String(form.get("name")).trim(),
      description: String(form.get("description")).trim(),
      price_cents: Math.round(price * 100),
      published: form.get("published") === "on",
    };
    setSaving(true);
    setError("");
    try {
      if (hasImage) {
        const extension = image.type.split("/")[1];
        const path = `${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage.from(imageBucket)
          .upload(path, image, { contentType: image.type });
        if (uploadError) throw uploadError;
        values.image_path = path;
        values.image_url = null;
      }

      const table = supabase.from("brl_merch_products");
      const write = editing.id ? table.update(values).eq("id", editing.id) : table.insert(values);
      const { data, error: saveError } = await write.select(fields).single();
      if (saveError) throw saveError;
      setProducts(previous => editing.id
        ? previous.map(product => product.id === data.id ? data : product)
        : [...previous, data]);
      setEditing(null);
    } catch (failure) {
      setError(failure.message || "The product could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function startCheckout() {
    if (checkoutPending || !inCart.length) return;
    setCheckoutPending(true);
    setError("");
    checkoutRequest.current ||= crypto.randomUUID();
    try {
      const { data, error: checkoutError } = await supabase.functions.invoke("brl-merch-store", {
        body: {
          action: "checkout",
          key: invite,
          request_id: checkoutRequest.current,
          items: inCart.map(({ id }) => ({ id, quantity: cart[id] })),
        },
      });
      if (checkoutError || !data?.url) throw new Error("Could not start checkout. Please try again.");
      window.location.assign(data.url);
    } catch (failure) {
      setError(failure.message);
      setCheckoutPending(false);
    }
  }

  if (access === "checking") return <main className="merch-preview"><p role="status">Checking access…</p></main>;
  const admin = access === "allowed";
  if (!admin && access !== "shopper") return <main className="merch-preview"><h1>Page unavailable</h1><a href="/standings">Return to standings</a></main>;

  return <main className="merch-preview">
    <header className="merch-header">
      <div className="merch-wrap merch-header-inner">
        <a className="merch-brand" href="/standings" aria-label="Budweiser Racing League home">
          <span className="merch-brand-mark" aria-hidden="true">BRL</span>
          <span>Budweiser Racing League</span>
        </a>
        {admin
          ? <button type="button" onClick={() => { setError(""); setEditing({}); }} disabled={saving}>Add product</button>
          : <button className="merch-cart-link" type="button" onClick={() => {
            document.getElementById("merch-cart")?.focus();
          }}>Cart <span>{itemCount}</span></button>}
      </div>
    </header>
    <section className="merch-hero" aria-labelledby="merch-title">
      <div className="merch-wrap merch-hero-inner">
        <h1 id="merch-title">League merch</h1>
        {!admin && <button type="button" onClick={() => document.getElementById("merch-catalog")?.focus()}>Shop the collection <span aria-hidden="true">↓</span></button>}
      </div>
    </section>
    <div className="merch-wrap merch-content">
    {checkoutResult === "complete" && <p className="merch-notice" role="status">Check your email for payment confirmation from Stripe.</p>}
    {checkoutResult === "cancelled" && <p className="merch-notice" role="status">Checkout was cancelled.</p>}
    {error && <p className="merch-notice" role="alert">{error}</p>}
    <span className="merch-sr-only" role="status">{cartMessage}</span>
    {editing && <form key={editing.id || "new"} className="merch-editor" onSubmit={saveProduct}>
      <h2>{editing.id ? "Edit product" : "Add product"}</h2>
      <label>Product name<input name="name" autoFocus required maxLength={100} defaultValue={editing.name} /></label>
      <label>Price (USD)<input name="price" required type="number" min=".01" max="999999.99" step=".01" defaultValue={editing.price_cents == null ? "" : editing.price_cents / 100} /></label>
      <label>Description<textarea name="description" maxLength={1000} defaultValue={editing.description} /></label>
      <label>{editing.image_path || editing.image_url ? "Replace product image" : "Upload product image"}
        <input name="image" type="file" accept={imageTypes.join(",")} disabled={saving} />
      </label>
      <label><span><input name="published" type="checkbox" defaultChecked={editing.published ?? false} /> Visible to shoppers</span></label>
      <div className="merch-actions"><button disabled={saving}>{saving ? "Saving…" : "Save product"}</button><button type="button" className="merch-secondary" disabled={saving} onClick={() => { setEditing(null); setError(""); }}>Cancel</button></div>
    </form>}
    <div className={admin ? "merch-layout merch-admin-layout" : "merch-layout"}>
      <section id="merch-catalog" tabIndex={-1} aria-labelledby="merch-catalog-title">
        <div className="merch-catalog-header">
          <div><h2 id="merch-catalog-title">All products</h2>
            <p>{visibleProducts.length} {visibleProducts.length === 1 ? "product" : "products"}</p></div>
          <div className="merch-filters">
            <label><span className="merch-sr-only">Search products</span>
              <input type="search" placeholder="Search products" value={search} onChange={event => setSearch(event.target.value)} />
            </label>
            <label><span className="merch-sr-only">Sort products</span>
              <select value={sort} onChange={event => setSort(event.target.value)}>
                <option value="featured">Default order</option>
                <option value="price-low">Price: low to high</option>
                <option value="price-high">Price: high to low</option>
              </select>
            </label>
          </div>
        </div>
        {visibleProducts.length ? <div className="merch-products">{visibleProducts.map(product => <article key={product.id} className="merch-product">
          <div className="merch-product-media">
            <ProductImage key={product.image_path || product.image_url || "no-image"} product={product} />
          </div>
          <div className="merch-product-info">
            <h2>{product.name}</h2>
            <strong className="merch-price">{money(product.price_cents)}</strong>
            {product.description && <details className="merch-product-details">
              <summary>Product details</summary>
              <p>{product.description}</p>
            </details>}
            {admin && !product.published && <p>Unpublished</p>}
            <div className="merch-actions">
              {!admin && <button type="button" onClick={() => {
                updateQuantity(product.id, 1);
                setCartMessage(`${product.name} added. ${itemCount + 1} in cart.`);
              }} disabled={checkoutPending || cart[product.id] >= 99}>Add to cart</button>}
              {admin && <button type="button" className="merch-secondary" onClick={() => { setError(""); setEditing(product); }} disabled={saving}>Edit</button>}
            </div>
          </div>
        </article>)}</div> : <p className="merch-empty">{query ? "No products match your search." : admin ? "Add your first product." : "Products will appear here when available."}</p>}
      </section>
      {!admin && <aside id="merch-cart" tabIndex={-1} className="merch-cart" aria-label="Shopping cart">
        <h2>Your cart</h2>
        {inCart.length ? <ul>{inCart.map(product => <li key={product.id}>
          <strong>{product.name}</strong>
          <div className="merch-quantity">
            <button type="button" className="merch-secondary" disabled={checkoutPending} aria-label={`Remove one ${product.name}`} onClick={() => updateQuantity(product.id, -1)}>−</button>
            <output>{cart[product.id]}</output>
            <button type="button" className="merch-secondary" aria-label={`Add one ${product.name}`} onClick={() => updateQuantity(product.id, 1)} disabled={checkoutPending || cart[product.id] >= 99}>+</button>
          </div>
        </li>)}</ul> : <p>Your cart is empty.</p>}
        <div className="merch-total"><span>Subtotal</span><strong>{money(total)}</strong></div>
        {inCart.length > 0 && <>
          <div className="merch-total"><span>U.S. shipping</span><strong>{money(shipping)}</strong></div>
          <div className="merch-total merch-cart-grand"><span>Total</span><strong>{money(total + shipping)}</strong></div>
          <button type="button" onClick={startCheckout} disabled={checkoutPending}>
            {checkoutPending ? "Opening checkout…" : "Checkout with Stripe"}
          </button>
        </>}
      </aside>}
    </div>
    </div>
  </main>;
}
