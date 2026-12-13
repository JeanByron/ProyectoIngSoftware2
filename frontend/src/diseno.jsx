// Piezas visuales propias de AgroInsumos: íconos, ilustraciones del paisaje cafetero y etiquetas de estado.

const TRAZOS = {
  inicio: 'M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z',
  productos: 'M21 8 12 3 3 8v8l9 5 9-5zM3 8l9 5 9-5M12 13v8',
  existencias: 'M3 21V9l9-6 9 6v12M7 21v-8h10v8M7 17h10',
  despacho: 'M2 6h12v10H2zM14 10h4l3 3v3h-7M6 19.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM17 19.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
  traslados: 'M4 7h14l-3-3M20 17H6l3 3',
  devoluciones: 'M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3',
  alertas: 'M6 16v-5a6 6 0 1 1 12 0v5l2 2H4zM10 21h4',
  trazabilidad: 'M5 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM19 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6.5 16.5C11 16 9 7 17.5 7',
  compras: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3',
  reportes: 'M4 20V11M10 20V4M16 20v-6M21 20H3',
  tablero: 'M3 3h8v8H3zM13 3h8v5h-8zM13 10h8v11h-8zM3 13h8v8H3z',
  salir: 'M15 4h4v16h-4M10 17l5-5-5-5M15 12H3',
  buscar: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5',
  menu: 'M4 6h16M4 12h16M4 18h16',
  proveedores: 'M3 21h18M5 21V10l7-4 7 4v11M9 21v-5h6v5M9 12h.01M15 12h.01',
  usuarios: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
}

export function Icono({ nombre, tam = 20 }) {
  return (
    <svg width={tam} height={tam} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={TRAZOS[nombre]} />
    </svg>
  )
}

// Grano de café: el logo de la aplicación
export function Grano({ tam = 34 }) {
  return (
    <svg width={tam} height={tam} viewBox="0 0 40 40" aria-hidden="true">
      <ellipse cx="20" cy="20" rx="12" ry="16" transform="rotate(28 20 20)" fill="#6B4430" />
      <path d="M13 8c6 6 8 18 14 24" stroke="#EADBC4" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <path d="M29 5c5 2 8 7 7 12-5-1-8-6-7-12z" fill="#7BC47F" />
    </svg>
  )
}

// Rama de cafeto con hojas y cerezas maduras
export function RamaCafe({ className }) {
  const hojas = [
    [70, 60, -35], [120, 92, 30], [168, 70, -25], [214, 104, 35], [258, 80, -20],
  ]
  const cerezas = [
    [96, 84], [104, 92], [92, 96], [146, 96], [154, 88], [150, 104], [194, 98], [202, 90],
    [236, 104], [244, 96], [240, 112],
  ]
  return (
    <svg className={className} viewBox="0 0 320 170" aria-hidden="true">
      <path d="M10 140C80 110 150 96 300 70" stroke="#5B3A29" strokeWidth="5" fill="none" strokeLinecap="round" />
      {hojas.map(([x, y, r], i) => (
        <g key={i} transform={`rotate(${r} ${x} ${y})`}>
          <ellipse cx={x} cy={y} rx="34" ry="13" fill={i % 2 ? '#2E8B57' : '#3FA46A'} />
          <path d={`M${x - 30} ${y}H${x + 30}`} stroke="#1E6B45" strokeWidth="1.6" />
        </g>
      ))}
      {cerezas.map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r="7.5" fill={i % 4 === 3 ? '#E0A526' : '#C8372D'} />
          <circle cx={x - 2.5} cy={y - 2.5} r="2" fill="#FFFFFF" opacity=".45" />
        </g>
      ))}
    </svg>
  )
}

// Montañas del Eje Cafetero con surcos de cafetal (ancho ajustable para no deformar los arbustos)
export function Paisaje({ className, ancho = 680 }) {
  const surcos = []
  for (let fila = 0; fila < 4; fila++) {
    for (let x = 20 + (fila % 2) * 18; x < ancho; x += 36) {
      const y = 196 + fila * 17 - Math.sin((x / ancho) * Math.PI) * 26
      surcos.push(<circle key={`${fila}-${x}`} cx={x} cy={y} r={7 + fila} fill="#0B2F21" opacity={0.55 + fila * 0.1} />)
    }
  }
  return (
    <svg className={className} viewBox={`0 0 ${ancho} 280`} preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <circle cx={ancho - 120} cy="70" r="34" fill="#F2C94C" opacity=".9" />
      <g transform={`scale(${ancho / 680} 1)`}>
        <path d="M0 150 90 92l70 40 90-70 110 78 90-52 100 60 130-46v178H0z" fill="#4FA772" opacity=".55" />
        <path d="M0 182 120 130l110 46 120-58 120 64 100-40 110 44v114H0z" fill="#2E8B57" />
        <path d="M0 214c120-40 260-44 400-18s200 8 280-14v98H0z" fill="#1E6B45" />
      </g>
      {surcos}
    </svg>
  )
}

const ESTADOS = {
  ok: ['RECIBIDO', 'RECIBIDA', 'DELIVERED', 'RESUELTA', 'REGISTRADA', 'APROBADA', 'APROBADO', 'ACTIVO', 'ACEPTADA'],
  info: ['EN_TRANSITO', 'ENVIADA'],
  espera: ['SOLICITADO', 'SOLICITADA', 'BORRADOR', 'RECIBIDA_PARCIAL', 'RECIBIDO_CON_DIFERENCIAS', 'ADVERTENCIA', 'ACTIVA'],
  riesgo: ['RECHAZADO', 'RECHAZADA', 'VENCIDO', 'CRITICA'],
  apagado: ['CANCELADO', 'CANCELADA', 'INACTIVO'],
}

export function Estado({ valor }) {
  if (!valor) return '—'
  const tono = Object.keys(ESTADOS).find((t) => ESTADOS[t].includes(valor)) || 'apagado'
  const texto = valor.charAt(0) + valor.slice(1).toLowerCase().replaceAll('_', ' ')
  return <span className={`estado estado-${tono}`}>{texto}</span>
}
