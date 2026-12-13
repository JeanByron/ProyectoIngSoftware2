import { useEffect, useRef, useState } from 'react'
import { Estado, Grano, Icono, Paisaje, RamaCafe } from './diseno.jsx'

// El navegador llama a /api/v1 y Vite lo reenvía al API Gateway (ver vite.config.js)
const API = '/api/v1'
const GESTION = ['GERENTE', 'JEFE_COMPRAS', 'AUX_COMPRAS', 'JEFE_BODEGA', 'AUDITOR']
const ALERTAS = ['GERENTE', 'JEFE_COMPRAS', 'JEFE_BODEGA', 'BODEGUERO']
const VISTAS = [
  { id: 'inicio', nombre: 'Inicio', icono: 'inicio' },
  { id: 'productos', nombre: 'Productos', icono: 'productos' },
  { id: 'existencias', nombre: 'Existencias', icono: 'existencias' },
  { id: 'despacho', nombre: 'Despachar venta', icono: 'despacho', roles: ['JEFE_BODEGA', 'BODEGUERO'] },
  { id: 'traslados', nombre: 'Traslados', icono: 'traslados', roles: ['GERENTE', 'JEFE_BODEGA', 'BODEGUERO', 'VENDEDOR', 'AUDITOR'] },
  { id: 'devoluciones', nombre: 'Devoluciones de clientes', icono: 'devoluciones', roles: ['GERENTE', 'JEFE_BODEGA', 'BODEGUERO', 'AUDITOR'] },
  { id: 'devprov', nombre: 'Devoluciones a proveedor', icono: 'devoluciones', roles: ['GERENTE', 'JEFE_COMPRAS', 'AUX_COMPRAS', 'JEFE_BODEGA', 'AUDITOR'] },
  { id: 'alertas', nombre: 'Alertas', icono: 'alertas', roles: ALERTAS },
  { id: 'trazabilidad', nombre: 'Trazabilidad de lote', icono: 'trazabilidad', roles: ['GERENTE', 'JEFE_COMPRAS', 'JEFE_BODEGA', 'AUDITOR'] },
  { id: 'compras', nombre: 'Órdenes de compra', icono: 'compras', roles: GESTION },
  { id: 'proveedores', nombre: 'Proveedores', icono: 'proveedores', roles: ['GERENTE', 'JEFE_COMPRAS', 'AUX_COMPRAS', 'AUDITOR'] },
  { id: 'usuarios', nombre: 'Usuarios', icono: 'usuarios', roles: ['ADMIN'] },
  { id: 'reportes', nombre: 'Reportes', icono: 'reportes', roles: ['GERENTE', 'JEFE_COMPRAS', 'AUX_COMPRAS', 'JEFE_BODEGA', 'AUDITOR'] },
  { id: 'tablero', nombre: 'Tablero', icono: 'tablero', roles: GESTION },
]
const ROLES = {
  ADMIN: 'Administrador', GERENTE: 'Gerente', JEFE_COMPRAS: 'Jefe de compras', AUX_COMPRAS: 'Auxiliar de compras',
  JEFE_BODEGA: 'Jefe de bodega', BODEGUERO: 'Bodeguero', VENDEDOR: 'Vendedor', AUDITOR: 'Auditor',
}

const pesos = (n) =>
  n == null ? '—' : new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n)
const numero = (n) => (n == null ? '—' : Number(n).toLocaleString('es-CO'))

async function api(ruta, token, opciones = {}) {
  const archivo = opciones.body instanceof FormData
  const headers = { ...(archivo ? {} : { 'Content-Type': 'application/json' }), ...(opciones.headers || {}) }
  if (token) headers.Authorization = `Bearer ${token}`
  const r = await fetch(API + ruta, { ...opciones, headers })
  const datos = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(datos.message || `Error ${r.status}`)
  return datos
}

function Tabla({ columnas, filas }) {
  if (!filas) return null
  if (filas.length === 0) return <p className="vacio">No hay registros para mostrar.</p>
  return (
    <div className="tabla">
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
    </div>
  )
}

function SelectorBodega({ bodegas, valor, cambiar }) {
  return (
    <select value={valor} onChange={(e) => cambiar(e.target.value)}>
      {bodegas.map((b) => <option key={b.id} value={b.id}>{b.id} – {b.name}</option>)}
    </select>
  )
}

function Recuperar({ avisar, volver }) {
  const [paso, setPaso] = useState('correo')
  const [correo, setCorreo] = useState('')
  const [token, setToken] = useState('')
  const [nueva, setNueva] = useState('')

  async function pedir(e) {
    e.preventDefault()
    try {
      await api('/auth/password/forgot', null, { method: 'POST', body: JSON.stringify({ email: correo.trim() }) })
      avisar('Si el correo está registrado, se generó un código de recuperación.')
      setPaso('codigo')
    } catch (err) { avisar(err.message, 'error') }
  }

  async function cambiar(e) {
    e.preventDefault()
    try {
      await api('/auth/password/reset', null, { method: 'POST', body: JSON.stringify({ token: token.trim(), newPassword: nueva }) })
      avisar('Contraseña actualizada. Ya puedes iniciar sesión.')
      volver()
    } catch (err) { avisar(err.message, 'error') }
  }

  return paso === 'correo' ? (
    <form onSubmit={pedir}>
      <h2>Recuperar contraseña</h2>
      <p className="ayuda">Escribe el correo de tu usuario y te generamos un código de recuperación.</p>
      <label>Correo <input type="email" value={correo} onChange={(e) => setCorreo(e.target.value)} required /></label>
      <button className="primario">Generar código</button>
      <button type="button" className="enlace" onClick={volver}>Volver a iniciar sesión</button>
    </form>
  ) : (
    <form onSubmit={cambiar}>
      <h2>Nueva contraseña</h2>
      <p className="ayuda">Pega el código de recuperación (vence en 30 minutos) y elige una contraseña de al menos 8 caracteres.</p>
      <label>Código <input value={token} onChange={(e) => setToken(e.target.value)} required /></label>
      <label>Nueva contraseña <input type="password" minLength={8} value={nueva} onChange={(e) => setNueva(e.target.value)} required autoComplete="new-password" /></label>
      <button className="primario">Cambiar contraseña</button>
      <button type="button" className="enlace" onClick={volver}>Volver a iniciar sesión</button>
    </form>
  )
}

