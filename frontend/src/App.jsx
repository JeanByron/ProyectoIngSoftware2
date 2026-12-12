import { useEffect, useRef, useState } from 'react'

// El navegador llama a /api/v1 y Vite lo reenvía al API Gateway (ver vite.config.js)
const API = '/api/v1'
const GESTION = ['GERENTE', 'JEFE_COMPRAS', 'AUX_COMPRAS', 'JEFE_BODEGA', 'AUDITOR']
const VISTAS = [
  { id: 'productos', nombre: 'Productos' },
  { id: 'existencias', nombre: 'Existencias' },
  { id: 'despacho', nombre: 'Despachar venta', roles: ['JEFE_BODEGA', 'BODEGUERO'] },
  { id: 'compras', nombre: 'Órdenes de compra', roles: GESTION },
  { id: 'tablero', nombre: 'Tablero', roles: GESTION },
]

const pesos = (n) =>
  n == null ? '—' : new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)
const numero = (n) => (n == null ? '—' : Number(n).toLocaleString('es-CO'))

async function api(ruta, token, opciones = {}) {
  const headers = { 'Content-Type': 'application/json', ...(opciones.headers || {}) }
  if (token) headers.Authorization = `Bearer ${token}`
  const r = await fetch(API + ruta, { ...opciones, headers })
  const datos = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(datos.message || `Error ${r.status}`)
  return datos
}

function Tabla({ columnas, filas }) {
  if (!filas) return null
  if (filas.length === 0) return <p className="vacio">Sin resultados.</p>
  return (
    <table>
      <thead>
        <tr>{columnas.map(([titulo]) => <th key={titulo}>{titulo}</th>)}</tr>
      </thead>
      <tbody>
        {filas.map((fila, i) => (
          <tr key={i}>{columnas.map(([titulo, valor]) => <td key={titulo}>{valor(fila) ?? '—'}</td>)}</tr>
        ))}
      </tbody>
    </table>
  )
}

function SelectorBodega({ bodegas, valor, cambiar }) {
  return (
    <select value={valor} onChange={(e) => cambiar(e.target.value)}>
      {bodegas.map((b) => <option key={b.id} value={b.id}>{b.id} – {b.name}</option>)}
    </select>
  )
}

function Login({ alEntrar, avisar }) {
  const [usuario, setUsuario] = useState('')
  const [clave, setClave] = useState('')

  async function entrar(e) {
    e.preventDefault()
    try {
      const d = await api('/auth/login', null, {
        method: 'POST',
        body: JSON.stringify({ username: usuario.trim(), password: clave }),
      })
      alEntrar({ token: d.accessToken, user: d.user })
    } catch (err) {
      avisar(err.message, 'error')
    }
  }

  return (
    <section className="caja login">
      <h2>Iniciar sesión</h2>
      <form onSubmit={entrar}>
        <label>Usuario <input value={usuario} onChange={(e) => setUsuario(e.target.value)} required autoComplete="username" /></label>
        <label>Contraseña <input type="password" value={clave} onChange={(e) => setClave(e.target.value)} required autoComplete="current-password" /></label>
        <button>Entrar</button>
      </form>
    </section>
  )
}

function Productos({ llamar, avisar }) {
  const [q, setQ] = useState('')
  const [filas, setFilas] = useState(null)

  async function buscar(e) {
    e?.preventDefault()
    try {
      const d = await llamar('/products?size=100' + (q ? `&q=${encodeURIComponent(q)}` : ''))
      setFilas(d.items)
    } catch (err) {
      avisar(err.message, 'error')
    }
  }

  useEffect(() => { buscar() }, [])

  return (
    <section className="caja">
      <h2>Catálogo de productos</h2>
      <form className="fila" onSubmit={buscar}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre (ej. urea)" />
        <button>Buscar</button>
      </form>
      <Tabla filas={filas} columnas={[
        ['Código', (p) => p.code],
        ['Nombre', (p) => p.name],
        ['Tipo', (p) => p.type],
        ['Unidad', (p) => p.unit],
        ['Precio ref.', (p) => pesos(p.referencePrice)],
      ]} />
    </section>
  )
}

