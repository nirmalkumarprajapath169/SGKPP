import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Box, Boxes, ChevronRight, Layers3, Package, Search, ShoppingCart, Sparkles, Store as StoreIcon, Tags } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Badge, CategorySearch, DebouncedSearchInput, Empty, ErrorBox, filterCategories, Loading, ProductImage, Quantity } from '../components/Common';
import { useResource } from '../hooks/useResource';
import { money } from '../services/api';

export function ShopStatus() {
  const { settings } = useApp();
  return <span className={'shop-status ' + (settings?.open ? 'open' : 'closed')}><i/>{settings ? (settings.open ? 'Shop open' : 'Shop closed') : 'Checking shop status'}</span>;
}
function CategoryTile({ category, index = 0 }) {
  const Icon = [Boxes, Layers3, Package, Tags, Box][index % 5];
  return <Link className="category-tile" to={'/catalog?category=' + category._id}>
    <div className={'category-icon tone-' + index % 4}>{category.image?.url ? <img src={category.image.url} alt=""/> : <Icon size={23}/>}</div>
    <span>{category.name}</span><ChevronRight size={16}/>
  </Link>;
}
export function ProductCard({ product: p }) {
  const { add, cart, updateCart } = useApp();
  const cartItem = cart.find(item => item._id === p._id);
  const quantity = cartItem?.quantity || 0;
  const [adding, setAdding] = useState(false);
  const addLock = useRef(false);
  const available = p.enabled && p.stock >= p.moq;
  useEffect(() => {
    if (quantity && adding) { addLock.current = false; setAdding(false); }
  }, [quantity, adding]);
  const addMinimum = () => {
    if (addLock.current || !available) return;
    addLock.current = true;
    setAdding(true);
    if (!add(p, p.moq)) { addLock.current = false; setAdding(false); }
  };
  const adjust = delta => updateCart(items => {
    const current = items.find(item => item._id === p._id);
    if (!current) return items;
    if (delta < 0 && current.quantity <= p.moq) return items.filter(item => item._id !== p._id);
    const next = current.quantity + delta;
    if (next < p.moq || next > p.stock) return items;
    return items.map(item => item._id === p._id ? { ...p, quantity: next } : item);
  });
  return <article className="product-card">
    <Link to={'/products/' + p._id} className="product-visual"><ProductImage product={p}/>
      <Badge tone={available ? 'green' : 'red'}>{available ? 'In stock' : p.stock === 0 ? 'Out of stock' : 'Below minimum'}</Badge></Link>
    <div className="product-content">
      <div className="product-meta"><span>{p.category?.name || 'Product'}</span></div>
      <Link className="product-title" to={'/products/' + p._id}>{p.name}</Link>
      <div className="price-line"><strong>{money(p.pricePaise)}</strong><span> / {p.unit}</span></div>
      <p className="muted">Minimum {p.moq} {p.unit}</p>
      <div className="card-actions">
        {quantity > 0 ? <div className="quantity quantity-in-cart" aria-label={p.name + ' cart quantity'}>
          <button type="button" aria-label={quantity <= p.moq ? 'Remove ' + p.name + ' from cart' : 'Decrease ' + p.name + ' quantity'} onClick={() => adjust(-1)}>−</button>
          <span aria-live="polite">{quantity}</span>
          <button type="button" aria-label={'Increase ' + p.name + ' quantity'} disabled={!available || quantity >= p.stock} onClick={() => adjust(1)}>+</button>
        </div> : <button type="button" className="btn primary compact card-add-button" aria-label={'Add ' + p.name + ' to cart at minimum quantity ' + p.moq}
          title={'Add minimum quantity (' + p.moq + ') to cart'} disabled={!available || adding} onClick={addMinimum}><span>Add to cart</span><ShoppingCart size={17}/></button>}
      </div>
    </div>
  </article>;
}
function ProductGrid({ items }) { return <div className="product-grid">{items.map(p => <ProductCard key={p._id} product={p}/>)}</div>; }
export function Home() {
  const { settings, settingsError } = useApp();
  const [categorySearch, setCategorySearch] = useState('');
  const categories = useResource('/categories'), recent = useResource('/products', { limit: 8 }), featured = useResource('/products', { featured: true, limit: 4 });
  const matchingCategories = filterCategories(categories.data || [], categorySearch);
  return <>
    <section className={'hero ' + (settings?.banner?.url ? 'has-banner' : '')} style={settings?.banner?.url ? { backgroundImage: 'linear-gradient(90deg,rgba(10,9,25,.88),rgba(10,9,25,.3)),url("' + settings.banner.url + '")' } : {}}>
      <div className="hero-copy"><span className="eyebrow hero-eyebrow">SHREE SUNDHA PLAST</span>
        <h1>Discover Amazing<br/><span className="hero-product-word">Products</span></h1>
        <p>Shop smart. Live better.</p>
        <div className="hero-actions"><a className="btn primary" href="#new-arrivals"><Sparkles size={18}/> New Arrivals</a>
          <Link className="btn secondary" to="/catalog">View Catalog <ArrowRight size={18}/></Link></div></div>
    </section>
    <ErrorBox>{settingsError}</ErrorBox>
    <section className="section"><div className="section-heading"><div><span className="eyebrow">Explore the shop</span><h2>Browse categories</h2></div>
      <Link className="subtle-link" to="/catalog">All products <ArrowRight size={16}/></Link></div>
      <CategorySearch value={categorySearch} onChange={setCategorySearch}/>
      {categories.loading ? <Loading/> : categories.error ? <ErrorBox>{categories.error}</ErrorBox> : categories.data?.length
        ? matchingCategories.length ? <div className="category-grid">{matchingCategories.map((c, i) => <CategoryTile key={c._id} category={c} index={i}/>)}</div>
          : <Empty title="No categories found">Try a different category name.</Empty>
        : categorySearch.trim() ? <Empty title="No categories found">Try a different category name.</Empty>
          : <Empty title="Categories are coming soon">Shop categories will appear here when they are added.</Empty>}
    </section>
    {featured.data?.items?.length > 0 && <section className="section"><div className="section-heading"><div><span className="eyebrow">Shop selections</span><h2>Featured products</h2></div></div><ProductGrid items={featured.data.items}/></section>}
    <section className="section" id="new-arrivals"><div className="section-heading"><div><span className="eyebrow">Recently added</span><h2>New arrivals</h2></div>
      <Link className="subtle-link" to="/catalog">View catalog <ArrowRight size={16}/></Link></div>
      {recent.loading ? <Loading/> : recent.error ? <ErrorBox>{recent.error}</ErrorBox> : recent.data?.items?.length
        ? <ProductGrid items={recent.data.items}/> : <Empty title="No products yet">New products will appear here when the shop adds them.</Empty>}
    </section>
    {settings && <div className="shop-info"><StoreIcon size={19}/><span>{settings.shopName}{settings.address ? ' · ' + settings.address : ''}</span>
      {settings.phone && <a href={'tel:' + settings.phone}>{settings.phone}</a>}</div>}
  </>;
}
export function Catalog() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('search') || '');
  const [categorySearch, setCategorySearch] = useState('');
  const category = params.get('category') || '', sort = params.get('sort') || 'newest', page = Number(params.get('page') || 1);
  const categories = useResource('/categories');
  const matchingCategories = filterCategories(categories.data || [], categorySearch);
  const products = useResource('/products', { search, category: category || undefined, sort, page });
  const update = (key, value) => { const next = new URLSearchParams(params); if (value) next.set(key, value); else next.delete(key);
    if (key !== 'page') next.delete('page'); setParams(next); };
  return <><div className="page-heading"><span className="eyebrow">Shop inventory</span><h1>Product catalog</h1><p>Find products and review minimum order quantities.</p></div>
    <div className="filter-bar">
      <div className="search-field"><Search size={18}/><DebouncedSearchInput aria-label="Search by product name" placeholder="Search by product name" value={search} onChange={value => { setSearch(value); if (page !== 1) update('page', ''); }}/></div>
      <select aria-label="Category" value={category} onChange={e => update('category', e.target.value)}><option value="">All categories</option>
        {categories.data?.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}</select>
      <select aria-label="Sort products" value={sort} onChange={e => update('sort', e.target.value)}><option value="newest">Newest first</option><option value="name">Name A–Z</option><option value="price-asc">Price low to high</option><option value="price-desc">Price high to low</option></select>
    </div>
    <CategorySearch value={categorySearch} onChange={setCategorySearch}/>
    {categorySearch.trim() && !categories.loading && !categories.error && (matchingCategories.length
      ? <div className="category-search-results">{matchingCategories.map((c, i) => <CategoryTile key={c._id} category={c} index={i}/>)}</div>
      : <Empty title="No categories found">Try a different category name.</Empty>)}
    {categories.error && <ErrorBox>{categories.error}</ErrorBox>}
    {products.loading ? <Loading/> : products.error ? <ErrorBox>{products.error}</ErrorBox> : products.data?.items?.length
      ? <><p className="muted">{products.data.total} products</p><ProductGrid items={products.data.items}/>
        <div className="pagination"><button className="btn secondary" disabled={page <= 1} onClick={() => update('page', page - 1)}>Previous</button>
          <span>Page {page} of {products.data.pages}</span><button className="btn secondary" disabled={page >= products.data.pages} onClick={() => update('page', page + 1)}>Next</button></div></>
      : <Empty title="No matching products">Try a different search or category.</Empty>}
  </>;
}
export function ProductDetails() {
  const { id } = useParams(), { data: p, loading, error } = useResource('/products/' + id);
  const [qty, setQty] = useState(null), [image, setImage] = useState(0);
  const touchStart = useRef(null);
  const { add } = useApp();
  if (loading) return <Loading/>;
  if (error || !p) return <ErrorBox>{error || 'Product not found.'}</ErrorBox>;
  const available = p.enabled && p.stock >= p.moq;
  const imageCount = Math.max(1, p.images?.length || 0), selectedImage = Math.min(image, imageCount - 1);
  const selectRelativeImage = delta => setImage(current => (Math.min(current, imageCount - 1) + delta + imageCount) % imageCount);
  return <><div className="breadcrumb"><Link to="/catalog">Catalog</Link><ChevronRight size={14}/>{p.name}</div>
    <div className="detail-grid"><div><div className="detail-image"
      onTouchStart={event => { const touch = event.touches[0]; touchStart.current = { x: touch.clientX, y: touch.clientY }; }}
      onTouchEnd={event => {
        if (!touchStart.current || imageCount < 2) return;
        const touch = event.changedTouches[0], dx = touch.clientX - touchStart.current.x, dy = touch.clientY - touchStart.current.y;
        touchStart.current = null;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) selectRelativeImage(dx < 0 ? 1 : -1);
      }}>
      {p.images?.[selectedImage]?.url ? <img src={p.images[selectedImage].url} alt={p.name}/> : <ProductImage product={p}/>}
      {imageCount > 1 && <><button className="gallery-arrow previous" type="button" aria-label="Previous product image" onClick={() => selectRelativeImage(-1)}><ArrowLeft size={21}/></button>
        <button className="gallery-arrow next" type="button" aria-label="Next product image" onClick={() => selectRelativeImage(1)}><ArrowRight size={21}/></button></>}
      <span className="gallery-count" aria-live="polite">{selectedImage + 1}/{imageCount}</span>
    </div>
      <div className="gallery">{p.images?.map((im, i) => <button className={i === selectedImage ? 'selected' : ''} key={im.publicId} onClick={() => setImage(i)} aria-label={'View image ' + (i + 1)} aria-current={i === selectedImage ? 'true' : undefined}><img src={im.url} alt=""/></button>)}</div></div>
      <div className="detail-copy"><span className="eyebrow">{p.category?.name}</span><h1>{p.name}</h1>
        <Badge tone={available ? 'green' : 'red'}>{available ? 'In stock' : 'Unavailable'}</Badge>
        <div className="detail-price">{money(p.pricePaise)} <small>/ {p.unit}</small></div><p>{p.description}</p>
        <div className="detail-facts"><span>Minimum order <b>{p.moq} {p.unit}</b></span><span>Available stock <b>{p.stock} {p.unit}</b></span></div>
        <div className="card-actions"><Quantity value={qty ?? p.moq} min={p.moq} max={p.stock} onChange={setQty}/>
          <button className="btn primary" disabled={!available} onClick={() => add(p, qty ?? p.moq)}><ShoppingCart size={18}/> Add to cart</button></div>
      </div></div></>;
}