function Login({ alEntrar, avisar }) {
  const [usuario, setUsuario] = useState('')
  const [clave, setClave] = useState('')
  const [recuperando, setRecuperando] = useState(false)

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

  const demo = [['gerente', 'Gerente'], ['jefe.bodega', 'Jefe de bodega'], ['bodeguero.anserma', 'Bodeguero'],
    ['vendedor.manizales', 'Vendedor'], ['jefe.compras', 'Jefe de compras'], ['admin', 'Administrador']]

  return (
    <div className="ingreso">
      <section className="ingreso-paisaje">
        <div className="marca marca-clara"><Grano tam={40} /><div><strong>AgroInsumos</strong><span>Cafeteros Ltda.</span></div></div>
        <h1>El inventario de las cinco bodegas, en una sola vista.</h1>
        <p>Chinchiná, Manizales, Santa Rosa de Cabal, Anserma y Riosucio.</p>
        <RamaCafe className="ingreso-rama" />
        <Paisaje className="ingreso-montes" />
      </section>
      <section className="ingreso-form">
        {recuperando ? <Recuperar avisar={avisar} volver={() => setRecuperando(false)} /> : (
        <form onSubmit={entrar}>
          <h2>Iniciar sesión</h2>
          <p className="ayuda">Entra con tu usuario de AgroInsumos.</p>
          <label>Usuario <input value={usuario} onChange={(e) => setUsuario(e.target.value)} required autoComplete="username" /></label>
          <label>Contraseña <input type="password" value={clave} onChange={(e) => setClave(e.target.value)} required autoComplete="current-password" /></label>
          <button className="primario">Entrar</button>
          <button type="button" className="enlace" onClick={() => setRecuperando(true)}>¿Olvidaste tu contraseña?</button>
          <div className="demo">
            <p className="ayuda">Usuarios de prueba para la demostración:</p>
            <div className="chips">
              {demo.map(([u, t]) => (
                <button type="button" key={u} className="chip" onClick={() => { setUsuario(u); setClave('Clave*2026') }}>{t}</button>
              ))}
            </div>
          </div>
        </form>
        )}
      </section>
    </div>
  )
}

const TIPOS = ['FERTILIZANTE', 'AGROQUIMICO', 'SEMILLA', 'HERRAMIENTA', 'REPUESTO']
const UNIDADES = ['BULTO', 'LITRO', 'KILO', 'UNIDAD']

