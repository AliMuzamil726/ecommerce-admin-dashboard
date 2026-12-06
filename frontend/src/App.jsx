import { useCallback, useEffect, useState } from 'react'

const api = async (url, opts = {}) => {
  const token = localStorage.getItem('token')
  const r = await fetch(url, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(opts.headers || {}),
    },
  })
  if (r.status === 401) {
    localStorage.removeItem('token')
    window.dispatchEvent(new Event('auth-expired'))
  }
  if (!r.ok) {
    const e = await r.json().catch(() => ({}))
    throw new Error(typeof e.detail === 'string' ? e.detail : 'Request failed')
  }
  return r.json()
}
const money = n => 'PKR ' + Number(n || 0).toLocaleString('en-PK')
const badge = s => ({
  Pending: 'bg-amber-100 text-amber-900 ring-1 ring-amber-300', Processing: 'bg-white text-neutral-900 ring-1 ring-neutral-900',
  Shipped: 'bg-neutral-900 text-white', Delivered: 'bg-lime-300 text-neutral-950', Cancelled: 'bg-red-100 text-red-800 ring-1 ring-red-200',
  Active: 'bg-lime-300 text-neutral-950', Inactive: 'bg-neutral-200 text-neutral-600'
}[s] || 'bg-neutral-100 text-neutral-700')
const inp = 'w-full border border-neutral-300 rounded-md px-3 py-2 text-sm bg-white placeholder:text-neutral-400'
const btn = 'bg-neutral-950 hover:bg-neutral-800 disabled:opacity-60 text-white text-sm font-semibold px-4 py-2 rounded-md'
const btn2 = 'border border-neutral-300 hover:border-neutral-950 disabled:opacity-50 text-sm font-medium px-3 py-1.5 rounded-md bg-white'
const PAGE_SIZE = 10
const emptyPage = { items: [], total: 0, page: 1, page_size: PAGE_SIZE }

function Icon({ d }) {
  return <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d={d} /></svg>
}
function Stat({ label, value, sub }) {
  return <div className="bg-white border border-neutral-200 rounded-lg p-5"><p className="text-[11px] font-bold uppercase tracking-[0.14em] text-neutral-500">{label}</p><p className="text-3xl font-extrabold tracking-tight mt-2">{value}</p>{sub && <p className="text-xs text-neutral-500 mt-1">{sub}</p>}</div>
}
function BarChart({ title, data, note }) {
  const max = Math.max(1, ...data.map(d => d.count))
  return <div className="bg-white border border-neutral-200 rounded-lg p-5">
    <div className="flex items-baseline justify-between gap-3"><h3 className="font-bold tracking-tight">{title}</h3>{note && <span className="text-[11px] uppercase tracking-wider text-neutral-400">{note}</span>}</div>
    {data.length === 0 ? <p className="text-sm text-neutral-500 mt-4">No data yet.</p> : <>
      <div className="flex items-end gap-2 h-36 mt-5 border-b-2 border-neutral-950 pb-0">
        {data.map(d => <div key={d.label} className="flex-1 min-w-0 flex flex-col items-center justify-end h-full" title={`${d.label}: ${d.count}`}>
          <span className="text-xs font-bold mb-1">{d.count}</span>
          <div className={`w-full max-w-10 rounded-t-sm ${d.count === max ? 'bg-lime-400' : 'bg-neutral-900'}`} style={{ height: `${Math.max(3, (d.count / max) * 78)}%` }} />
        </div>)}
      </div>
      <div className="flex gap-2 mt-2">{data.map(d => <span key={d.label} className="flex-1 min-w-0 text-center text-[11px] leading-tight text-neutral-500 truncate" title={d.label}>{d.label}</span>)}</div>
    </>}
  </div>
}
function StockIndicator({ stock }) {
  const level = stock === 0 ? 'Out of stock' : stock < 30 ? 'Low stock' : 'In stock'
  const dot = stock === 0 ? 'bg-red-500' : stock < 30 ? 'bg-amber-500' : 'bg-lime-500'
  return <div className="min-w-24">
    <span className="flex items-center gap-1.5 font-semibold"><span className={`w-2 h-2 rounded-full ${dot}`} />{stock}</span>
    <div className="bg-neutral-100 h-1.5 rounded-full mt-1.5 w-24"><div className={`h-1.5 rounded-full ${stock < 30 ? 'bg-amber-500' : 'bg-lime-500'}`} style={{ width: `${Math.min(100, stock)}%` }} /></div>
    <span className={`text-[11px] ${stock < 30 ? 'text-red-600 font-semibold' : 'text-neutral-500'}`}>{level}</span>
  </div>
}
function Modal({ title, onClose, children }) {
  return <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4"><div className="bg-white rounded-lg border-t-8 border-lime-400 w-full max-w-lg max-h-[90vh] overflow-auto p-6 shadow-2xl">
    <div className="flex justify-between items-center mb-4"><h3 className="font-extrabold text-lg tracking-tight">{title}</h3><button onClick={onClose} className="w-8 h-8 rounded-md bg-neutral-100 hover:bg-neutral-950 hover:text-white text-xl leading-none">&times;</button></div>{children}</div></div>
}
function Field({ label, children }) { return <label className="block mb-3"><span className="text-[11px] font-bold uppercase tracking-[0.12em] text-neutral-600 block mb-1.5">{label}</span>{children}</label> }
function EmptyRow({ colSpan, text }) {
  return <tr><td colSpan={colSpan} className="py-8 text-center text-sm text-neutral-500">{text}</td></tr>
}
function Pagination({ data, onPage }) {
  const pages = Math.max(1, Math.ceil(data.total / data.page_size))
  return <div className="flex items-center justify-between mt-4 text-sm">
    <span className="text-neutral-500">{data.total} record{data.total === 1 ? '' : 's'} · Page {data.page} of {pages}</span>
    <div className="flex gap-2">
      <button className={btn2} disabled={data.page <= 1} onClick={() => onPage(data.page - 1)}>Previous</button>
      <button className={btn2} disabled={data.page >= pages} onClick={() => onPage(data.page + 1)}>Next</button>
    </div></div>
}

