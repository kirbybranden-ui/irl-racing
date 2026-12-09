import React, { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import "./MerchPreview.css";

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const money = cents => dollars.format(cents / 100);
const fields = "id,name,description,price_cents,image_url,image_path,published,colors,sizes";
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

const cartKey = (id, color, size) => color || size ? JSON.stringify([id, color, size]) : id;
const options = (product, colorId, size) => {
  const color = product.colors?.find(option => option.id === colorId);
  if (Boolean(product.colors?.length) !== Boolean(color) || (colorId && !color)) return null;
  if (product.sizes?.length ? !product.sizes.includes(size) : size !== "") return null;
  return { color, label: [color?.name, size].filter(Boolean).join(" / ") };
};

function ColorEditor({ colors }) {
  const [rows, setRows] = useState(colors);
  return <fieldset className="merch-variants">
    <legend>Colors and photos</legend>
    {rows.map(color => <div className="merch-variant-row" key={color.id}>
      <input type="hidden" name="color_id" value={color.id} />
      <label>Color name<input name={`name_${color.id}`} required maxLength={35} defaultValue={color.name} /></label>
      <label>Swatch<input type="color" name={`swatch_${color.id}`} defaultValue={color.swatch || "#17181d"} /></label>
      <label>{color.image_path ? "Replace color photo" : "Color photo"}
        <input type="file" name={`photo_${color.id}`} accept={imageTypes.join(",")} required={!color.image_path} />
      </label>
      <button type="button" className="merch-secondary" onClick={() => setRows(rows.filter(row => row.id !== color.id))}>Remove color</button>
    </div>)}
    <button type="button" className="merch-secondary" disabled={rows.length >= 12}
      onClick={() => setRows([...rows, { id: crypto.randomUUID(), name: "" }])}>Add color</button>
  </fieldset>;
}

function ShopperOptions({ product, choice, onChange }) {
  return <>
    {product.colors?.length > 0 && <fieldset className="merch-variants">
      <legend>Color</legend>
      <div className="merch-swatches">
        {product.colors.map(color => <label key={color.id}>
          <input type="radio" name={`color-${product.id}`} checked={choice.color === color.id}
            onChange={() => onChange({ ...choice, color: color.id })} />
          <span className="merch-swatch" style={{ backgroundColor: color.swatch }} aria-hidden="true" />
          {color.name}
        </label>)}
      </div>
    </fieldset>}
    {product.sizes?.length > 0 && <label className="merch-size">Size
      <select value={choice.size} onChange={event => onChange({ ...choice, size: event.target.value })}>
        <option value="">Select size</option>
        {product.sizes.map(size => <option key={size}>{size}</option>)}
      </select>
    </label>}
  </>;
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
  const [choices, setChoices] = useState({});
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

  const inCart = Object.entries(cart || {}).flatMap(([key, quantity]) => {
    if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 99) return [];
    let selection;
    try {
      selection = key.startsWith("[") ? JSON.parse(key) : [key, "", ""];
    } catch {
      return [];
    }
    if (!Array.isArray(selection) || selection.length !== 3) return [];
    const [id, color, size] = selection;
    const product = products.find(item => item.id === id);
    const selected = product && options(product, color, size);
    return selected ? [{ ...product, key, quantity, color, size, label: selected.label }] : [];
  });
  const itemCount = inCart.reduce((count, product) => count + product.quantity, 0);
  const query = search.trim().toLowerCase();
  const visibleProducts = products.filter(product =>
    `${product.name} ${product.description || ""}`.toLowerCase().includes(query));
  if (sort === "price-low") visibleProducts.sort((a, b) => a.price_cents - b.price_cents);
  if (sort === "price-high") visibleProducts.sort((a, b) => b.price_cents - a.price_cents);
  const total = inCart.reduce((sum, product) => sum + product.price_cents * product.quantity, 0);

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

    const sizes = [...new Set(String(form.get("sizes") || "").split(",").map(size => size.trim()).filter(Boolean))];
    const colors = form.getAll("color_id").map(id => ({
      id,
      name: String(form.get(`name_${id}`)).trim(),
      swatch: String(form.get(`swatch_${id}`)),
      photo: form.get(`photo_${id}`),
      image_path: editing.colors?.find(color => color.id === id)?.image_path || null,
    }));
    if (sizes.length > 24 || sizes.some(size => size.length > 30) ||
        colors.some(color => !color.name || (!color.image_path && !color.photo?.size) ||
          (color.photo?.size && (!imageTypes.includes(color.photo.type) || color.photo.size > imageSizeLimit))) ||
        new Set(colors.map(color => color.name.toLowerCase())).size !== colors.length) {
      setError("Use distinct color names, JPG/PNG/WebP photos up to 5 MB per color, and up to 24 sizes (30 characters each).");
      return;
    }
    const values = {
      sizes,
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

      values.colors = [];
      for (const { photo, ...color } of colors) {
        if (photo?.size) {
          const path = `${crypto.randomUUID()}.${photo.type.split("/")[1]}`;
          const { error: uploadError } = await supabase.storage.from(imageBucket)
            .upload(path, photo, { contentType: photo.type });
          if (uploadError) throw uploadError;
          color.image_path = path;
        }
        values.colors.push(color);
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
          items: inCart.map(({ id, color, size, quantity }) => ({ id, color, size, quantity })),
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
      <label>Sizes (comma-separated, or leave blank for products without sizes)
        <input name="sizes" defaultValue={editing.sizes?.join(", ") || ""} placeholder="S, M, L, XL, 2XL" />
      </label>
      <ColorEditor colors={editing.colors || []} />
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
        {visibleProducts.length ? <div className="merch-products">{visibleProducts.map(product => {
          const choice = choices[product.id] || { color: product.colors?.[0]?.id || "", size: "" };
          const selected = options(product, choice.color, choice.size);
          const color = product.colors?.find(option => option.id === choice.color);
          const image = color?.image_url ? color : product;
          const key = cartKey(product.id, choice.color, choice.size);
          return <article key={product.id} className="merch-product">
          <div className="merch-product-media">
            <ProductImage key={image.image_path || image.image_url || "no-image"} product={{ ...image, name: color ? `${product.name} in ${color.name}` : product.name }} />
          </div>
          <div className="merch-product-info">
            <h2>{product.name}</h2>
            <strong className="merch-price">{money(product.price_cents)}</strong>
            {product.description && <details className="merch-product-details">
              <summary>Product details</summary>
              <p>{product.description}</p>
            </details>}
            {admin && !product.published && <p>Unpublished</p>}
            {!admin && <ShopperOptions product={product} choice={choice}
              onChange={next => setChoices(previous => ({ ...previous, [product.id]: next }))} />}
            <div className="merch-actions">
              {!admin && <button type="button" onClick={() => {
                updateQuantity(key, 1);
                setCartMessage(`${product.name} added. ${itemCount + 1} in cart.`);
              }} disabled={!selected || checkoutPending || cart[key] >= 99}>Add to cart</button>}
              {admin && <button type="button" className="merch-secondary" onClick={() => { setError(""); setEditing(product); }} disabled={saving}>Edit</button>}
            </div>
          </div>
        </article>;
        })}</div> : <p className="merch-empty">{query ? "No products match your search." : admin ? "Add your first product." : "Products will appear here when available."}</p>}
      </section>
      {!admin && <aside id="merch-cart" tabIndex={-1} className="merch-cart" aria-label="Shopping cart">
        <h2>Your cart</h2>
        {inCart.length ? <ul>{inCart.map(product => <li key={product.key}>
          <div><strong>{product.name}</strong>{product.label && <div>{product.label}</div>}</div>
          <div className="merch-quantity">
            <button type="button" className="merch-secondary" disabled={checkoutPending} aria-label={`Remove one ${product.name}`} onClick={() => updateQuantity(product.key, -1)}>−</button>
            <output>{product.quantity}</output>
            <button type="button" className="merch-secondary" aria-label={`Add one ${product.name}`} onClick={() => updateQuantity(product.key, 1)} disabled={checkoutPending || product.quantity >= 99}>+</button>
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