function Productos({ llamar, avisar, rol }) {
  const [q, setQ] = useState('')
  const [filas, setFilas] = useState(null)
  const [edicion, setEdicion] = useState(null)
  const editor = ['ADMIN', 'JEFE_COMPRAS'].includes(rol)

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

  async function guardar(e) {
    e.preventDefault()
    try {
      const { id, active, createdAt, updatedAt, ...datos } = edicion
      await llamar(`/products/${encodeURIComponent(id)}`, { method: 'PUT',
        body: JSON.stringify({ ...datos, referencePrice: Number(datos.referencePrice) }) })
      avisar(`Producto ${datos.code} actualizado.`)
      setEdicion(null)
      buscar()
    } catch (err) { avisar(err.message, 'error') }
  }

  async function darDeBaja(p) {
    if (!window.confirm(`¿Dar de baja ${p.name}? Dejará de ofrecerse, pero se conserva su historial.`)) return
    try {
      await llamar(`/products/${encodeURIComponent(p.id)}`, { method: 'DELETE' })
      avisar(`${p.name} quedó dado de baja.`)
      buscar()
    } catch (err) { avisar(err.message, 'error') }
  }

  const campo = (k) => (e) => setEdicion({ ...edicion, [k]: e.target.value })

  return (
    <section className="caja">
      <form className="fila" onSubmit={buscar}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre (ej. urea)" />
        <button>Buscar</button>
      </form>
      {edicion && (
        <form className="edicion" onSubmit={guardar}>
          <h3>Editar {edicion.code}</h3>
          <div className="fila">
            <input value={edicion.name} onChange={campo('name')} placeholder="Nombre" required />
            <select value={edicion.type} onChange={campo('type')}>{TIPOS.map((t) => <option key={t}>{t}</option>)}</select>
            <select value={edicion.unit} onChange={campo('unit')}>{UNIDADES.map((u) => <option key={u}>{u}</option>)}</select>
            <input type="number" min="0" value={edicion.referencePrice} onChange={campo('referencePrice')} placeholder="Precio" required />
            <button>Guardar cambios</button>
            <button type="button" className="secundario" onClick={() => setEdicion(null)}>Cancelar</button>
          </div>
        </form>
      )}
      <Tabla filas={filas} columnas={[
        ['Código', (p) => p.code],
        ['Nombre', (p) => p.name],
        ['Tipo', (p) => p.type],
        ['Unidad', (p) => p.unit],
        ['Precio ref.', (p) => pesos(p.referencePrice)],
        ['Estado', (p) => <Estado valor={p.active === false ? 'INACTIVO' : 'ACTIVO'} />],
        ...(editor ? [['Acciones', (p) => p.active === false ? '—' : (
          <span className="acciones">
            <button className="mini" onClick={() => setEdicion({ ...p })}>Editar</button>
            <button className="mini peligro" onClick={() => darDeBaja(p)}>Dar de baja</button>
          </span>
        )]] : []),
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

function Compras({ llamar, avisar, rol }) {
  const [filas, setFilas] = useState(null)
  const cargar = () => llamar('/purchase-orders?size=100').then((d) => setFilas(d.items)).catch((err) => avisar(err.message, 'error'))
  useEffect(() => { cargar() }, [])
  const puedeCancelar = (o) => ['JEFE_COMPRAS', 'GERENTE'].includes(rol) && ['BORRADOR', 'APROBADA', 'ENVIADA'].includes(o.status)

  async function cancelar(o) {
    const motivo = window.prompt(`Motivo para cancelar la orden ${o.number}`)
    if (!motivo) return
    try {
      await llamar(`/purchase-orders/${o.id}/cancel`, { method: 'POST', body: JSON.stringify({ reason: motivo }) })
      avisar(`Orden ${o.number} cancelada.`)
      cargar()
    } catch (err) { avisar(err.message, 'error') }
  }

  return (
    <section className="caja">
      <Tabla filas={filas} columnas={[
        ['Número', (o) => o.number],
        ['Proveedor', (o) => o.supplierName],
        ['Bodega destino', (o) => o.destinationWarehouseId],
        ['Estado', (o) => <Estado valor={o.status} />],
        ['Total', (o) => pesos(o.total)],
        ['Entrega', (o) => (o.expectedDeliveryDate || '').slice(0, 10)],
        ['', (o) => puedeCancelar(o) ? <button className="mini peligro" onClick={() => cancelar(o)}>Cancelar</button> : ''],
      ]} />
    </section>
  )
}

function Proveedores({ llamar, avisar, rol }) {
  const [filas, setFilas] = useState(null)
  const [edicion, setEdicion] = useState(null)
  const cargar = () => llamar('/suppliers?size=100').then((d) => setFilas(d.items)).catch((err) => avisar(err.message, 'error'))
  useEffect(() => { cargar() }, [])
  const campo = (k) => (e) => setEdicion({ ...edicion, [k]: e.target.value })

  async function guardar(e) {
    e.preventDefault()
    try {
      await llamar(`/suppliers/${edicion.id}`, { method: 'PUT', body: JSON.stringify({
        ...edicion, defaultLeadTimeDays: edicion.defaultLeadTimeDays === '' ? null : Number(edicion.defaultLeadTimeDays) }) })
      avisar(`Proveedor ${edicion.name} actualizado.`)
      setEdicion(null)
      cargar()
    } catch (err) { avisar(err.message, 'error') }
  }

  return (
    <section className="caja">
      {edicion && (
        <form className="edicion" onSubmit={guardar}>
          <h3>Editar proveedor</h3>
          <div className="fila">
            <input value={edicion.nit || ''} onChange={campo('nit')} placeholder="NIT" required />
            <input value={edicion.name || ''} onChange={campo('name')} placeholder="Razón social" required />
            <input value={edicion.contactName || ''} onChange={campo('contactName')} placeholder="Contacto" />
            <input type="email" value={edicion.email || ''} onChange={campo('email')} placeholder="Correo" />
            <input value={edicion.phone || ''} onChange={campo('phone')} placeholder="Teléfono" />
            <input value={edicion.city || ''} onChange={campo('city')} placeholder="Ciudad" />
            <input type="number" min="0" value={edicion.defaultLeadTimeDays ?? ''} onChange={campo('defaultLeadTimeDays')} placeholder="Días de entrega" />
            <button>Guardar cambios</button>
            <button type="button" className="secundario" onClick={() => setEdicion(null)}>Cancelar</button>
          </div>
        </form>
      )}
      <Tabla filas={filas} columnas={[
        ['NIT', (p) => p.nit], ['Proveedor', (p) => p.name], ['Contacto', (p) => p.contactName],
        ['Correo', (p) => p.email], ['Ciudad', (p) => p.city], ['Días de entrega', (p) => p.defaultLeadTimeDays],
        ...(rol === 'JEFE_COMPRAS' ? [['', (p) => <button className="mini" onClick={() => setEdicion({ ...p })}>Editar</button>]] : []),
      ]} />
    </section>
  )
}

function Usuarios({ llamar, avisar, bodegas }) {
  const [filas, setFilas] = useState(null)
  const [edicion, setEdicion] = useState(null)
  const cargar = () => llamar('/users?size=100').then((d) => setFilas(d.items)).catch((err) => avisar(err.message, 'error'))
  useEffect(() => { cargar() }, [])

  async function guardar(e) {
    e.preventDefault()
    try {
      await llamar(`/users/${edicion.id}`, { method: 'PUT', body: JSON.stringify({
        fullName: edicion.fullName, email: edicion.email, role: edicion.role, warehouseIds: edicion.warehouseIds }) })
      avisar(`Usuario ${edicion.username} actualizado.`)
      setEdicion(null)
      cargar()
    } catch (err) { avisar(err.message, 'error') }
  }

  async function cambiarEstado(u) {
    try {
      if (u.active) await llamar(`/users/${u.id}`, { method: 'DELETE' })
      else await llamar(`/users/${u.id}`, { method: 'PUT', body: JSON.stringify({ active: true }) })
      avisar(`${u.username} quedó ${u.active ? 'desactivado' : 'activo'}.`)
      cargar()
    } catch (err) { avisar(err.message, 'error') }
  }

  const alternarBodega = (id) => setEdicion({ ...edicion, warehouseIds: edicion.warehouseIds.includes(id)
    ? edicion.warehouseIds.filter((w) => w !== id) : [...edicion.warehouseIds, id] })

  return (
    <section className="caja">
      {edicion && (
        <form className="edicion" onSubmit={guardar}>
          <h3>Editar {edicion.username}</h3>
          <div className="fila">
            <input value={edicion.fullName} onChange={(e) => setEdicion({ ...edicion, fullName: e.target.value })} placeholder="Nombre" required />
            <input type="email" value={edicion.email} onChange={(e) => setEdicion({ ...edicion, email: e.target.value })} placeholder="Correo" required />
            <select value={edicion.role} onChange={(e) => setEdicion({ ...edicion, role: e.target.value })}>
              {Object.entries(ROLES).map(([id, nombre]) => <option key={id} value={id}>{nombre}</option>)}
            </select>
          </div>
          <div className="fila">
            <span className="ayuda">Bodegas:</span>
            {bodegas.map((b) => (
              <label key={b.id} className="casilla">
                <input type="checkbox" checked={edicion.warehouseIds.includes(b.id)} onChange={() => alternarBodega(b.id)} /> {b.name}
              </label>
            ))}
            <span className="ayuda">(ninguna = todas)</span>
          </div>
          <div className="fila">
            <button>Guardar cambios</button>
            <button type="button" className="secundario" onClick={() => setEdicion(null)}>Cancelar</button>
          </div>
        </form>
      )}
      <Tabla filas={filas} columnas={[
        ['Usuario', (u) => u.username], ['Nombre', (u) => u.fullName], ['Rol', (u) => ROLES[u.role] || u.role],
        ['Bodegas', (u) => (u.warehouseIds.length ? u.warehouseIds.join(', ') : 'Todas')],
        ['Estado', (u) => <Estado valor={u.active ? 'ACTIVO' : 'INACTIVO'} />],
        ['Acciones', (u) => (
          <span className="acciones">
            <button className="mini" onClick={() => setEdicion({ ...u, warehouseIds: [...u.warehouseIds] })}>Editar</button>
            <button className={`mini ${u.active ? 'peligro' : ''}`} onClick={() => cambiarEstado(u)}>{u.active ? 'Desactivar' : 'Activar'}</button>
          </span>
        )],
      ]} />
    </section>
  )
}

const MOTIVOS_PROVEEDOR = { VENCIMIENTO: 'Vencimiento', DANO: 'Daño', DEFECTO: 'Defecto' }

function DevolucionesProveedor({ llamar, avisar, rol, productos }) {
  const [filas, setFilas] = useState(null)
  const [ordenes, setOrdenes] = useState([])
  const [f, setF] = useState({ orden: '', producto: '', lote: '', cantidad: 1, motivo: 'DANO', observaciones: '' })
  const puedeCrear = ['JEFE_COMPRAS', 'AUX_COMPRAS', 'JEFE_BODEGA'].includes(rol)

  const cargar = () => llamar('/supplier-returns?size=100').then((d) => setFilas([...d.items].reverse()))
    .catch((err) => avisar(err.message, 'error'))
  useEffect(() => {
    cargar()
    if (puedeCrear) {
      llamar('/purchase-orders?size=100').then((d) => setOrdenes(d.items.filter((o) => ['RECIBIDA', 'RECIBIDA_PARCIAL'].includes(o.status))))
        .catch(() => setOrdenes([]))
    }
  }, [])

  const orden = ordenes.find((o) => String(o.id) === String(f.orden)) || ordenes[0]
  const lineas = orden?.lines || []
  const producto = f.producto || lineas[0]?.productId || ''

  async function crear(e) {
    e.preventDefault()
    try {
      await llamar('/supplier-returns', { method: 'POST', body: JSON.stringify({
        supplierId: orden.supplierId, purchaseOrderId: orden.id, warehouseId: orden.destinationWarehouseId,
        reason: f.motivo, observations: f.observaciones || undefined,
        lines: [{ productId: producto, lotNumber: f.lote.trim() || undefined, quantity: Number(f.cantidad) }] }) })
      avisar('Devolución registrada. Queda en estado "Solicitada" hasta enviarla.')
      setF({ ...f, lote: '', observaciones: '' })
      cargar()
    } catch (err) { avisar(err.message, 'error') }
  }

  async function accion(r, paso) {
    const opciones = { method: 'POST' }
    if (paso === 'accept') opciones.body = JSON.stringify({ resolution: window.prompt('Resolución del proveedor (ej. nota crédito)') || '' })
    if (paso === 'reject') {
      const motivo = window.prompt('Motivo por el que el proveedor rechazó la devolución')
      if (!motivo) return
      opciones.body = JSON.stringify({ reason: motivo })
    }
    try {
      await llamar(`/supplier-returns/${r.id}/${paso}`, opciones)
      avisar(paso === 'send' ? 'Devolución enviada: la mercancía salió del inventario.' : `Devolución ${r.number} actualizada.`)
      cargar()
    } catch (err) { avisar(err.message, 'error') }
  }

  async function subirEvidencia(r, archivo) {
    if (!archivo) return
    const datos = new FormData()
    datos.append('file', archivo)
    try {
      await llamar(`/supplier-returns/${r.id}/evidences`, { method: 'POST', body: datos })
      avisar('Evidencia adjuntada.')
      cargar()
    } catch (err) { avisar(err.message, 'error') }
  }

  return (
    <section className="caja">
      {puedeCrear && (ordenes.length === 0 ? <p className="ayuda">No hay órdenes recibidas para devolver.</p> : (
        <form className="fila" onSubmit={crear}>
          <select value={orden?.id || ''} onChange={(e) => setF({ ...f, orden: e.target.value, producto: '' })}>
            {ordenes.map((o) => <option key={o.id} value={o.id}>{o.number} – {o.supplierName}</option>)}
          </select>
          <select value={producto} onChange={(e) => setF({ ...f, producto: e.target.value })}>
            {lineas.map((l) => <option key={l.productId} value={l.productId}>{l.productName || l.productCode}</option>)}
          </select>
          <input placeholder="Lote" value={f.lote} onChange={(e) => setF({ ...f, lote: e.target.value })} />
          <input type="number" min="1" value={f.cantidad} onChange={(e) => setF({ ...f, cantidad: e.target.value })} />
          <select value={f.motivo} onChange={(e) => setF({ ...f, motivo: e.target.value })}>
            {Object.entries(MOTIVOS_PROVEEDOR).map(([id, t]) => <option key={id} value={id}>{t}</option>)}
          </select>
          <input placeholder="Observaciones" value={f.observaciones} onChange={(e) => setF({ ...f, observaciones: e.target.value })} />
          <button>Registrar devolución</button>
        </form>
      ))}
      <Tabla filas={filas} columnas={[
        ['Número', (r) => r.number],
        ['Productos', (r) => r.lines.map((l) => `${nombre(productos, l.productId)}${l.lotNumber ? ` (${l.lotNumber})` : ''} × ${numero(l.quantity)}`).join(', ')],
        ['Bodega', (r) => r.warehouseId],
        ['Motivo', (r) => MOTIVOS_PROVEEDOR[r.reason] || r.reason],
        ['Estado', (r) => <Estado valor={r.status} />],
        ['Evidencias', (r) => r.evidences.length],
        ['Acciones', (r) => (
          <span className="acciones">
            {r.status === 'SOLICITADA' && ['JEFE_COMPRAS', 'JEFE_BODEGA'].includes(rol) &&
              <button className="mini" onClick={() => accion(r, 'send')}>Enviar</button>}
            {r.status === 'ENVIADA' && rol === 'JEFE_COMPRAS' && <>
              <button className="mini" onClick={() => accion(r, 'accept')}>Aceptada</button>
              <button className="mini peligro" onClick={() => accion(r, 'reject')}>Rechazada</button>
            </>}
            {['JEFE_COMPRAS', 'AUX_COMPRAS', 'JEFE_BODEGA', 'BODEGUERO'].includes(rol) && (
              <label className="mini adjuntar">Foto
                <input type="file" accept="image/png,image/jpeg" hidden onChange={(e) => subirEvidencia(r, e.target.files[0])} />
              </label>
            )}
          </span>
        )],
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


// ---------------------------------------------------------------------------
// Entrega 4: pantallas para traslados, devoluciones, alertas, trazabilidad y reportes
// ---------------------------------------------------------------------------

const nuevaClave = () => crypto.randomUUID()
const nombre = (productos, id) => productos.find((p) => p.id === id)?.name || id

function SelectorProducto({ productos, valor, cambiar }) {
  return (
    <select value={valor} onChange={(e) => cambiar(e.target.value)}>
      {productos.map((p) => <option key={p.id} value={p.id}>{p.code} – {p.name}</option>)}
    </select>
  )
}

function Traslados({ llamar, avisar, bodegas, propias, productos, rol }) {
  const [filas, setFilas] = useState(null)
  const [origen, setOrigen] = useState('')
  const [destino, setDestino] = useState('')
  const [producto, setProducto] = useState('')
  const [cantidad, setCantidad] = useState(10)
  // El vendedor pide a la bodega central hacia su sede; la bodega despacha desde la suya
  const o = origen || (rol === 'VENDEDOR' ? bodegas.find((b) => b.type === 'CENTRAL')?.id : propias[0]?.id) || bodegas[0]?.id || ''
  const d = destino || (rol === 'VENDEDOR' ? propias[0]?.id : bodegas.find((b) => b.id !== o)?.id) || ''
  const p = producto || productos[0]?.id || ''

  const cargar = () =>
    llamar('/transfers?size=100').then((r) => setFilas([...r.items].reverse())).catch((err) => avisar(err.message, 'error'))
  useEffect(() => { cargar() }, [])

  async function solicitar() {
    try {
      await llamar('/transfers', { method: 'POST', headers: { 'Idempotency-Key': nuevaClave() },
        body: JSON.stringify({ originId: o, destinationId: d, items: [{ productId: p, quantity: Number(cantidad) }] }) })
      avisar('Traslado solicitado.')
      cargar()
    } catch (err) { avisar(err.message, 'error') }
  }

  async function accion(t, paso) {
    const opciones = { method: 'POST', headers: { 'Idempotency-Key': nuevaClave() } }
    if (paso === 'reject') {
      const motivo = window.prompt('Motivo del rechazo')
      if (!motivo) return
      opciones.body = JSON.stringify({ reason: motivo })
    }
    try {
      await llamar(`/transfers/${t.id}/${paso}`, opciones)
      avisar(`Traslado #${t.id} actualizado.`)
      cargar()
    } catch (err) { avisar(err.message, 'error') }
  }

  const permitido = {
    approve: (t) => t.status === 'SOLICITADO' && rol === 'JEFE_BODEGA',
    dispatch: (t) => t.status === 'APROBADO' && ['JEFE_BODEGA', 'BODEGUERO'].includes(rol),
    receive: (t) => t.status === 'EN_TRANSITO' && ['JEFE_BODEGA', 'BODEGUERO'].includes(rol),
    reject: (t) => ['SOLICITADO', 'EN_TRANSITO'].includes(t.status) && ['JEFE_BODEGA', 'BODEGUERO'].includes(rol),
    cancel: (t) => ['SOLICITADO', 'APROBADO'].includes(t.status) && ['VENDEDOR', 'JEFE_BODEGA'].includes(rol),
  }
  const nombres = { approve: 'Aprobar', dispatch: 'Despachar', receive: 'Recibir', reject: 'Rechazar', cancel: 'Cancelar' }
  const puedeSolicitar = ['VENDEDOR', 'BODEGUERO', 'JEFE_BODEGA'].includes(rol)

  return (
    <section className="caja">
      {puedeSolicitar && (
        <div className="fila">
          <span className="ayuda">De</span>
          <SelectorBodega bodegas={bodegas} valor={o} cambiar={setOrigen} />
          <span className="ayuda">a</span>
          <SelectorBodega bodegas={bodegas} valor={d} cambiar={setDestino} />
          <SelectorProducto productos={productos} valor={p} cambiar={setProducto} />
          <input type="number" min="1" value={cantidad} onChange={(e) => setCantidad(e.target.value)} />
          <button onClick={solicitar}>Solicitar</button>
        </div>
      )}
      <Tabla filas={filas} columnas={[
        ['#', (t) => t.id],
        ['Ruta', (t) => `${t.originId} → ${t.destinationId}`],
        ['Productos', (t) => t.items.map((i) => `${nombre(productos, i.productId)} × ${numero(i.requestedQuantity)}`).join(', ')],
        ['Estado', (t) => <Estado valor={t.status} />],
        ['Acciones', (t) => (
          <span className="acciones">
            {Object.keys(nombres).filter((paso) => permitido[paso](t)).map((paso) => (
              <button key={paso} className="mini" onClick={() => accion(t, paso)}>{nombres[paso]}</button>
            ))}
          </span>
        )],
      ]} />
    </section>
  )
}

function Devoluciones({ llamar, avisar, propias, productos, rol }) {
  const [filas, setFilas] = useState(null)
  const [f, setF] = useState({ productId: '', warehouseId: '', lotNumber: '', quantity: 1, reason: 'DEFECTUOSO',
    externalInvoice: '', customerName: '' })
  const valor = (k) => f[k] || (k === 'productId' ? productos[0]?.id : k === 'warehouseId' ? propias[0]?.id : '') || ''
  const cambiar = (k) => (v) => setF({ ...f, [k]: v })

  const cargar = () =>
    llamar('/customer-returns?size=100').then((r) => setFilas(r.items)).catch((err) => avisar(err.message, 'error'))
  useEffect(() => { cargar() }, [])

  async function registrar(e) {
    e.preventDefault()
    try {
      const datos = { ...f, productId: valor('productId'), warehouseId: valor('warehouseId'), quantity: Number(f.quantity) }
      if (!datos.lotNumber) delete datos.lotNumber
      await llamar('/customer-returns', { method: 'POST', headers: { 'Idempotency-Key': nuevaClave() },
        body: JSON.stringify(datos) })
      avisar('Devolución registrada: el producto volvió al inventario.')
      setF({ ...f, lotNumber: '', externalInvoice: '', customerName: '' })
      cargar()
    } catch (err) { avisar(err.message, 'error') }
  }

  return (
    <section className="caja">
      {['JEFE_BODEGA', 'BODEGUERO'].includes(rol) && (
        <form className="fila" onSubmit={registrar}>
          <SelectorProducto productos={productos} valor={valor('productId')} cambiar={cambiar('productId')} />
          <SelectorBodega bodegas={propias} valor={valor('warehouseId')} cambiar={cambiar('warehouseId')} />
          <input placeholder="Lote (si aplica)" value={f.lotNumber} onChange={(e) => cambiar('lotNumber')(e.target.value)} />
          <input type="number" min="1" value={f.quantity} onChange={(e) => cambiar('quantity')(e.target.value)} />
          <select value={f.reason} onChange={(e) => cambiar('reason')(e.target.value)}>
            {['DEFECTUOSO', 'ERROR_DESPACHO', 'NO_REQUERIDO', 'OTRO'].map((r) => <option key={r}>{r}</option>)}
          </select>
          <input placeholder="Factura" required value={f.externalInvoice} onChange={(e) => cambiar('externalInvoice')(e.target.value)} />
          <input placeholder="Cliente" value={f.customerName} onChange={(e) => cambiar('customerName')(e.target.value)} />
          <button>Registrar</button>
        </form>
      )}
      <Tabla filas={filas} columnas={[
        ['Fecha', (r) => r.createdAt.slice(0, 10)], ['Producto', (r) => nombre(productos, r.productId)], ['Bodega', (r) => r.warehouseId],
        ['Lote', (r) => r.lotNumber], ['Cantidad', (r) => numero(r.quantity)], ['Motivo', (r) => r.reason],
        ['Factura', (r) => r.externalInvoice], ['Cliente', (r) => r.customerName],
      ]} />
    </section>
  )
}

function Alertas({ llamar, avisar, propias, productos, rol }) {
  const [bajo, setBajo] = useState(null)
  const [vence, setVence] = useState(null)
  const [producto, setProducto] = useState('')
  const [bodega, setBodega] = useState('')
  const [minimo, setMinimo] = useState(100)
  const p = producto || productos[0]?.id || ''
  const b = bodega || propias[0]?.id || ''

  const cargar = () => {
    llamar('/alerts/low-stock?status=ACTIVA').then(setBajo).catch((err) => avisar(err.message, 'error'))
    llamar('/alerts/expiry?days=60').then((r) => setVence(r.alerts)).catch((err) => avisar(err.message, 'error'))
  }
  useEffect(() => { cargar() }, [])

  async function guardarMinimo() {
    try {
      await llamar('/min-stock', { method: 'PUT', body: JSON.stringify({ productId: p, warehouseId: b, minQuantity: Number(minimo) }) })
      avisar('Stock mínimo guardado.')
      cargar()
    } catch (err) { avisar(err.message, 'error') }
  }

  return (
    <section className="caja">
      {['JEFE_BODEGA', 'JEFE_COMPRAS'].includes(rol) && (
        <div className="fila">
          <span className="ayuda">Stock mínimo:</span>
          <SelectorProducto productos={productos} valor={p} cambiar={setProducto} />
          <SelectorBodega bodegas={propias} valor={b} cambiar={setBodega} />
          <input type="number" min="0" value={minimo} onChange={(e) => setMinimo(e.target.value)} />
          <button onClick={guardarMinimo}>Guardar</button>
        </div>
      )}
      <h3>Bajo stock</h3>
      <Tabla filas={bajo} columnas={[
        ['Producto', (a) => nombre(productos, a.productId)], ['Bodega', (a) => a.warehouseId],
        ['Actual', (a) => numero(a.currentQuantity)], ['Mínimo', (a) => numero(a.minQuantity)], ['Desde', (a) => a.createdAt.slice(0, 10)],
      ]} />
      <h3>Vencimientos (próximos 60 días)</h3>
      <Tabla filas={vence} columnas={[
        ['Nivel', (a) => <Estado valor={a.severity} />], ['Producto', (a) => a.productName], ['Lote', (a) => a.lotNumber],
        ['Vence', (a) => a.expiryDate], ['Días', (a) => a.daysToExpiry], ['Bodega', (a) => a.warehouseId],
        ['Cantidad', (a) => numero(a.quantity)],
      ]} />
      <p className="ayuda">Las alertas de vencimiento salen de Reportes, que se sincroniza cada 5 minutos.</p>
    </section>
  )
}

function Trazabilidad({ llamar, avisar, productos }) {
  const [producto, setProducto] = useState('')
  const [lote, setLote] = useState('')
  const [d, setD] = useState(null)
  const p = producto || productos[0]?.id || ''

  async function buscar(e) {
    e.preventDefault()
    try {
      setD(await llamar(`/lots/${encodeURIComponent(lote.trim())}/trace?productId=${encodeURIComponent(p)}`))
    } catch (err) { setD(null); avisar(err.message, 'error') }
  }

  return (
    <section className="caja">
      <form className="fila" onSubmit={buscar}>
        <SelectorProducto productos={productos} valor={p} cambiar={setProducto} />
        <input placeholder="Número de lote (ej. L2026-031)" required value={lote} onChange={(e) => setLote(e.target.value)} />
        <button>Rastrear</button>
      </form>
      {d && (
        <>
          <p className="ayuda">Vence: {d.expiryDate || '—'} · Pasó por: {d.warehousesVisited.join(' → ') || '—'}</p>
          <Tabla filas={d.currentStock} columnas={[['Bodega', (s) => s.warehouseId], ['Saldo actual', (s) => numero(s.quantity)]]} />
          <h3>Movimientos</h3>
          <Tabla filas={d.movements} columnas={[
            ['Fecha', (m) => m.createdAt.slice(0, 16).replace('T', ' ')], ['Tipo', (m) => m.type], ['Bodega', (m) => m.warehouseId],
            ['Cantidad', (m) => numero(m.quantity)], ['Saldo', (m) => numero(m.balanceAfter)], ['Motivo', (m) => m.reason],
          ]} />
        </>
      )}
    </section>
  )
}

const REPORTES = {
  valuation: { roles: ['GERENTE', 'AUDITOR'], nombre: 'Valoración del inventario', ruta: '/reports/valuation', filas: (d) => d.groups,
    columnas: [['Bodega', (g) => g.key], ['Valor', (g) => pesos(g.value)], ['%', (g) => g.pct]] },
  'expiring-lots': { roles: ['GERENTE', 'JEFE_COMPRAS', 'JEFE_BODEGA', 'AUDITOR'], nombre: 'Lotes próximos a vencer', ruta: '/reports/expiring-lots', filas: (d) => d.items,
    columnas: [['Producto', (i) => i.productCode], ['Lote', (i) => i.lotNumber], ['Vence', (i) => i.expiryDate],
      ['Días', (i) => i.daysToExpiry], ['Bodega', (i) => i.warehouseId], ['Cantidad', (i) => numero(i.quantity)],
      ['Mover a', (i) => i.suggestedDestinationId]] },
  rotation: { roles: ['GERENTE', 'JEFE_COMPRAS', 'AUDITOR'], nombre: 'Rotación de productos', ruta: '/reports/rotation', filas: (d) => d.items,
    columnas: [['Producto', (i) => i.productCode], ['Nombre', (i) => i.name], ['Salidas', (i) => numero(i.unitsOut)],
      ['Stock', (i) => numero(i.avgStock)], ['Índice', (i) => i.rotationIndex]] },
  'pending-orders': { roles: ['GERENTE', 'JEFE_COMPRAS', 'AUX_COMPRAS', 'AUDITOR'], nombre: 'Órdenes pendientes', ruta: '/reports/pending-orders', filas: (d) => d.orders,
    columnas: [['Orden', (o) => o.number], ['Proveedor', (o) => o.supplierName], ['Estado', (o) => <Estado valor={o.status} />],
      ['Días de atraso', (o) => o.daysOverdue], ['Valor pendiente', (o) => pesos(o.pendingValue)]] },
  returns: { roles: ['GERENTE', 'JEFE_COMPRAS', 'AUDITOR'], nombre: 'Devoluciones', ruta: '/reports/returns', filas: (d) => d.items,
    columnas: [['Tipo', (i) => i.kind], ['Fecha', (i) => (i.date || '').slice(0, 10)], ['Producto', (i) => i.productCode],
      ['Lote', (i) => i.lotNumber], ['Cantidad', (i) => numero(i.quantity)], ['Motivo', (i) => i.reason]] },
  movements: { roles: ['GERENTE', 'JEFE_BODEGA', 'AUDITOR'], nombre: 'Movimientos', ruta: '/reports/movements?size=100', filas: (d) => d.items,
    columnas: [['Fecha', (m) => m.date.slice(0, 10)], ['Tipo', (m) => m.type], ['Producto', (m) => m.productCode],
      ['Bodega', (m) => m.warehouseId], ['Lote', (m) => m.lotNumber], ['Cantidad', (m) => numero(m.quantity)]] },
}

function Reportes({ llamar, avisar, rol }) {
  const disponibles = Object.entries(REPORTES).filter(([, x]) => x.roles.includes(rol))
  const [tipo, setTipo] = useState(disponibles[0]?.[0])
  const [d, setD] = useState(null)
  const r = REPORTES[tipo]

  useEffect(() => {
    setD(null)
    if (r) llamar(r.ruta).then(setD).catch((err) => avisar(err.message, 'error'))
  }, [tipo])

  if (!r) return <section className="caja"><h2>Reportes</h2><p className="vacio">Tu rol no tiene reportes asignados.</p></section>

  return (
    <section className="caja">
      <div className="fila">
        <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
          {disponibles.map(([id, x]) => <option key={id} value={id}>{x.nombre}</option>)}
        </select>
        {tipo === 'valuation' && d && <strong className="total">Total: {pesos(d.total)}</strong>}
      </div>
      <Tabla filas={d ? r.filas(d) : null} columnas={r.columnas} />
    </section>
  )
}

function saludo() {
  const h = new Date().getHours()
  return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches'
}

function Inicio({ llamar, bodegas, propias, rol, user, irA }) {
  const [stock, setStock] = useState(null)
  const [bajo, setBajo] = useState(null)
  const [traslados, setTraslados] = useState(null)

  useEffect(() => {
    llamar('/stock?size=100').then((d) => setStock(d.items)).catch(() => setStock([]))
    if (ALERTAS.includes(rol)) llamar('/alerts/low-stock?status=ACTIVA').then(setBajo).catch(() => setBajo(null))
    if (VISTAS.find((v) => v.id === 'traslados').roles.includes(rol)) {
      llamar('/transfers?size=100').then((d) => setTraslados([...d.items].reverse().slice(0, 5))).catch(() => setTraslados(null))
    }
  }, [])

  const ids = propias.map((b) => b.id)
  const mias = (stock || []).filter((s) => ids.includes(s.warehouseId))
  const hoy = new Date()
  const dias = (f) => Math.round((new Date(f + 'T00:00:00') - hoy) / 86400000)
  const conVencimiento = mias.filter((s) => s.expiryDate && s.quantity > 0)
  const porVencer = conVencimiento.filter((s) => dias(s.expiryDate) <= 30)
  const proximos = [...conVencimiento].sort((a, b) => a.expiryDate.localeCompare(b.expiryDate)).slice(0, 5)
  const porBodega = bodegas.map((b) => ({
    ...b, unidades: (stock || []).filter((s) => s.warehouseId === b.id).reduce((t, s) => t + s.quantity, 0),
  }))
  const maximo = Math.max(1, ...porBodega.map((b) => b.unidades))
  const alcance = propias.length === bodegas.length ? 'todas las bodegas' : propias.map((b) => b.name).join(', ')

  const acciones = [
    ['despacho', 'Despachar una venta'], ['traslados', 'Solicitar un traslado'], ['alertas', 'Revisar alertas'],
    ['reportes', 'Ver reportes'],
  ].filter(([id]) => VISTAS.find((v) => v.id === id && (!v.roles || v.roles.includes(rol))))

  return (
    <div className="inicio">
      <section className="portada">
        <div className="portada-texto">
          <h2>{saludo()}, {user.fullName.split(' ')[0]}.</h2>
          <p>
            {porVencer.length > 0
              ? `${porVencer.length} ${porVencer.length === 1 ? 'lote vence' : 'lotes vencen'} en los próximos 30 días en ${alcance}.`
              : `No hay lotes por vencer en los próximos 30 días en ${alcance}.`}
            {bajo && bajo.length > 0 && ` ${bajo.length} ${bajo.length === 1 ? 'producto está' : 'productos están'} por debajo del stock mínimo.`}
          </p>
          <div className="portada-acciones">
            {acciones.map(([id, texto], i) => (
              <button key={id} className={i === 0 ? 'boton-claro' : 'boton-vidrio'} onClick={() => irA(id)}>{texto}</button>
            ))}
          </div>
        </div>
        <RamaCafe className="portada-rama" />
        <Paisaje className="portada-montes" ancho={1400} />
      </section>

      <section className="cifras">
        <article className="cifra">
          <span>Unidades en {propias.length === 1 ? propias[0].name : 'tus bodegas'}</span>
          <strong>{stock ? numero(mias.reduce((t, s) => t + s.quantity, 0)) : '…'}</strong>
        </article>
        <article className="cifra">
          <span>Lotes en seguimiento</span>
          <strong>{stock ? conVencimiento.length : '…'}</strong>
        </article>
        <article className={`cifra ${porVencer.length ? 'cifra-riesgo' : ''}`}>
          <span>Vencen en 30 días</span>
          <strong>{stock ? porVencer.length : '…'}</strong>
        </article>
        {bajo && (
          <article className={`cifra ${bajo.length ? 'cifra-aviso' : ''}`}>
            <span>Productos bajo el mínimo</span>
            <strong>{bajo.length}</strong>
          </article>
        )}
      </section>

      <div className="inicio-rejilla">
        <section className="caja">
          <h3>Unidades por bodega</h3>
          <div className="columnas">
            {porBodega.map((b) => (
              <div key={b.id} className={`columna ${ids.includes(b.id) ? 'columna-propia' : ''}`}>
                <span className="columna-valor">{numero(b.unidades)}</span>
                <div className="columna-fondo"><div style={{ height: `${(b.unidades / maximo) * 100}%` }} /></div>
                <span className="columna-nombre">{b.name}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="caja">
          <h3>Próximos vencimientos</h3>
          {proximos.length === 0 ? <p className="vacio">No hay lotes con fecha de vencimiento en tu bodega.</p> : (
            <ul className="lista">
              {proximos.map((s, i) => {
                const d = dias(s.expiryDate)
                return (
                  <li key={i}>
                    <div><strong>{s.product.name}</strong><span>Lote {s.lotNumber} en {s.warehouseId}</span></div>
                    {d < 0 ? <span className="estado estado-riesgo">Vencido</span> : d <= 15 ? <span className="estado estado-riesgo">Crítico</span> : d <= 30 ? <span className="estado estado-espera">Pronto</span> : <span className="estado estado-ok">Al día</span>}
                    <span className="lista-dato">{d < 0 ? `hace ${-d} d` : `en ${d} d`}</span>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        {traslados && (
          <section className="caja inicio-ancho">
            <h3>Últimos traslados</h3>
            {traslados.length === 0 ? <p className="vacio">Todavía no hay traslados entre bodegas.</p> : (
              <ul className="lista">
                {traslados.map((t) => (
                  <li key={t.id}>
                    <div><strong>{t.originId} hacia {t.destinationId}</strong><span>Traslado #{t.id}, {t.items.length} producto{t.items.length > 1 ? 's' : ''}</span></div>
                    <Estado valor={t.status} />
                    <span className="lista-dato">{t.createdAt.slice(0, 10)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </div>
  )
}

export default function App() {
  const [sesion, setSesion] = useState(null)
  const [vista, setVista] = useState(null)
  const [aviso, setAviso] = useState(null)
  const [bodegas, setBodegas] = useState([])
  const [productos, setProductos] = useState([])
  const [alertasActivas, setAlertasActivas] = useState(0)
  const [menuAbierto, setMenuAbierto] = useState(false)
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
    llamar('/products?size=100').then((d) => setProductos(d.items.filter((p) => p.active !== false))).catch((err) => avisar(err.message, 'error'))
    if (ALERTAS.includes(sesion.user.role)) {
      llamar('/alerts/low-stock?status=ACTIVA').then((a) => setAlertasActivas(a.length)).catch(() => setAlertasActivas(0))
    }
  }, [sesion])

  async function salir() {
    try { await llamar('/auth/logout', { method: 'POST' }) } catch { /* el token se descarta igual */ }
    setSesion(null)
    setVista(null)
    setBodegas([])
    setProductos([])
    setAlertasActivas(0)
  }

  const aviso_ = aviso && <div className={`aviso ${aviso.tipo}`} role="status">{aviso.texto}</div>

  if (!sesion) return <><Login alEntrar={setSesion} avisar={avisar} />{aviso_}</>

  const user = sesion.user
  const ids = user.warehouseIds || []
  const propias = ids.length ? bodegas.filter((b) => ids.includes(b.id)) : bodegas
  const visibles = VISTAS.filter((v) => !v.roles || v.roles.includes(user.role))
  const actual = vista || 'inicio'
  const irA = (id) => { setVista(id); setMenuAbierto(false) }
  const comunes = { llamar, avisar, bodegas, propias, productos, rol: user.role, user, irA }
  const iniciales = user.fullName.split(' ').filter((p) => p.length > 2).map((p) => p[0]).slice(0, 2).join('').toUpperCase()
  const fecha = new Date().toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div className="app">
      <aside className={`lateral ${menuAbierto ? 'abierto' : ''}`}>
        <div className="marca marca-clara"><Grano /><div><strong>AgroInsumos</strong><span>Cafeteros Ltda.</span></div></div>
        <nav aria-label="Secciones">
          {visibles.map((v) => (
            <button key={v.id} className={v.id === actual ? 'activa' : ''} aria-current={v.id === actual ? 'page' : undefined}
              onClick={() => irA(v.id)}>
              <Icono nombre={v.icono} />
              <span>{v.nombre}</span>
              {v.id === 'alertas' && alertasActivas > 0 && <span className="globo">{alertasActivas}</span>}
            </button>
          ))}
        </nav>
        <div className="cosecha">
          <RamaCafe className="cosecha-rama" />
          <p>Temporada de cosecha: revisa el fertilizante y el fungicida antes del pico de demanda.</p>
        </div>
      </aside>

      <div className="principal">
        <header className="barra">
          <button className="icono menu-movil" onClick={() => setMenuAbierto(!menuAbierto)} aria-label="Abrir menú">
            <Icono nombre="menu" />
          </button>
          <div className="barra-titulo">
            <h1>{VISTAS.find((v) => v.id === actual)?.nombre}</h1>
            <p>{fecha.charAt(0).toUpperCase() + fecha.slice(1)}</p>
          </div>
          <div className="usuario">
            <span className="avatar">{iniciales}</span>
            <div>
              <strong>{user.fullName}</strong>
              <span>{ROLES[user.role] || user.role}, {ids.length ? `bodega ${ids.join(', ')}` : 'todas las bodegas'}</span>
            </div>
            <button className="icono" onClick={salir} title="Cerrar sesión" aria-label="Cerrar sesión"><Icono nombre="salir" /></button>
          </div>
        </header>

        <main className="contenido">
          {actual === 'inicio' && <Inicio {...comunes} />}
          {actual === 'productos' && <Productos {...comunes} />}
          {actual === 'existencias' && <Existencias {...comunes} />}
          {actual === 'despacho' && <Despacho {...comunes} />}
          {actual === 'traslados' && <Traslados {...comunes} />}
          {actual === 'devoluciones' && <Devoluciones {...comunes} />}
          {actual === 'alertas' && <Alertas {...comunes} />}
          {actual === 'trazabilidad' && <Trazabilidad {...comunes} />}
          {actual === 'compras' && <Compras {...comunes} />}
          {actual === 'reportes' && <Reportes {...comunes} />}
          {actual === 'tablero' && <Tablero {...comunes} />}
          {actual === 'devprov' && <DevolucionesProveedor {...comunes} />}
          {actual === 'proveedores' && <Proveedores {...comunes} />}
          {actual === 'usuarios' && <Usuarios {...comunes} />}
        </main>
      </div>
      {aviso_}
    </div>
  )
}