function LoginPage({ onLogin }) {
  const [username, setUsername] = useState('admin')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async e => {
    e.preventDefault()
    if (!username.trim() || !password) { setError('Enter your username and password.'); return }
    setBusy(true); setError('')
    try {
      const r = await fetch('/api/auth/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      })
      const data = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(data.detail || 'Login failed')
      localStorage.setItem('token', data.access_token)
      onLogin(data.user)
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  return <div className="min-h-screen bg-white grid lg:grid-cols-[1.1fr_1fr]">
    <section className="bg-neutral-950 text-white p-8 lg:p-14 flex flex-col">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 bg-lime-400 text-neutral-950 rounded-md flex items-center justify-center font-black text-xl">S</div>
        <div><p className="font-extrabold text-lg leading-tight tracking-tight">ShopAdmin</p><p className="text-xs uppercase tracking-[0.18em] text-neutral-400">Ecommerce Dashboard</p></div>
      </div>
      <div className="my-auto py-14">
        <p className="text-lime-400 text-xs font-bold uppercase tracking-[0.22em] mb-4">Store operations</p>
        <h1 className="text-5xl lg:text-6xl font-black leading-[0.95] tracking-tight">Orders in.<br />Stock out.<br /><span className="text-lime-400">Numbers clear.</span></h1>
        <div className="grid grid-cols-3 gap-3 mt-10 max-w-md text-center">
          {[['Products', 'Catalogue & stock'], ['Orders', 'Status & totals'], ['Customers', 'Cities & contacts']].map(([a, b]) => (
            <div key={a} className="border border-neutral-800 rounded-md p-3"><p className="font-bold text-sm">{a}</p><p className="text-[11px] text-neutral-400 mt-1">{b}</p></div>))}
        </div>
      </div>
      <p className="text-xs text-neutral-500">Prices in PKR. Stock updates automatically when orders are placed or cancelled.</p>
    </section>
    <section className="flex items-center justify-center p-6 lg:p-14 bg-neutral-50">
      <form onSubmit={submit} className="w-full max-w-sm">
        <h2 className="text-3xl font-black tracking-tight">Sign in</h2>
        <p className="text-sm text-neutral-500 mt-2 mb-7">Use your admin account to manage the store.</p>
        {error && <div className="bg-red-50 border border-red-200 text-red-700 rounded-md p-3 mb-4 text-sm">{error}</div>}
        <Field label="Username"><input className={inp} value={username} onChange={e => setUsername(e.target.value)} autoComplete="username" required /></Field>
        <Field label="Password"><input className={inp} type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" required /></Field>
        <button className={btn + ' w-full py-3 mt-2'} disabled={busy}>{busy ? 'Signing in...' : 'Sign in to ShopAdmin'}</button>
        <p className="text-xs text-neutral-400 mt-5 border-t border-neutral-200 pt-4">Default login: admin / admin123 (change the JWT secret in .env for production).</p>
      </form>
    </section>
  </div>
}

export default function App() {
  const [user, setUser] = useState(null)
  const [authChecked, setAuthChecked] = useState(false)
  const [view, setView] = useState('dashboard')
  const [dash, setDash] = useState(null)
  const [products, setProducts] = useState(emptyPage)
  const [customers, setCustomers] = useState(emptyPage)
  const [orders, setOrders] = useState(emptyPage)
  const [allProducts, setAllProducts] = useState([])
  const [allCustomers, setAllCustomers] = useState([])
  const [productSearch, setProductSearch] = useState('')
  const [customerSearch, setCustomerSearch] = useState('')
  const [orderSearch, setOrderSearch] = useState('')
  const [productPage, setProductPage] = useState(1)
  const [customerPage, setCustomerPage] = useState(1)
  const [orderPage, setOrderPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState('')
  const [orderSort, setOrderSort] = useState('id')
  const [orderSortDir, setOrderSortDir] = useState('desc')
  const [error, setError] = useState('')
  const [toast, setToast] = useState(null)
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState(null)
  const [formError, setFormError] = useState('')
  const [orderForm, setOrderForm] = useState(null)
  const [orderError, setOrderError] = useState('')

  const showToast = (msg, type = 'success') => setToast({ msg, type })
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 3500)
    return () => clearTimeout(t)
  }, [toast])

  useEffect(() => {
    const onExpired = () => { setUser(null); setAuthChecked(true) }
    window.addEventListener('auth-expired', onExpired)
    if (localStorage.getItem('token')) {
      api('/api/auth/me').then(setUser).catch(() => setUser(null)).finally(() => setAuthChecked(true))
    } else setAuthChecked(true)
    return () => window.removeEventListener('auth-expired', onExpired)
  }, [])

  const load = useCallback(async () => {
    if (!user) return
    setLoading(true)
    try {
      const qs = (page, search, extra = '') =>
        `?page=${page}&page_size=${PAGE_SIZE}&search=${encodeURIComponent(search)}${extra}`
      const [d, p, c, o, ap, ac] = await Promise.all([
        api('/api/dashboard'),
        api('/api/products' + qs(productPage, productSearch)),
        api('/api/customers' + qs(customerPage, customerSearch)),
        api('/api/orders' + qs(orderPage, orderSearch,
          `${statusFilter ? '&status=' + encodeURIComponent(statusFilter) : ''}&sort_by=${orderSort}&sort_dir=${orderSortDir}`)),
        api('/api/products?page=1&page_size=100&sort_by=name&sort_dir=asc'),
        api('/api/customers?page=1&page_size=100&sort_by=name&sort_dir=asc'),
      ])
      setDash(d); setProducts(p); setCustomers(c); setOrders(o)
      setAllProducts(ap.items); setAllCustomers(ac.items); setError('')
    } catch (e) {
      if (localStorage.getItem('token')) setError('Cannot reach backend. Start the API on port 8000, then refresh. (' + e.message + ')')
    } finally { setLoading(false) }
  }, [user, productPage, customerPage, orderPage, productSearch, customerSearch,
      orderSearch, statusFilter, orderSort, orderSortDir])

  useEffect(() => {
    const t = setTimeout(load, 250) // small debounce for search typing
    return () => clearTimeout(t)
  }, [load])

  const logout = () => { localStorage.removeItem('token'); setUser(null) }

  const save = async e => {
    e.preventDefault()
    const { type, data } = form
    const payload = { ...data }
    if (type === 'products') {
      payload.price = Number(payload.price); payload.stock = Number(payload.stock)
      if (!payload.name.trim() || !payload.sku.trim()) { setFormError('Product name and SKU are required.'); return }
      if (Number.isNaN(payload.price) || payload.price < 0) { setFormError('Price must be 0 or more.'); return }
      if (!Number.isInteger(payload.stock) || payload.stock < 0) { setFormError('Stock must be a whole number, 0 or more.'); return }
    } else {
      if (!payload.name.trim() || !payload.city.trim()) { setFormError('Name and city are required.'); return }
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(payload.email || '')) { setFormError('Enter a valid email address.'); return }
    }
    try {
      await api(`/api/${type}` + (data.id ? '/' + data.id : ''),
        { method: data.id ? 'PUT' : 'POST', body: JSON.stringify(payload) })
      setForm(null); setFormError('')
      showToast(data.id ? 'Record updated.' : 'Record created.')
      load()
    } catch (err) { setFormError(err.message) }
  }
  const remove = async (type, id, label) => {
    if (!confirm(`Delete ${label}? This cannot be undone.`)) return
    try { await api(`/api/${type}/${id}`, { method: 'DELETE' }); showToast('Record deleted.'); load() }
    catch (err) { showToast(err.message, 'error') }
  }
  const setOrderStatus = async (id, status) => {
    try {
      await api(`/api/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) })
      showToast(`Order #${id} marked ${status}.`); load()
    } catch (err) { showToast(err.message, 'error'); load() }
  }
  const submitOrder = async e => {
    e.preventDefault()
    const items = orderForm.items.filter(i => i.product_id && Number(i.qty) > 0)
      .map(i => ({ product_id: Number(i.product_id), qty: Number(i.qty) }))
    if (!orderForm.customer_id) { setOrderError('Select a customer.'); return }
    if (!items.length) { setOrderError('Add at least one item with quantity 1 or more.'); return }
    try {
      await api('/api/orders', { method: 'POST', body: JSON.stringify({ customer_id: Number(orderForm.customer_id), items }) })
      setOrderForm(null); setOrderError(''); showToast('Order placed. Stock updated.'); load()
    } catch (err) { setOrderError(err.message) }
  }
  const exportCsv = async () => {
    try {
      const params = new URLSearchParams()
      if (orderSearch) params.set('search', orderSearch)
      if (statusFilter) params.set('status', statusFilter)
      const r = await fetch('/api/orders/export.csv?' + params, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
      })
      if (!r.ok) throw new Error('Export failed')
      const url = URL.createObjectURL(await r.blob())
      const a = document.createElement('a')
      a.href = url; a.download = 'orders.csv'; a.click()
      URL.revokeObjectURL(url)
      showToast('Orders CSV downloaded.')
    } catch (err) { showToast(err.message, 'error') }
  }

  if (!authChecked) return <div className="min-h-screen bg-neutral-50 flex items-center justify-center text-sm text-neutral-500">Loading...</div>
  if (!user) return <LoginPage onLogin={setUser} />

  const nav = [['dashboard', 'Dashboard', 'M3 12l9-9 9 9M5 10v10h5v-6h4v6h5V10'], ['products', 'Products', 'M20 7l-8-4-8 4v10l8 4 8-4V7zM4 7l8 4 8-4M12 11v10'],
               ['orders', 'Orders', 'M6 2h12v20l-3-2-3 2-3-2-3 2V2zM9 7h6M9 11h6'], ['customers', 'Customers', 'M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8zM22 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75']]
  const s = dash?.stats || {}
  const searchValue = { products: productSearch, customers: customerSearch, orders: orderSearch }[view] || ''
  const onSearch = v => {
    if (view === 'products') { setProductSearch(v); setProductPage(1) }
    if (view === 'customers') { setCustomerSearch(v); setCustomerPage(1) }
    if (view === 'orders') { setOrderSearch(v); setOrderPage(1) }
  }

  return <div className="flex min-h-screen bg-neutral-100">
    <aside className="w-64 shrink-0 bg-neutral-950 text-white p-5 hidden md:flex md:flex-col sticky top-0 h-screen">
      <div className="flex items-center gap-3 px-1"><div className="w-10 h-10 bg-lime-400 text-neutral-950 rounded-md flex items-center justify-center font-black text-lg">S</div>
        <div><p className="font-extrabold leading-tight tracking-tight">ShopAdmin</p><p className="text-[10px] uppercase tracking-[0.18em] text-neutral-400">Ecommerce</p></div></div>
      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-neutral-500 mt-10 mb-2 px-2">Manage</p>
      <nav className="space-y-1">{nav.map(([k, label, d]) => (
        <button key={k} onClick={() => setView(k)} className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm ${view === k ? 'bg-lime-400 text-neutral-950 font-bold' : 'text-neutral-300 hover:bg-neutral-800 hover:text-white font-medium'}`}><Icon d={d} />{label}</button>))}</nav>
      <div className="mt-10 bg-neutral-900 border border-neutral-800 rounded-md p-4">
        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-lime-400">Store note</p>
        <p className="text-xs text-neutral-400 mt-2 leading-relaxed">Prices in PKR. Stock updates automatically when orders are placed or cancelled.</p>
      </div>
      <div className="mt-auto pt-5 border-t border-neutral-800 flex items-center gap-3">
        <div className="w-9 h-9 rounded-full bg-white text-neutral-950 font-bold flex items-center justify-center uppercase">{user.username.slice(0, 1)}</div>
        <div className="min-w-0 flex-1"><p className="text-sm font-semibold truncate">{user.username}</p><p className="text-xs text-neutral-400 capitalize">{user.role}</p></div>
        <button className="text-xs font-semibold border border-neutral-700 hover:border-lime-400 hover:text-lime-400 rounded-md px-2.5 py-1.5" onClick={logout}>Log out</button>
      </div>
    </aside>

    <main className="flex-1 p-5 lg:p-8 max-w-[1400px] mx-auto w-full min-w-0">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div><p className="text-[11px] font-bold uppercase tracking-[0.2em] text-neutral-500">ShopAdmin / {view}</p>
          <h1 className="text-4xl font-black tracking-tight capitalize mt-1">{view === 'dashboard' ? 'Store overview' : view}</h1></div>
        <div className="flex gap-2 md:hidden flex-wrap">{nav.map(([k, label]) => <button key={k} onClick={() => setView(k)} className={btn2}>{label}</button>)}
          <button className={btn2} onClick={logout}>Log out</button></div>
        {view !== 'dashboard' && <input className={inp + ' max-w-xs'} placeholder={`Search ${view}...`} value={searchValue} onChange={e => onSearch(e.target.value)} />}
      </div>
      {error && <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-4 mb-6 text-sm">{error}</div>}
      {loading && <p className="text-sm text-neutral-500 mb-4">Loading...</p>}

      {view === 'dashboard' && (dash ? <>
        <section className="bg-neutral-950 text-white rounded-lg p-6 lg:p-8 mb-4 grid lg:grid-cols-[1fr_1.2fr] gap-8">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-lime-400">Total revenue</p>
            <p className="text-5xl lg:text-6xl font-black tracking-tight mt-3">{money(s.total_revenue)}</p>
            <p className="text-sm text-neutral-400 mt-2">Excluding cancelled orders</p>
            <div className="grid grid-cols-3 gap-3 mt-8">
              {[['Orders', s.total_orders, `${s.pending_orders} pending`], ['Products', s.total_products, `${s.low_stock} low on stock`], ['Customers', s.total_customers, 'registered']].map(([label, value, sub]) => (
                <div key={label} className="border-t-2 border-neutral-800 pt-3"><p className="text-2xl font-extrabold">{value}</p><p className="text-xs font-semibold mt-0.5">{label}</p><p className="text-[11px] text-neutral-400">{sub}</p></div>))}
            </div>
          </div>
          <div>
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="font-bold">Recent order totals</h3>
              <span className="text-[11px] uppercase tracking-wider text-neutral-400">PKR · latest {dash.recent_orders.length} orders</span>
            </div>
            {dash.recent_orders.length === 0 ? <p className="text-sm text-neutral-400 mt-6">No orders yet, so there are no order totals to chart.</p> : <>
              <div className="flex items-end gap-2 h-44 mt-5 border-b-2 border-lime-400">
                {[...dash.recent_orders].reverse().map(o => {
                  const maxTotal = Math.max(1, ...dash.recent_orders.map(x => Number(x.total || 0)))
                  return <div key={o.id} className="flex-1 min-w-0 flex flex-col items-center justify-end h-full" title={`Order #${o.id}: ${money(o.total)} (${o.status})`}>
                    <span className="text-[10px] font-bold text-lime-400 mb-1 truncate w-full text-center">{Number(o.total || 0).toLocaleString('en-PK')}</span>
                    <div className={`w-full max-w-12 rounded-t-sm ${o.status === 'Cancelled' ? 'bg-neutral-700' : 'bg-lime-400'}`} style={{ height: `${Math.max(3, (Number(o.total || 0) / maxTotal) * 76)}%` }} />
                  </div>
                })}
              </div>
              <div className="flex gap-2 mt-2">{[...dash.recent_orders].reverse().map(o => <span key={o.id} className="flex-1 min-w-0 text-center text-[11px] text-neutral-400 truncate">#{o.id}</span>)}</div>
              <p className="text-[11px] text-neutral-500 mt-3">Each bar is one recent order total, oldest to newest. Grey bars are cancelled orders.</p>
            </>}
          </div>
        </section>
        <div className="grid lg:grid-cols-2 gap-4 mb-4">
          <BarChart title="Orders by Status" note="Order count" data={dash.orders_by_status.map(d => ({ label: d.status, count: d.count }))} />
          <BarChart title="Products by Category" note="Product count" data={dash.products_by_category.map(d => ({ label: d.category, count: d.count }))} />
        </div>
        <div className="grid lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 bg-white border border-neutral-200 rounded-lg p-5 overflow-x-auto"><div className="flex items-center justify-between mb-2"><h3 className="font-bold tracking-tight">Recent Orders</h3><button className="text-xs font-bold underline underline-offset-4" onClick={() => setView('orders')}>View all orders</button></div>
            {dash.recent_orders.length === 0 ? <p className="text-sm text-neutral-500">No orders yet.</p> :
            <table className="w-full text-sm"><thead><tr className="text-left text-[11px] uppercase tracking-wider text-neutral-500 border-b-2 border-neutral-950"><th className="py-2">Order</th><th>Customer</th><th>Date</th><th className="text-right">Total</th><th className="pl-4">Status</th></tr></thead>
              <tbody>{dash.recent_orders.map(o => <tr key={o.id} className="border-b border-neutral-100 last:border-0 hover:bg-neutral-50"><td className="py-3 font-extrabold">#{o.id}</td><td className="font-medium">{o.customer_name}</td><td className="text-neutral-500">{o.created_at}</td><td className="text-right font-bold">{money(o.total)}</td>
                <td className="pl-4"><span className={`inline-block px-2.5 py-1 rounded-full text-[11px] font-bold ${badge(o.status)}`}>{o.status}</span></td></tr>)}</tbody></table>}</div>
          <div className="bg-white border border-neutral-200 rounded-lg p-5"><h3 className="font-bold tracking-tight mb-2">Top Selling Products</h3>
            {dash.top_products.length === 0 ? <p className="text-sm text-neutral-500">No sales yet.</p> :
            dash.top_products.map((p, i) => <div key={p.name} className="flex items-center gap-3 text-sm py-3 border-b border-neutral-100 last:border-0">
              <span className={`w-7 h-7 shrink-0 rounded-md flex items-center justify-center text-xs font-black ${i === 0 ? 'bg-lime-400 text-neutral-950' : 'bg-neutral-100'}`}>{i + 1}</span>
              <span className="flex-1 font-medium">{p.name}</span><span className="font-bold">{p.sold} sold</span></div>)}</div>
        </div></> : !loading && <p className="text-sm text-neutral-500">No dashboard data available.</p>)}

      {view === 'products' && <div className="bg-white border border-neutral-200 rounded-lg p-5">
        <div className="flex justify-between mb-4"><h3 className="font-bold tracking-tight">All Products ({products.total})</h3>
          <button className={btn} onClick={() => { setFormError(''); setForm({ type: 'products', data: { name: '', sku: '', category: 'Electronics', price: '', stock: '', status: 'Active' } }) }}>+ Add Product</button></div>
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-neutral-500 border-b"><th className="py-2">Product</th><th>SKU</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th><th className="text-right">Actions</th></tr></thead>
          <tbody>{products.items.length === 0 ? <EmptyRow colSpan={7} text={productSearch ? 'No products match your search.' : 'No products yet. Add your first product.'} /> :
            products.items.map(p => <tr key={p.id} className="border-b border-neutral-100 last:border-0 hover:bg-neutral-50"><td className="py-3"><span className="flex items-center gap-3"><span className="w-9 h-9 shrink-0 bg-neutral-950 text-lime-400 rounded-md flex items-center justify-center font-black uppercase">{p.name.slice(0, 1)}</span><span><span className="font-bold block">{p.name}</span><span className="text-xs text-neutral-500">{p.category}</span></span></span></td><td className="font-mono text-xs">{p.sku}</td><td>{p.category}</td><td className="font-bold">{money(p.price)}</td>
            <td><StockIndicator stock={p.stock} /></td><td><span className={`inline-block px-2.5 py-1 rounded-full text-[11px] font-bold ${badge(p.status)}`}>{p.status}</span></td>
            <td className="text-right whitespace-nowrap"><button className={btn2} onClick={() => { setFormError(''); setForm({ type: 'products', data: { ...p } }) }}>Edit</button>{' '}
              <button className={btn2 + ' text-red-600'} onClick={() => remove('products', p.id, `product "${p.name}"`)}>Delete</button></td></tr>)}</tbody></table></div>
        <Pagination data={products} onPage={setProductPage} /></div>}

      {view === 'customers' && <div className="bg-white border border-neutral-200 rounded-lg p-5">
        <div className="flex justify-between mb-4"><h3 className="font-bold tracking-tight">All Customers ({customers.total})</h3>
          <button className={btn} onClick={() => { setFormError(''); setForm({ type: 'customers', data: { name: '', email: '', phone: '', city: '' } }) }}>+ Add Customer</button></div>
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-neutral-500 border-b"><th className="py-2">Name</th><th>Email</th><th>Phone</th><th>City</th><th className="text-right">Actions</th></tr></thead>
          <tbody>{customers.items.length === 0 ? <EmptyRow colSpan={5} text={customerSearch ? 'No customers match your search.' : 'No customers yet. Add your first customer.'} /> :
            customers.items.map(c => <tr key={c.id} className="border-b border-neutral-100 last:border-0 hover:bg-neutral-50"><td className="py-3"><span className="flex items-center gap-3"><span className="w-9 h-9 shrink-0 bg-lime-300 text-neutral-950 rounded-full flex items-center justify-center text-xs font-black uppercase">{c.name.split(' ').map(x => x[0]).slice(0, 2).join('')}</span><span className="font-bold">{c.name}</span></span></td><td>{c.email}</td><td>{c.phone}</td><td>{c.city}</td>
            <td className="text-right whitespace-nowrap"><button className={btn2} onClick={() => { setFormError(''); setForm({ type: 'customers', data: { ...c } }) }}>Edit</button>{' '}
              <button className={btn2 + ' text-red-600'} onClick={() => remove('customers', c.id, `customer "${c.name}"`)}>Delete</button></td></tr>)}</tbody></table></div>
        <Pagination data={customers} onPage={setCustomerPage} /></div>}

      {view === 'orders' && <div className="bg-white border border-neutral-200 rounded-lg p-5">
        <div className="flex flex-wrap justify-between gap-3 mb-4"><h3 className="font-bold tracking-tight">Orders ({orders.total})</h3>
          <div className="flex flex-wrap gap-2">
            <select className={inp + ' w-40'} value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setOrderPage(1) }}>
              <option value="">All statuses</option>{['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'].map(x => <option key={x}>{x}</option>)}</select>
            <select className={inp + ' w-44'} value={`${orderSort}:${orderSortDir}`} onChange={e => { const [a, b] = e.target.value.split(':'); setOrderSort(a); setOrderSortDir(b); setOrderPage(1) }}>
              <option value="id:desc">Newest first</option><option value="id:asc">Oldest first</option>
              <option value="total:desc">Total: high to low</option><option value="total:asc">Total: low to high</option>
              <option value="created_at:desc">Date: newest</option><option value="customer_name:asc">Customer A-Z</option></select>
            <button className={btn2} onClick={exportCsv}>Export CSV</button>
            <button className={btn} onClick={() => { setOrderError(''); setOrderForm({ customer_id: allCustomers[0]?.id || '', items: [{ product_id: allProducts[0]?.id || '', qty: 1 }] }) }}>+ New Order</button></div></div>
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-neutral-500 border-b"><th className="py-2">Order</th><th>Customer</th><th>Items</th><th>Date</th><th>Total</th><th>Status</th><th className="text-right">Actions</th></tr></thead>
          <tbody>{orders.items.length === 0 ? <EmptyRow colSpan={7} text={orderSearch || statusFilter ? 'No orders match your search/filter.' : 'No orders yet. Create your first order.'} /> :
            orders.items.map(o => <tr key={o.id} className="border-b border-neutral-100 last:border-0 align-top hover:bg-neutral-50"><td className="py-2.5 font-medium">#{o.id}</td><td>{o.customer_name}<span className="block text-xs text-neutral-500">{o.city}</span></td>
            <td>{o.items.map(i => <span key={i.id} className="block">{i.product_name} x {i.qty}</span>)}</td><td>{o.created_at}</td><td className="font-medium">{money(o.total)}</td>
            <td><span className={`inline-block px-2.5 py-1 rounded-full text-[11px] font-bold ${badge(o.status)}`}>{o.status}</span></td>
            <td className="text-right whitespace-nowrap"><select className="border border-neutral-300 rounded-md px-2 py-1.5 text-sm bg-white font-medium" value={o.status} onChange={e => setOrderStatus(o.id, e.target.value)}>
              {['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'].map(x => <option key={x}>{x}</option>)}</select>{' '}
              <button className={btn2 + ' text-red-600'} onClick={() => remove('orders', o.id, `order #${o.id}`)}>Delete</button></td></tr>)}</tbody></table></div>
        <Pagination data={orders} onPage={setOrderPage} /></div>}

      {form && <Modal title={(form.data.id ? 'Edit ' : 'Add ') + (form.type === 'products' ? 'Product' : 'Customer')} onClose={() => setForm(null)}>
        <form onSubmit={save}>
          {formError && <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 mb-4 text-sm">{formError}</div>}
          {form.type === 'products' ? <>
            <Field label="Product name"><input required className={inp} value={form.data.name} onChange={e => setForm({ ...form, data: { ...form.data, name: e.target.value } })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="SKU"><input required className={inp} value={form.data.sku} onChange={e => setForm({ ...form, data: { ...form.data, sku: e.target.value } })} /></Field>
              <Field label="Category"><select className={inp} value={form.data.category} onChange={e => setForm({ ...form, data: { ...form.data, category: e.target.value } })}>
                {['Electronics', 'Clothing', 'Accessories', 'Shoes', 'Home', 'Beauty', 'Sports'].map(x => <option key={x}>{x}</option>)}</select></Field>
              <Field label="Price (PKR)"><input required type="number" min="0" step="any" className={inp} value={form.data.price} onChange={e => setForm({ ...form, data: { ...form.data, price: e.target.value } })} /></Field>
              <Field label="Stock"><input required type="number" min="0" step="1" className={inp} value={form.data.stock} onChange={e => setForm({ ...form, data: { ...form.data, stock: e.target.value } })} /></Field>
            </div>
            <Field label="Status"><select className={inp} value={form.data.status} onChange={e => setForm({ ...form, data: { ...form.data, status: e.target.value } })}><option>Active</option><option>Inactive</option></select></Field>
          </> : <>
            <Field label="Full name"><input required className={inp} value={form.data.name} onChange={e => setForm({ ...form, data: { ...form.data, name: e.target.value } })} /></Field>
            <Field label="Email"><input required type="email" className={inp} value={form.data.email} onChange={e => setForm({ ...form, data: { ...form.data, email: e.target.value } })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Phone"><input required className={inp} value={form.data.phone} onChange={e => setForm({ ...form, data: { ...form.data, phone: e.target.value } })} placeholder="0300-1234567" /></Field>
              <Field label="City"><input required className={inp} value={form.data.city} onChange={e => setForm({ ...form, data: { ...form.data, city: e.target.value } })} /></Field>
            </div></>}
          <div className="flex justify-end gap-2 mt-2"><button type="button" className={btn2} onClick={() => setForm(null)}>Cancel</button><button className={btn}>Save</button></div>
        </form></Modal>}

      {orderForm && <Modal title="Create Order" onClose={() => setOrderForm(null)}>
        <form onSubmit={submitOrder}>
          {orderError && <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 mb-4 text-sm">{orderError}</div>}
          {allCustomers.length === 0 || allProducts.length === 0
            ? <p className="text-sm text-neutral-500 mb-4">Add at least one customer and one product before creating an order.</p> : <>
          <Field label="Customer"><select required className={inp} value={orderForm.customer_id} onChange={e => setOrderForm({ ...orderForm, customer_id: e.target.value })}>
            {allCustomers.map(c => <option key={c.id} value={c.id}>{c.name} ({c.city})</option>)}</select></Field>
          {orderForm.items.map((it, idx) => <div key={idx} className="flex gap-2 mb-3">
            <select className={inp} value={it.product_id} onChange={e => { const items = [...orderForm.items]; items[idx].product_id = e.target.value; setOrderForm({ ...orderForm, items }) }}>
              {allProducts.map(p => <option key={p.id} value={p.id}>{p.name} - {money(p.price)} (stock {p.stock})</option>)}</select>
            <input type="number" min="1" step="1" className={inp + ' w-24'} value={it.qty} onChange={e => { const items = [...orderForm.items]; items[idx].qty = e.target.value; setOrderForm({ ...orderForm, items }) }} />
            <button type="button" className={btn2} onClick={() => setOrderForm({ ...orderForm, items: orderForm.items.filter((_, i) => i !== idx) })}>Remove</button></div>)}
          <button type="button" className={btn2} onClick={() => setOrderForm({ ...orderForm, items: [...orderForm.items, { product_id: allProducts[0]?.id || '', qty: 1 }] })}>+ Add item</button>
          <p className="text-sm text-neutral-600 mt-4">Total: <b>{money(orderForm.items.reduce((sum, i) => sum + (allProducts.find(p => p.id == i.product_id)?.price || 0) * Number(i.qty || 0), 0))}</b> — stock is reduced when the order is placed.</p></>}
          <div className="flex justify-end gap-2 mt-4"><button type="button" className={btn2} onClick={() => setOrderForm(null)}>Cancel</button>
            <button className={btn} disabled={allCustomers.length === 0 || allProducts.length === 0}>Place Order</button></div>
        </form></Modal>}

      {toast && <div className={`fixed bottom-5 right-5 z-50 rounded-md px-4 py-3 text-sm font-semibold shadow-2xl border-l-8 ${toast.type === 'error' ? 'bg-red-600 border-red-300 text-white' : 'bg-neutral-950 border-lime-400 text-white'}`}>{toast.msg}</div>}
    </main>
  </div>
}
