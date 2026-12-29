import { useEffect, useState, useMemo } from 'react'
import api from '../api'
import { useAuth } from '../context/AuthContext'
import { BadgeNota, BadgeTrimestre } from '../components/Badge'
import { TRIM_LABELS, TRIMESTRES, clasificacionABC, ACCION_TIPOS, ACCION_ESTADOS } from '../utils/scoring'
import { CriteriosClasif } from '../components/ClasifLeyenda'
import AreasSelector from '../components/AreasSelector'
import PuntajeSelector from '../components/PuntajeSelector'
import ModalConfirmarEliminar from '../components/ModalConfirmarEliminar'

export default function Historial() {
  const { tieneRol, usuario } = useAuth()
  const [evaluaciones, setEvaluaciones] = useState([])
  const [ets, setEts]   = useState([])
  const [usuarios, setUsuarios] = useState([])
  const [loading, setLoading] = useState(true)
  const [detalle, setDetalle] = useState(null)
  const [resumen, setResumen] = useState(null)
  const [editando, setEditando] = useState(null)   // evaluación en edición
  const [eliminando, setEliminando] = useState(null)
  const [borrando, setBorrando] = useState(false)
  const [errorEliminar, setErrorEliminar] = useState(null)

  // Devuelve true si el usuario tiene permiso explícito sobre la ET de esta evaluación
  const tieneEtPermitida = ev => {
    const etId = ev.etId?._id || ev.etId
    if (!etId) return false
    return (usuario?.etIdsPermitidos || []).some(e => (e._id || e) === etId)
  }

  // Devuelve true si el usuario puede ver esta evaluación (sector asignado o ET permitida)
  const puedeVer = ev => {
    if (tieneRol('admin')) return true
    const evAreas = ev.areas?.length ? ev.areas : ev.area ? [ev.area] : []
    if ((usuario?.sectores || []).some(s => evAreas.includes(s))) return true
    return tieneEtPermitida(ev)
  }

  // Devuelve true si el usuario puede editar esta evaluación
  const puedeEditar = ev => {
    if (tieneRol('admin')) return true
    const evAreas  = ev.areas?.length ? ev.areas : ev.area ? [ev.area] : []
    return (usuario?.sectores || []).some(s => evAreas.includes(s))
  }

  // Evaluaciones visibles según sector o ET permitida (admin ve todo)
  const evaluacionesVisibles = tieneRol('admin')
    ? evaluaciones
    : evaluaciones.filter(puedeVer)

  const [filtroEt, setFiltroEt]     = useState('')
  const [filtroTrim, setFiltroTrim] = useState('')
  const [filtroAnio, setFiltroAnio] = useState('')

  const cargar = () => {
    setLoading(true)
    const q = new URLSearchParams()
    if (filtroEt)   q.set('etId',     filtroEt)
    if (filtroTrim) q.set('trimestre', filtroTrim)
    if (filtroAnio) q.set('anio',      filtroAnio)
    api.get(`/evaluaciones?${q}`).then(r => setEvaluaciones(r.data)).finally(() => setLoading(false))
  }

  useEffect(() => {
    api.get('/espec-tecnicas').then(r => setEts(r.data))
    if (tieneRol('admin')) api.get('/usuarios').then(r => setUsuarios(r.data))
    cargar()
  }, [])

  const verResumenAnual = async (etId, anio) => {
    const r = await api.get(`/evaluaciones/resumen-anual/${etId}/${anio}`)
    const et = ets.find(e => e._id === etId)
    setResumen({ ...r.data, etNombre: et?.nombre, etCodigo: et?.codigo })
  }

  const confirmarEliminar = async () => {
    if (!eliminando) return
    setBorrando(true)
    setErrorEliminar(null)
    try {
      await api.delete(`/evaluaciones/${eliminando._id}`)
      setEvaluaciones(prev => prev.filter(e => e._id !== eliminando._id))
      setEliminando(null)
    } catch (e) {
      setErrorEliminar(e.response?.data?.error || 'Error al eliminar la evaluación')
    } finally {
      setBorrando(false)
    }
  }

  return (
    <div className="p-8 max-w-6xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-4">Historial — Servicios</h1>
      <div className="mb-6"><CriteriosClasif /></div>

      {/* Filtros */}
      <div className="bg-white border border-gray-200 rounded-xl p-4 mb-6 flex flex-wrap gap-3 items-end">
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">ET</label>
          <select value={filtroEt} onChange={e => setFiltroEt(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-blue-300">
            <option value="">Todas</option>
            {ets.map(et => <option key={et._id} value={et._id}>{et.codigo}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">Trimestre</label>
          <select value={filtroTrim} onChange={e => setFiltroTrim(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-blue-300">
            <option value="">Todos</option>
            {['1T','2T','3T','4T'].map(t => <option key={t}>{t}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">Año</label>
          <input type="number" value={filtroAnio} onChange={e => setFiltroAnio(e.target.value)}
            placeholder="2025" min="2020" max="2099"
            className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm w-24 focus:outline-none focus:ring-1 focus:ring-blue-300" />
        </div>
        <button onClick={cargar}
          className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg">
          Filtrar
        </button>
      </div>

      {/* Tabla */}
      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-gray-500">Cargando…</div>
        ) : evaluacionesVisibles.length === 0 ? (
          <div className="p-8 text-center text-gray-400 italic">
            {evaluaciones.length === 0
              ? 'No hay evaluaciones registradas'
              : 'No hay evaluaciones para tu sector asignado'}
          </div>
        ) : (
          <table className="w-full text-sm border-collapse">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-left px-4 py-3 font-semibold text-gray-600">ET</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-600">Trimestre</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-600">Áreas</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-600">Sitio</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-600">Evaluador</th>
                <th className="text-center px-4 py-3 font-semibold text-gray-600">Prest.</th>
                <th className="text-left px-4 py-3 font-semibold text-gray-600">Nota / Clasif.</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {evaluacionesVisibles.map(ev => (
                <tr key={ev._id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <span className="font-mono text-blue-700 font-bold">{ev.etId?.codigo}</span>
                    <div className="text-xs text-gray-500 truncate max-w-[140px]">{ev.etId?.nombre}</div>
                  </td>
                  <td className="px-4 py-3">
                    <BadgeTrimestre trimestre={ev.trimestre} />
                    <span className="text-xs text-gray-500 ml-1">{ev.anio}</span>
                  </td>
                  <td className="px-4 py-3 text-gray-600 text-xs">
                    {(ev.areas?.length ? ev.areas : ev.area ? [ev.area] : []).join(' + ') || '—'}
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-600">
                    {ev.sitio || <span className="text-gray-300">—</span>}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <div className="font-medium text-gray-800">{ev.userId?.nombre || '—'}</div>
                    {ev.userId?.area && <div className="text-gray-400">{ev.userId.area}</div>}
                  </td>
                  <td className="px-4 py-3 text-center text-sm font-medium text-gray-700">
                    {ev.cantidadPrestaciones || 1}
                  </td>
                  <td className="px-4 py-3">
                    <BadgeNota nota={ev.nota_final} />
                    {(() => { const c = clasificacionABC(ev.nota_final); return c ? (
                      <span className={`mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded border text-xs font-bold ${c.cls}`}>
                        {c.letra} · {c.label}
                      </span>
                    ) : null })()}
                    {ev.accion?.tipo && (
                      <div className="mt-1 text-xs text-red-600 font-medium">📋 Acción documentada</div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      <button onClick={() => setDetalle(ev)} className="text-xs text-blue-600 hover:underline">Detalle</button>
                      <button onClick={() => verResumenAnual(ev.etId?._id, ev.anio)} className="text-xs text-teal-600 hover:underline">Anual</button>
                      {puedeEditar(ev) && (
                        <button onClick={() => setEditando(ev)} className="text-xs text-orange-600 hover:underline font-semibold">Editar</button>
                      )}
                      {tieneRol('admin') && (
                        <button
                          onClick={() => { setErrorEliminar(null); setEliminando(ev) }}
                          className="text-xs text-red-600 hover:underline font-semibold"
                        >
                          Eliminar
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Modal detalle */}
      {detalle && (
        <ModalDetalle ev={detalle} onClose={() => setDetalle(null)} />
      )}

      {/* Modal editar */}
      {editando && (
        <ModalEditarServicio
          ev={editando}
          usuarios={usuarios}
          esAdmin={tieneRol('admin')}
          onClose={() => setEditando(null)}
          onGuardado={evActualizado => {
            setEvaluaciones(prev => prev.map(e => e._id === evActualizado._id ? evActualizado : e))
            setEditando(null)
          }}
        />
      )}

      {/* Modal confirmar eliminación (solo admin) */}
      {eliminando && (
        <ModalConfirmarEliminar
          titulo="¿Eliminar evaluación de servicio?"
          detalle={`${eliminando.etId?.codigo || 'ET'}${eliminando.etId?.nombre ? ` — ${eliminando.etId.nombre}` : ''} · ${eliminando.trimestre} ${eliminando.anio}`}
          error={errorEliminar}
          eliminando={borrando}
          onCancelar={() => { if (!borrando) setEliminando(null) }}
          onConfirmar={confirmarEliminar}
        />
      )}

      {/* Modal resumen anual */}
      {resumen && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg">
            <div className="p-5 border-b border-gray-200 flex justify-between">
              <div>
                <h2 className="text-lg font-bold">Resumen Anual {resumen.anio}</h2>
                <p className="text-sm text-gray-500">{resumen.etCodigo} — {resumen.etNombre}</p>
              </div>
              <button onClick={() => setResumen(null)} className="text-gray-400 hover:text-gray-700 text-2xl leading-none">×</button>
            </div>
            <div className="p-5 space-y-4">
              <div className="grid grid-cols-4 gap-3">
                {['1T','2T','3T','4T'].map(t => (
                  <div key={t} className="text-center bg-gray-50 rounded-xl p-3 border border-gray-200">
                    <div className="text-xs text-gray-500 mb-1">{t}</div>
                    <div className={`text-xl font-bold ${resumen.porTrimestre[t] !== null ? (resumen.porTrimestre[t] >= 4 ? 'text-green-600' : resumen.porTrimestre[t] >= 3 ? 'text-amber-600' : 'text-red-600') : 'text-gray-300'}`}>
                      {resumen.porTrimestre[t] !== null ? resumen.porTrimestre[t]?.toFixed(2) : '—'}
                    </div>
                    {resumen.prestacionesPorTrim?.[t] !== null && resumen.prestacionesPorTrim?.[t] !== undefined && (
                      <div className="text-xs text-gray-400 mt-1">{resumen.prestacionesPorTrim[t]} prest.</div>
                    )}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="text-center bg-blue-50 rounded-xl p-4 border border-blue-200">
                  <div className="text-xs text-blue-600 mb-1 uppercase tracking-wide">Promedio Anual</div>
                  <div className={`text-3xl font-bold ${resumen.promedio_anual >= 4 ? 'text-green-600' : resumen.promedio_anual >= 3 ? 'text-amber-600' : 'text-red-600'}`}>
                    {resumen.promedio_anual !== null ? resumen.promedio_anual.toFixed(2) : '—'}
                  </div>
                  <BadgeNota nota={resumen.promedio_anual} />
                </div>
                <div className="text-center bg-indigo-50 rounded-xl p-4 border border-indigo-200">
                  <div className="text-xs text-indigo-600 mb-1 uppercase tracking-wide">Desempeño Ponderado</div>
                  <div className={`text-3xl font-bold ${(resumen.promedio_ponderado || 0) >= 4 ? 'text-green-600' : (resumen.promedio_ponderado || 0) >= 3 ? 'text-amber-600' : 'text-red-600'}`}>
                    {resumen.promedio_ponderado !== null ? resumen.promedio_ponderado?.toFixed(2) : '—'}
                  </div>
                  {(() => { const c = clasificacionABC(resumen.promedio_ponderado); return c ? (
                    <span className={`inline-flex items-center gap-1 mt-1 px-2.5 py-0.5 rounded border text-sm font-bold ${c.cls}`}>
                      Clasificación {c.letra} — {c.label}
                    </span>
                  ) : null })()}
                  <div className="text-xs text-indigo-500 mt-1">{resumen.totalPrestaciones || 0} prestaciones totales</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Modal detalle (solo lectura) ──────────────────────────────
function ModalDetalle({ ev, onClose }) {
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[85vh] overflow-y-auto">
        <div className="p-5 border-b border-gray-200 flex justify-between sticky top-0 bg-white">
          <div>
            <h2 className="text-lg font-bold">{ev.etId?.codigo} · {ev.trimestre} {ev.anio}</h2>
            <p className="text-sm text-gray-500">
              {ev.etId?.nombre} · {(ev.areas?.length ? ev.areas : ev.area ? [ev.area] : []).join(' + ') || '—'}
              {ev.sitio && <span className="ml-2 text-blue-600 font-medium">· {ev.sitio}</span>}
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700 text-2xl leading-none">×</button>
        </div>
        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <BadgeNota nota={ev.nota_final} />
              {(() => { const c = clasificacionABC(ev.nota_final); return c ? (
                <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border text-sm font-bold ${c.cls}`}>
                  Clasificación {c.letra} — {c.label}
                </span>
              ) : null })()}
            </div>
            <div className="text-right text-xs text-gray-500">
              <div>Evaluado por: <strong>{ev.userId?.nombre}</strong></div>
              <div className="text-gray-400">{ev.cantidadPrestaciones || 1} prestación(es) en el período</div>
            </div>
          </div>
          {ev.obs && <p className="text-sm text-gray-600 italic bg-gray-50 p-3 rounded-lg">"{ev.obs}"</p>}
          {ev.accion?.tipo && (
            <div className="border border-red-200 bg-red-50 rounded-lg p-3 space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-red-800">
                <span>📋</span>
                <span>Acción documentada — {ACCION_TIPOS.find(t => t.value === ev.accion.tipo)?.label}</span>
                <span className={`ml-auto text-xs px-2 py-0.5 rounded-full font-medium ${ev.accion.estado === 'cerrada' ? 'bg-green-100 text-green-700' : ev.accion.estado === 'en_curso' ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-600'}`}>
                  {ACCION_ESTADOS.find(e => e.value === ev.accion.estado)?.label || ev.accion.estado}
                </span>
              </div>
              {ev.accion.descripcion && <p className="text-xs text-red-700">{ev.accion.descripcion}</p>}
              <div className="flex gap-4 text-xs text-gray-500">
                {ev.accion.responsable && <span>Responsable: <strong>{ev.accion.responsable}</strong></span>}
                {ev.accion.fechaImpl && <span>Fecha impl.: <strong>{new Date(ev.accion.fechaImpl).toLocaleDateString('es-AR')}</strong></span>}
              </div>
            </div>
          )}
          <table className="w-full text-sm border-collapse">
            <thead className="bg-gray-50">
              <tr>
                <th className="text-left px-3 py-2 font-semibold text-gray-600 border-b border-gray-200">N°</th>
                <th className="text-left px-3 py-2 font-semibold text-gray-600 border-b border-gray-200">Ítem</th>
                <th className="text-center px-3 py-2 font-semibold text-gray-600 border-b border-gray-200">Pond.</th>
                <th className="text-center px-3 py-2 font-semibold text-gray-600 border-b border-gray-200">Puntaje</th>
                <th className="text-center px-3 py-2 font-semibold text-gray-600 border-b border-gray-200">Subtotal</th>
                <th className="text-left px-3 py-2 font-semibold text-gray-600 border-b border-gray-200">Obs.</th>
              </tr>
            </thead>
            <tbody>
              {ev.items.map(it => (
                <tr key={it.n} className="border-b border-gray-100">
                  <td className="px-3 py-2 text-gray-500">{it.n}</td>
                  <td className="px-3 py-2">{it.desc}</td>
                  <td className="px-3 py-2 text-center text-gray-500">{(it.ponderacion*100).toFixed(0)}%</td>
                  <td className="px-3 py-2 text-center font-bold">
                    <span className={it.puntaje >= 4 ? 'text-green-600' : it.puntaje >= 3 ? 'text-amber-600' : 'text-red-600'}>
                      {it.puntaje}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-center text-gray-600">{(it.puntaje * it.ponderacion).toFixed(2)}</td>
                  <td className="px-3 py-2 text-gray-500 text-xs">{it.obs || '—'}</td>
                </tr>
              ))}
              <tr className="bg-gray-50 font-bold">
                <td colSpan={4} className="px-3 py-2 text-right text-gray-700">NOTA FINAL</td>
                <td className="px-3 py-2 text-center text-lg">{ev.nota_final?.toFixed(2)}</td>
                <td />
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

// ── Modal editar servicio ─────────────────────────────────────
function ModalEditarServicio({ ev, onClose, onGuardado, usuarios = [], esAdmin = false }) {
  const [trimestre, setTrimestre] = useState(ev.trimestre)
  const [anio, setAnio]           = useState(ev.anio)
  const [areas, setAreas]         = useState(ev.areas?.length ? ev.areas : ev.area ? [ev.area] : [])
  const [sitio, setSitio]         = useState(ev.sitio || '')
  const [obs, setObs]             = useState(ev.obs || '')
  const [userId, setUserId]       = useState(ev.userId?._id || ev.userId || '')
  const [cantidadPrestaciones, setCantidadPrestaciones] = useState(ev.cantidadPrestaciones || 1)
  const [accion, setAccion]       = useState(ev.accion || { tipo: '', descripcion: '', fechaImpl: '', responsable: '', estado: 'pendiente' })
  const [puntajes, setPuntajes]   = useState(Object.fromEntries(ev.items.map(it => [it.n, it.puntaje])))
  const [obsItems, setObsItems]   = useState(Object.fromEntries(ev.items.map(it => [it.n, it.obs || ''])))
  const [saving, setSaving]       = useState(false)
  const [error, setError]         = useState(null)

  const notaPreview = ev.items.every(it => puntajes[it.n] !== undefined)
    ? ev.items.reduce((s, it) => s + puntajes[it.n] * it.ponderacion, 0)
    : null

  const handleGuardar = async () => {
    const faltantes = ev.items.filter(it => puntajes[it.n] === undefined)
    if (faltantes.length) return setError(`Faltan puntuar ${faltantes.length} ítem(s)`)
    setSaving(true)
    setError(null)
    try {
      const items = ev.items.map(it => ({
        n: it.n, desc: it.desc,
        puntaje: puntajes[it.n],
        ponderacion: it.ponderacion,
        obs: obsItems[it.n] || ''
      }))
      const payload = { trimestre, anio, areas, sitio, obs, items, cantidadPrestaciones }
      if (accion.tipo) payload.accion = accion
      if (esAdmin && userId) payload.userId = userId
      const r = await api.put(`/evaluaciones/${ev._id}`, payload)
      onGuardado({ ...ev, ...r.data })
    } catch (e) {
      setError(e.response?.data?.error || 'Error al guardar')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="p-5 border-b border-gray-200 flex justify-between sticky top-0 bg-white z-10">
          <div>
            <h2 className="text-lg font-bold text-orange-700">✏️ Editar evaluación</h2>
            <p className="text-sm text-gray-500">{ev.etId?.codigo} — {ev.etId?.nombre}</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700 text-2xl leading-none">×</button>
        </div>

        <div className="p-5 space-y-5">
          {error && <div className="p-3 bg-red-50 text-red-700 text-sm rounded-lg border border-red-200">{error}</div>}

          {/* Evaluador — solo admin */}
          {esAdmin && usuarios.length > 0 && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Evaluador</label>
              <select value={userId} onChange={e => setUserId(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300">
                <option value="">— Sin cambiar —</option>
                {usuarios.filter(u => u.activo).map(u => (
                  <option key={u._id} value={u._id}>
                    {u.nombre}{u.area ? ` — ${u.area}` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Trimestre + Año */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Trimestre</label>
              <div className="grid grid-cols-4 gap-1">
                {TRIMESTRES.map(t => (
                  <button key={t} type="button" onClick={() => setTrimestre(t)}
                    className={`py-1.5 text-sm rounded-lg border font-medium transition-colors ${trimestre === t ? 'bg-blue-600 text-white border-blue-600' : 'border-gray-300 text-gray-700 hover:border-blue-400'}`}>
                    {t}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Año</label>
              <input type="number" value={anio} onChange={e => setAnio(Number(e.target.value))} min="2020" max="2099"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
            </div>
          </div>

          {/* Áreas */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Área(s) evaluadora(s)</label>
            <AreasSelector value={areas} onChange={setAreas} />
          </div>

          {/* Sitio */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Sitio
              {sitio && <span className="ml-2 text-xs text-blue-600 font-normal">{sitio}</span>}
            </label>
            <div className="flex flex-wrap gap-2">
              {['Dock Sud', 'Bernal', 'Berazategui', 'Quilmes', 'Hudson', 'Samborombón'].map(s => (
                <button key={s} type="button" onClick={() => setSitio(sitio === s ? '' : s)}
                  className={`px-3 py-1.5 text-sm rounded-lg border font-medium transition-colors ${sitio === s ? 'bg-blue-600 text-white border-blue-600' : 'border-gray-300 text-gray-700 hover:border-blue-400'}`}>
                  {s}
                </button>
              ))}
            </div>
          </div>

          {/* Observaciones */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Observaciones generales</label>
            <textarea value={obs} onChange={e => setObs(e.target.value)} rows={2}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300 resize-none" />
          </div>

          {/* Cantidad de prestaciones */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Prestaciones recibidas en el período
              <span className="ml-1 text-xs text-gray-400 font-normal">(veces que prestó el servicio/entregó el producto)</span>
            </label>
            <input type="number" value={cantidadPrestaciones}
              onChange={e => setCantidadPrestaciones(Math.max(1, Number(e.target.value)))}
              min="1" step="1"
              className="w-28 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300" />
          </div>

          {/* Ítems */}
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">Puntajes por ítem</h3>
              {notaPreview !== null && (
                <span className={`text-sm font-bold ${notaPreview >= 4 ? 'text-green-600' : notaPreview >= 3 ? 'text-amber-600' : 'text-red-600'}`}>
                  Nota: {notaPreview.toFixed(2)}
                </span>
              )}
            </div>
            {ev.items.map(it => (
              <div key={it.n} className="border border-gray-200 rounded-lg p-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1">
                    <span className="text-xs text-gray-400 mr-1">#{it.n}</span>
                    <span className="text-sm font-medium">{it.desc}</span>
                    <span className="ml-2 text-xs text-gray-400">({(it.ponderacion*100).toFixed(0)}%)</span>
                  </div>
                  {puntajes[it.n] !== undefined && (
                    <span className="text-xs text-gray-500 shrink-0">
                      Sub: {(puntajes[it.n] * it.ponderacion).toFixed(2)}
                    </span>
                  )}
                </div>
                <PuntajeSelector size="sm" valor={puntajes[it.n]} onChange={v => setPuntajes(p => ({...p, [it.n]: v}))} />
                <input type="text" placeholder="Observación del ítem…" value={obsItems[it.n] || ''}
                  onChange={e => setObsItems(o => ({...o, [it.n]: e.target.value}))}
                  className="w-full text-xs border border-gray-200 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-400" />
              </div>
            ))}
          </div>

          {/* Acción documentada */}
          {(() => {
            const nota = notaPreview
            const mostrar = nota !== null && nota < 3
            const tieneAccion = !!accion.tipo
            if (!mostrar && !tieneAccion) return null
            return (
              <div className={`border-2 rounded-xl p-4 space-y-3 ${mostrar ? 'border-red-300 bg-red-50' : 'border-gray-200 bg-gray-50'}`}>
                <div className="flex items-center gap-2">
                  <span>{mostrar ? '⚠️' : '📋'}</span>
                  <h3 className={`text-sm font-semibold ${mostrar ? 'text-red-800' : 'text-gray-700'}`}>
                    Acción documentada {mostrar ? '— requerida por Clasificación C' : ''}
                  </h3>
                </div>
                <div className="flex flex-wrap gap-2">
                  {ACCION_TIPOS.map(t => (
                    <button key={t.value} type="button" onClick={() => setAccion(a => ({ ...a, tipo: t.value }))}
                      className={`px-3 py-1 text-xs rounded-lg border font-medium transition-colors ${accion.tipo === t.value ? 'bg-red-600 text-white border-red-600' : 'border-gray-300 text-gray-700 hover:border-red-400'}`}>
                      {t.label}
                    </button>
                  ))}
                  {accion.tipo && <button type="button" onClick={() => setAccion(a => ({ ...a, tipo: '' }))}
                    className="text-xs text-gray-400 hover:text-gray-600">✕ quitar</button>}
                </div>
                {accion.tipo && (
                  <>
                    <textarea value={accion.descripcion || ''} onChange={e => setAccion(a => ({ ...a, descripcion: e.target.value }))}
                      rows={2} placeholder="Descripción de la acción…"
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-red-300 resize-none" />
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-gray-500 mb-1">Responsable</label>
                        <input type="text" value={accion.responsable || ''} onChange={e => setAccion(a => ({ ...a, responsable: e.target.value }))}
                          placeholder="Nombre o área…"
                          className="w-full border border-gray-300 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-red-300" />
                      </div>
                      <div>
                        <label className="block text-xs text-gray-500 mb-1">Fecha de implementación</label>
                        <input type="date" value={accion.fechaImpl ? accion.fechaImpl.substring(0,10) : ''} onChange={e => setAccion(a => ({ ...a, fechaImpl: e.target.value }))}
                          className="w-full border border-gray-300 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-red-300" />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">Estado de la acción</label>
                      <div className="flex gap-2">
                        {ACCION_ESTADOS.map(s => (
                          <button key={s.value} type="button" onClick={() => setAccion(a => ({ ...a, estado: s.value }))}
                            className={`px-3 py-1 text-xs rounded-lg border font-medium transition-colors ${accion.estado === s.value ? 'bg-blue-600 text-white border-blue-600' : 'border-gray-300 text-gray-700 hover:border-blue-400'}`}>
                            {s.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )
          })()}
        </div>

        <div className="p-5 border-t border-gray-200 flex justify-end gap-3 sticky bottom-0 bg-white">
          <button onClick={onClose} className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm">
            Cancelar
          </button>
          <button onClick={handleGuardar} disabled={saving}
            className="px-6 py-2 bg-orange-600 hover:bg-orange-700 text-white font-medium rounded-lg text-sm disabled:opacity-50">
            {saving ? 'Guardando…' : 'Guardar cambios'}
          </button>
        </div>
      </div>
    </div>
  )
}