function Existencias({ llamar, avisar, bodegas, propias }) {
  const [bodega, setBodega] = useState('')
  const [filas, setFilas] = useState(null)
  const elegida = bodega || propias[0]?.id || ''

  useEffect(() => {
    if (!elegida) return
    llamar(`/stock?size=100&warehouseId=${encodeURIComponent(elegida)}`)
      .then((d) => setFilas(d.items))
      .catch((err) => { setFilas(null); avisar(err.message, 'error') })
  }, [elegida])

  return (
    <section className="caja">
      <h2>Existencias por bodega</h2>
      <div className="fila"><SelectorBodega bodegas={bodegas} valor={elegida} cambiar={setBodega} /></div>
      <Tabla filas={filas} columnas={[
        ['Producto', (s) => s.product.name],
        ['Lote', (s) => s.lotNumber],
        ['Vence', (s) => s.expiryDate],
        ['Cantidad', (s) => `${numero(s.quantity)} ${s.product.unit}`],
      ]} />
    </section>
  )
}

function Despacho({ llamar, avisar, productos, propias }) {
  const [producto, setProducto] = useState('')
  const [bodega, setBodega] = useState('')
  const [cantidad, setCantidad] = useState(10)
  const [sugerencia, setSugerencia] = useState(null)
  const p = producto || productos[0]?.id || ''
  const b = bodega || propias[0]?.id || ''

  async function sugerir() {
    try {
      setSugerencia(await llamar(
        `/fefo-suggestion?productId=${encodeURIComponent(p)}&warehouseId=${encodeURIComponent(b)}&quantity=${cantidad}`))
    } catch (err) {
      setSugerencia(null)
      avisar(err.message, 'error')
    }
  }

  async function confirmar() {
    try {
      const r = await llamar('/movements', {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify({
          type: 'SALIDA', productId: sugerencia.productId, warehouseId: sugerencia.warehouseId,
          quantity: sugerencia.requested, reason: 'VENTA',
        }),
      })
      const lotes = Array.isArray(r) ? r.length : 1
      avisar(`Salida registrada en ${lotes} lote(s). Revisa Existencias: el saldo ya bajó.`)
      setSugerencia(null)
    } catch (err) {
      avisar(err.message, 'error')
    }
  }

  const reiniciar = (cambiar) => (valor) => { cambiar(valor); setSugerencia(null) }

  return (
    <section className="caja">
      <h2>Despachar venta (FEFO)</h2>
      <p className="ayuda">El sistema sugiere sacar primero los lotes que vencen antes.</p>
      <div className="fila">
        <select value={p} onChange={(e) => reiniciar(setProducto)(e.target.value)}>
          {productos.map((x) => <option key={x.id} value={x.id}>{x.code} – {x.name}</option>)}
        </select>
        <SelectorBodega bodegas={propias} valor={b} cambiar={reiniciar(setBodega)} />
        <input type="number" min="1" value={cantidad} onChange={(e) => reiniciar(setCantidad)(e.target.value)} />
        <button onClick={sugerir}>Ver sugerencia</button>
      </div>
      {sugerencia && (
        <>
          <Tabla filas={sugerencia.allocations} columnas={[
            ['Lote', (a) => a.lotNumber],
            ['Vence', (a) => a.expiryDate],
            ['Cantidad a sacar', (a) => numero(a.quantity)],
          ]} />
          <button className="confirmar" onClick={confirmar}>Confirmar salida</button>
        </>
      )}
    </section>
  )
}

function Compras({ llamar, avisar }) {
  const [filas, setFilas] = useState(null)

  useEffect(() => {
    llamar('/purchase-orders?size=100').then((d) => setFilas(d.items)).catch((err) => avisar(err.message, 'error'))
  }, [])

  return (
    <section className="caja">
      <h2>Órdenes de compra</h2>
      <Tabla filas={filas} columnas={[
        ['Número', (o) => o.number],
        ['Proveedor', (o) => o.supplierName],
        ['Bodega destino', (o) => o.destinationWarehouseId],
        ['Estado', (o) => o.status],
        ['Total', (o) => pesos(o.total)],
        ['Entrega', (o) => (o.expectedDeliveryDate || '').slice(0, 10)],
      ]} />
    </section>
  )
}

