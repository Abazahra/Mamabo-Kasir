import fs from 'node:fs/promises';

const SUPABASE_URL = 'https://wtsheaowviaedwhyiwkk.supabase.co';
const SUPABASE_KEY = 'sb_publishable_P6RPUvaz7-ivBQWiU925zQ_M2ZkDaz0';
const STORE_ID = 'b2c844e0-91a7-4737-85f1-30e4cb7af764';
const SITE = 'https://abazahra.github.io/Mamabo-Kasir';

const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[ch]));
const money = value => 'Rp ' + Math.round(Number(value || 0)).toLocaleString('id-ID');

const endpoint = new URL('/rest/v1/mambo_public_catalog_products', SUPABASE_URL);
endpoint.search = new URLSearchParams({
  select: 'sku,name,category_name,price,image_url',
  store_id: 'eq.' + STORE_ID,
  order: 'name.asc'
}).toString();

const response = await fetch(endpoint, {
  headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY }
});
if (!response.ok) throw new Error('Gagal membaca produk katalog Supabase: HTTP ' + response.status);
const products = await response.json();

for (const product of products) {
  const sku = String(product.sku || '').trim();
  if (!sku || !/^[A-Za-z0-9_-]+$/.test(sku)) continue;
  const name = String(product.name || sku);
  const description = name + ' — ' + money(product.price) + ' di katalog MAMBO KASIR. Klik untuk langsung menuju checkout.';
  const pageUrl = SITE + '/produk/' + encodeURIComponent(sku) + '/';
  const targetUrl = SITE + '/katalog.html?p=' + encodeURIComponent(sku) + '&checkout=1';
  const image = product.image_url || SITE + '/assets/mambo-512.png';
  const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(name)} | MAMBO KASIR</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(pageUrl)}">
<meta property="og:type" content="product">
<meta property="og:site_name" content="MAMBO KASIR">
<meta property="og:title" content="${esc(name)}">
<meta property="og:description" content="${esc(money(product.price))} · Pesan produk ini di MAMBO KASIR">
<meta property="og:url" content="${esc(pageUrl)}">
<meta property="og:image" content="${esc(image)}">
<meta property="og:image:secure_url" content="${esc(image)}">
<meta property="og:image:alt" content="${esc(name)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(name)}">
<meta name="twitter:description" content="${esc(money(product.price))} · MAMBO KASIR">
<meta name="twitter:image" content="${esc(image)}">
<style>body{font:16px system-ui,sans-serif;margin:0;padding:28px;background:#f3f5fb;color:#17233e;text-align:center}.card{max-width:440px;margin:8vh auto;background:white;padding:24px;border-radius:22px;box-shadow:0 12px 35px #1c376018}img{width:100%;max-height:340px;object-fit:contain;border-radius:14px}a{display:inline-block;margin-top:18px;padding:13px 22px;border-radius:12px;background:#5b55df;color:white;text-decoration:none;font-weight:700}</style>
</head>
<body>
<main class="card">
<img src="${esc(image)}" alt="${esc(name)}">
<h1>${esc(name)}</h1><p><strong>${esc(money(product.price))}</strong></p>
<p>Mengalihkan ke checkout MAMBO KASIR…</p>
<a href="${esc(targetUrl)}">Lanjut ke Checkout</a>
</main>
<script>location.replace(${JSON.stringify(targetUrl)});</script>
</body>
</html>`;
  const dir = 'produk/' + sku;
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(dir + '/index.html', html);
}
console.log('Halaman preview produk dibuat:', products.length);
