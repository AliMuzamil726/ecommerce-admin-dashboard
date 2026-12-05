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
  Pending: 'bg-amber-100 text-amber-800', Processing: 'bg-blue-100 text-blue-800', Shipped: 'bg-violet-100 text-violet-800',
  Delivered: 'bg-emerald-100 text-emerald-800', Cancelled: 'bg-red-100 text-red-800', Active: 'bg-emerald-100 text-emerald-800', Inactive: 'bg-slate-200 text-slate-700'
}[s] || 'bg-slate-100 text-slate-700')
const inp = 'w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white'
const btn = 'bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-medium px-4 py-2 rounded-lg'
const btn2 = 'border border-slate-300 hover:bg-slate-50 disabled:opacity-50 text-sm px-3 py-1.5 rounded-lg bg-white'
const PAGE_SIZE = 10
const emptyPage = { items: [], total: 0, page: 1, page_size: PAGE_SIZE }

function Icon({ d }) {
  return <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d={d} /></svg>
}
function Stat({ label, value, sub }) {
  return <div className="bg-white border border-slate-200 rounded-xl p-5"><p className="text-sm text-slate-500">{label}</p><p className="text-2xl font-bold mt-1">{value}</p>{sub && <p className="text-xs text-slate-500 mt-1">{sub}</p>}</div>
}
function BarChart({ title, data }) {
  const max = Math.max(1, ...data.map(d => d.count))
  return <div className="bg-white border border-slate-200 rounded-xl p-5"><h3 className="font-semibold mb-4">{title}</h3>
    {data.length === 0 ? <p className="text-sm text-slate-500">No data yet.</p> : data.map(d => (
      <div key={d.label} className="flex items-center gap-3 mb-3 text-sm"><span className="w-28 shrink-0 text-slate-600 truncate">{d.label}</span>
        <div className="flex-1 bg-slate-100 rounded h-5"><div className="bg-blue-600 h-5 rounded" style={{ width: `${(d.count / max) * 100}%` }} /></div>
        <span className="w-8 text-right font-medium">{d.count}</span></div>))}</div>
}
function Modal({ title, onClose, children }) {
  return <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4"><div className="bg-white rounded-xl w-full max-w-lg max-h-[90vh] overflow-auto p-6">
    <div className="flex justify-between items-center mb-4"><h3 className="font-semibold text-lg">{title}</h3><button onClick={onClose} className="text-slate-500 hover:text-slate-900 text-xl leading-none">&times;</button></div>{children}</div></div>
}
function Field({ label, children }) { return <label className="block mb-3"><span className="text-sm font-medium text-slate-700 block mb-1">{label}</span>{children}</label> }
function EmptyRow({ colSpan, text }) {
  return <tr><td colSpan={colSpan} className="py-8 text-center text-sm text-slate-500">{text}</td></tr>
}
function Pagination({ data, onPage }) {
  const pages = Math.max(1, Math.ceil(data.total / data.page_size))
  return <div className="flex items-center justify-between mt-4 text-sm">
    <span className="text-slate-500">{data.total} record{data.total === 1 ? '' : 's'} · Page {data.page} of {pages}</span>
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
  return <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
    <form onSubmit={submit} className="bg-white border border-slate-200 rounded-2xl p-8 w-full max-w-sm shadow-sm">
      <div className="flex items-center gap-2 mb-6">
        <div className="w-10 h-10 bg-blue-600 text-white rounded-lg flex items-center justify-center font-bold">E</div>
        <div><p className="font-bold leading-tight">ShopAdmin</p><p className="text-xs text-slate-500">Ecommerce Dashboard</p></div>
      </div>
      <h1 className="text-xl font-bold mb-1">Sign in</h1>
      <p className="text-sm text-slate-500 mb-5">Use your admin account to continue.</p>
      {error && <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 mb-4 text-sm">{error}</div>}
      <Field label="Username"><input className={inp} value={username} onChange={e => setUsername(e.target.value)} autoComplete="username" required /></Field>
      <Field label="Password"><input className={inp} type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" required /></Field>
      <button className={btn + ' w-full'} disabled={busy}>{busy ? 'Signing in...' : 'Sign in'}</button>
      <p className="text-xs text-slate-400 mt-4">Default login: admin / admin123 (change the JWT secret in .env for production).</p>
    </form></div>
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

  if (!authChecked) return <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">Loading...</div>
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

  return <div className="flex min-h-screen">
    <aside className="w-60 shrink-0 bg-white border-r border-slate-200 p-5 hidden md:flex md:flex-col">
      <div className="flex items-center gap-2 mb-1"><div className="w-9 h-9 bg-blue-600 text-white rounded-lg flex items-center justify-center font-bold">E</div>
        <div><p className="font-bold leading-tight">ShopAdmin</p><p className="text-xs text-slate-500">Ecommerce Dashboard</p></div></div>
      <nav className="mt-8 space-y-1">{nav.map(([k, label, d]) => (
        <button key={k} onClick={() => setView(k)} className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${view === k ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-50'}`}><Icon d={d} />{label}</button>))}</nav>
      <p className="text-xs text-slate-400 mt-10">Prices in PKR. Stock updates automatically when orders are placed or cancelled.</p>
      <div className="mt-auto pt-6 border-t border-slate-200">
        <p className="text-sm font-medium">{user.username}</p>
        <p className="text-xs text-slate-500 capitalize mb-3">{user.role}</p>
        <button className={btn2 + ' w-full'} onClick={logout}>Log out</button>
      </div>
    </aside>

    <main className="flex-1 p-6 max-w-7xl mx-auto w-full">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <h1 className="text-2xl font-bold capitalize">{view}</h1>
        <div className="flex gap-2 md:hidden flex-wrap">{nav.map(([k, label]) => <button key={k} onClick={() => setView(k)} className={btn2}>{label}</button>)}
          <button className={btn2} onClick={logout}>Log out</button></div>
        {view !== 'dashboard' && <input className={inp + ' max-w-xs'} placeholder="Search..." value={searchValue} onChange={e => onSearch(e.target.value)} />}
      </div>
      {error && <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 mb-6 text-sm">{error}</div>}
      {loading && <p className="text-sm text-slate-500 mb-4">Loading...</p>}

      {view === 'dashboard' && (dash ? <>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <Stat label="Total Revenue" value={money(s.total_revenue)} sub="Excluding cancelled orders" />
          <Stat label="Orders" value={s.total_orders} sub={`${s.pending_orders} pending`} />
          <Stat label="Products" value={s.total_products} sub={`${s.low_stock} low on stock`} />
          <Stat label="Customers" value={s.total_customers} />
        </div>
        <div className="grid lg:grid-cols-2 gap-4 mb-6">
          <BarChart title="Orders by Status" data={dash.orders_by_status.map(d => ({ label: d.status, count: d.count }))} />
          <BarChart title="Products by Category" data={dash.products_by_category.map(d => ({ label: d.category, count: d.count }))} />
        </div>
        <div className="grid lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5"><h3 className="font-semibold mb-3">Recent Orders</h3>
            {dash.recent_orders.length === 0 ? <p className="text-sm text-slate-500">No orders yet.</p> :
            <table className="w-full text-sm"><thead><tr className="text-left text-slate-500 border-b"><th className="py-2">Order</th><th>Customer</th><th>Date</th><th>Total</th><th>Status</th></tr></thead>
              <tbody>{dash.recent_orders.map(o => <tr key={o.id} className="border-b last:border-0"><td className="py-2.5 font-medium">#{o.id}</td><td>{o.customer_name}</td><td>{o.created_at}</td><td>{money(o.total)}</td>
                <td><span className={`px-2 py-0.5 rounded-full text-xs font-medium ${badge(o.status)}`}>{o.status}</span></td></tr>)}</tbody></table>}</div>
          <div className="bg-white border border-slate-200 rounded-xl p-5"><h3 className="font-semibold mb-3">Top Selling Products</h3>
            {dash.top_products.length === 0 ? <p className="text-sm text-slate-500">No sales yet.</p> :
            dash.top_products.map((p, i) => <div key={p.name} className="flex justify-between text-sm py-2 border-b last:border-0"><span>{i + 1}. {p.name}</span><span className="font-medium">{p.sold} sold</span></div>)}</div>
        </div></> : !loading && <p className="text-sm text-slate-500">No dashboard data available.</p>)}

      {view === 'products' && <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex justify-between mb-4"><h3 className="font-semibold">All Products ({products.total})</h3>
          <button className={btn} onClick={() => { setFormError(''); setForm({ type: 'products', data: { name: '', sku: '', category: 'Electronics', price: '', stock: '', status: 'Active' } }) }}>+ Add Product</button></div>
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-slate-500 border-b"><th className="py-2">Product</th><th>SKU</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th><th className="text-right">Actions</th></tr></thead>
          <tbody>{products.items.length === 0 ? <EmptyRow colSpan={7} text={productSearch ? 'No products match your search.' : 'No products yet. Add your first product.'} /> :
            products.items.map(p => <tr key={p.id} className="border-b last:border-0"><td className="py-2.5 font-medium">{p.name}</td><td>{p.sku}</td><td>{p.category}</td><td>{money(p.price)}</td>
            <td className={p.stock < 30 ? 'text-red-600 font-semibold' : ''}>{p.stock}</td><td><span className={`px-2 py-0.5 rounded-full text-xs font-medium ${badge(p.status)}`}>{p.status}</span></td>
            <td className="text-right whitespace-nowrap"><button className={btn2} onClick={() => { setFormError(''); setForm({ type: 'products', data: { ...p } }) }}>Edit</button>{' '}
              <button className={btn2 + ' text-red-600'} onClick={() => remove('products', p.id, `product "${p.name}"`)}>Delete</button></td></tr>)}</tbody></table></div>
        <Pagination data={products} onPage={setProductPage} /></div>}

      {view === 'customers' && <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex justify-between mb-4"><h3 className="font-semibold">All Customers ({customers.total})</h3>
          <button className={btn} onClick={() => { setFormError(''); setForm({ type: 'customers', data: { name: '', email: '', phone: '', city: '' } }) }}>+ Add Customer</button></div>
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-slate-500 border-b"><th className="py-2">Name</th><th>Email</th><th>Phone</th><th>City</th><th className="text-right">Actions</th></tr></thead>
          <tbody>{customers.items.length === 0 ? <EmptyRow colSpan={5} text={customerSearch ? 'No customers match your search.' : 'No customers yet. Add your first customer.'} /> :
            customers.items.map(c => <tr key={c.id} className="border-b last:border-0"><td className="py-2.5 font-medium">{c.name}</td><td>{c.email}</td><td>{c.phone}</td><td>{c.city}</td>
            <td className="text-right whitespace-nowrap"><button className={btn2} onClick={() => { setFormError(''); setForm({ type: 'customers', data: { ...c } }) }}>Edit</button>{' '}
              <button className={btn2 + ' text-red-600'} onClick={() => remove('customers', c.id, `customer "${c.name}"`)}>Delete</button></td></tr>)}</tbody></table></div>
        <Pagination data={customers} onPage={setCustomerPage} /></div>}

      {view === 'orders' && <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap justify-between gap-3 mb-4"><h3 className="font-semibold">Orders ({orders.total})</h3>
          <div className="flex flex-wrap gap-2">
            <select className={inp + ' w-40'} value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setOrderPage(1) }}>
              <option value="">All statuses</option>{['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'].map(x => <option key={x}>{x}</option>)}</select>
            <select className={inp + ' w-44'} value={`${orderSort}:${orderSortDir}`} onChange={e => { const [a, b] = e.target.value.split(':'); setOrderSort(a); setOrderSortDir(b); setOrderPage(1) }}>
              <option value="id:desc">Newest first</option><option value="id:asc">Oldest first</option>
              <option value="total:desc">Total: high to low</option><option value="total:asc">Total: low to high</option>
              <option value="created_at:desc">Date: newest</option><option value="customer_name:asc">Customer A-Z</option></select>
            <button className={btn2} onClick={exportCsv}>Export CSV</button>
            <button className={btn} onClick={() => { setOrderError(''); setOrderForm({ customer_id: allCustomers[0]?.id || '', items: [{ product_id: allProducts[0]?.id || '', qty: 1 }] }) }}>+ New Order</button></div></div>
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-slate-500 border-b"><th className="py-2">Order</th><th>Customer</th><th>Items</th><th>Date</th><th>Total</th><th>Status</th><th className="text-right">Actions</th></tr></thead>
          <tbody>{orders.items.length === 0 ? <EmptyRow colSpan={7} text={orderSearch || statusFilter ? 'No orders match your search/filter.' : 'No orders yet. Create your first order.'} /> :
            orders.items.map(o => <tr key={o.id} className="border-b last:border-0 align-top"><td className="py-2.5 font-medium">#{o.id}</td><td>{o.customer_name}<span className="block text-xs text-slate-500">{o.city}</span></td>
            <td>{o.items.map(i => <span key={i.id} className="block">{i.product_name} x {i.qty}</span>)}</td><td>{o.created_at}</td><td className="font-medium">{money(o.total)}</td>
            <td><span className={`px-2 py-0.5 rounded-full text-xs font-medium ${badge(o.status)}`}>{o.status}</span></td>
            <td className="text-right whitespace-nowrap"><select className="border border-slate-300 rounded-lg px-2 py-1.5 text-sm bg-white" value={o.status} onChange={e => setOrderStatus(o.id, e.target.value)}>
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
            ? <p className="text-sm text-slate-500 mb-4">Add at least one customer and one product before creating an order.</p> : <>
          <Field label="Customer"><select required className={inp} value={orderForm.customer_id} onChange={e => setOrderForm({ ...orderForm, customer_id: e.target.value })}>
            {allCustomers.map(c => <option key={c.id} value={c.id}>{c.name} ({c.city})</option>)}</select></Field>
          {orderForm.items.map((it, idx) => <div key={idx} className="flex gap-2 mb-3">
            <select className={inp} value={it.product_id} onChange={e => { const items = [...orderForm.items]; items[idx].product_id = e.target.value; setOrderForm({ ...orderForm, items }) }}>
              {allProducts.map(p => <option key={p.id} value={p.id}>{p.name} - {money(p.price)} (stock {p.stock})</option>)}</select>
            <input type="number" min="1" step="1" className={inp + ' w-24'} value={it.qty} onChange={e => { const items = [...orderForm.items]; items[idx].qty = e.target.value; setOrderForm({ ...orderForm, items }) }} />
            <button type="button" className={btn2} onClick={() => setOrderForm({ ...orderForm, items: orderForm.items.filter((_, i) => i !== idx) })}>Remove</button></div>)}
          <button type="button" className={btn2} onClick={() => setOrderForm({ ...orderForm, items: [...orderForm.items, { product_id: allProducts[0]?.id || '', qty: 1 }] })}>+ Add item</button>
          <p className="text-sm text-slate-600 mt-4">Total: <b>{money(orderForm.items.reduce((sum, i) => sum + (allProducts.find(p => p.id == i.product_id)?.price || 0) * Number(i.qty || 0), 0))}</b> — stock is reduced when the order is placed.</p></>}
          <div className="flex justify-end gap-2 mt-4"><button type="button" className={btn2} onClick={() => setOrderForm(null)}>Cancel</button>
            <button className={btn} disabled={allCustomers.length === 0 || allProducts.length === 0}>Place Order</button></div>
        </form></Modal>}

      {toast && <div className={`fixed bottom-5 right-5 z-50 rounded-xl px-4 py-3 text-sm shadow-lg border ${toast.type === 'error' ? 'bg-red-50 border-red-200 text-red-700' : 'bg-emerald-50 border-emerald-200 text-emerald-800'}`}>{toast.msg}</div>}
    </main>
  </div>
}