function Tablero({ llamar, avisar }) {
  const [d, setD] = useState(null)

  useEffect(() => {
    llamar('/dashboard').then(setD).catch((err) => avisar(err.message, 'error'))
  }, [])

  const tarjetas = d ? [
    ['Lotes en seguimiento', d.lotsTracked],
    ['Productos agotados', d.stockOutCount],
    ...(d.unitsByWarehouse || []).map((w) => [`Unidades en ${w.warehouseId}`, w.units]),
  ] : []

  return (
    <section className="caja">
      <h2>Tablero</h2>
      <div className="tarjetas">
        {tarjetas.map(([titulo, valor]) => (
          <div key={titulo} className="tarjeta"><span>{titulo}</span><strong>{numero(valor)}</strong></div>
        ))}
      </div>
      {d?.freshness?.generatedAt && (
        <p className="ayuda">
          Datos generados: {new Date(d.freshness.generatedAt).toLocaleString('es-CO')} (Reportes se sincroniza cada 5 minutos)
        </p>
      )}
    </section>
  )
}

export default function App() {
  const [sesion, setSesion] = useState(null)
  const [vista, setVista] = useState(null)
  const [aviso, setAviso] = useState(null)
  const [bodegas, setBodegas] = useState([])
  const [productos, setProductos] = useState([])
  const temporizador = useRef(null)

  function avisar(texto, tipo = 'ok') {
    setAviso({ texto, tipo })
    clearTimeout(temporizador.current)
    temporizador.current = setTimeout(() => setAviso(null), 4500)
  }

  const llamar = (ruta, opciones) => api(ruta, sesion?.token, opciones)

  useEffect(() => {
    if (!sesion) return
    llamar('/warehouses').then(setBodegas).catch((err) => avisar(err.message, 'error'))
    llamar('/products?size=100').then((d) => setProductos(d.items)).catch((err) => avisar(err.message, 'error'))
  }, [sesion])

  async function salir() {
    try { await llamar('/auth/logout', { method: 'POST' }) } catch { /* el token se descarta igual */ }
    setSesion(null)
    setVista(null)
    setBodegas([])
    setProductos([])
  }

  const user = sesion?.user
  const ids = user?.warehouseIds || []
  const propias = ids.length ? bodegas.filter((b) => ids.includes(b.id)) : bodegas
  const visibles = VISTAS.filter((v) => !v.roles || v.roles.includes(user?.role))
  const actual = vista || visibles[0]?.id
  const comunes = { llamar, avisar, bodegas, propias, productos }

  return (
    <>
      <header>
        <h1>AgroInsumos Cafeteros – Inventarios</h1>
        {user && (
          <>
            <span>{user.fullName} · {user.role} · {ids.length ? `Bodega ${ids.join(', ')}` : 'Todas las bodegas'}</span>
            <button className="claro" onClick={salir}>Cerrar sesión</button>
          </>
        )}
      </header>

      {!sesion ? (
        <Login alEntrar={setSesion} avisar={avisar} />
      ) : (
        <main>
          <nav>
            {visibles.map((v) => (
              <button key={v.id} className={v.id === actual ? 'activa' : ''} onClick={() => setVista(v.id)}>{v.nombre}</button>
            ))}
          </nav>
          {actual === 'productos' && <Productos {...comunes} />}
          {actual === 'existencias' && <Existencias {...comunes} />}
          {actual === 'despacho' && <Despacho {...comunes} />}
          {actual === 'compras' && <Compras {...comunes} />}
          {actual === 'tablero' && <Tablero {...comunes} />}
        </main>
      )}

      {aviso && <div className={`aviso ${aviso.tipo}`}>{aviso.texto}</div>}
    </>
  )
}