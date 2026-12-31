import { useState } from 'react'
import { FinancialOverview } from './components/FinancialOverview'
import { PeriodCard } from './components/PeriodCard'
import { PeriodDialog, DeletePeriodsDialog } from './components/PeriodDialog'
import { comparePeriods } from './domain/periodActions'
import type { Period } from './domain/finance'
import { MovementDialog } from './components/MovementDialog'
import type { Editor } from './components/MovementDialog'
import { PeriodSummary } from './components/PeriodSummary'
import { readRange, SettingsDialog } from './components/SettingsDialog'
import type { Settings } from './components/SettingsDialog'
import { calculateBalances } from './domain/finance'
import { exportCsv } from './domain/exportCsv'
import { useFinance } from './hooks/useFinance'
import { availableMonths, defaultMonth, monthName, summarize } from './domain/report'
import type { ReportRange } from './domain/report'

function App() {
  const finance = useFinance()
  const { state } = finance
  const [editor, setEditor] = useState<Editor | null>(null)
  const [query, setQuery] = useState('')
  const [range, setRange] = useState(readRange)
  const [start, setStart] = useState(0)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [periodEditor, setPeriodEditor] = useState<{ sourceId?: string } | null>(null)
  const [deleteSelection, setDeleteSelection] = useState<string[] | null>(null)
  const [reportRange, setReportRange] = useState<ReportRange>('month')
  const [reportMonth, setReportMonth] = useState('')
  const balances = calculateBalances(state.periods, state.initial)
  const months = availableMonths(balances)
  const anchor = months.includes(reportMonth) ? reportMonth : defaultMonth(months)
  const report = summarize(balances, anchor, reportRange)
  const monthly = new Map<string, number>()
  for (const balance of balances) {
    const key = balance.p.id.slice(0, 7)
    monthly.set(key, (monthly.get(key) ?? 0) + balance.net)
  }
  const count = range === 'all' ? balances.length : Number(range)
  const offset = Math.min(start, Math.max(0, balances.length - count))
  const visible = balances.slice(offset, offset + count)
  const first = state.periods[0]
  const canSetFirst = state.periods.length === 1 && first.income === null && first.items.length === 0

  function createPeriods(created: Period[]) {
    const combined = [...state.periods, ...created].sort(comparePeriods)
    const index = combined.findIndex(p => p.id === created[0].id)
    finance.addPeriods(created)
    if (range !== 'all') setStart(Math.max(0, Math.min(index, combined.length - count)))
    setReportMonth(created[0].id.slice(0, 7))
    setPeriodEditor(null)
  }

  function deletePeriods(ids: string[]) {
    finance.deletePeriods(ids)
    const remaining = state.periods.filter(p => !ids.includes(p.id))
    if (range !== 'all') setStart(Math.min(offset, Math.max(0, remaining.length - count)))
    if (reportMonth && !remaining.some(p => p.id.startsWith(reportMonth + '-'))) setReportMonth('')
    setDeleteSelection(null)
  }

  function applySettings(settings: Settings) {
    finance.updateSettings(settings.initial, settings.frequency, settings.categories, settings.firstId)
    if (settings.range !== range) {
      setRange(settings.range)
      setStart(0)
    }
    setSettingsOpen(false)
  }

  if (!finance.ready) {
    return (
      <main className="startup" aria-busy={!finance.error}>
        {finance.error ? (
          <div className="startup-content">
            <h2>No se pudo iniciar el programa.</h2>
            <p className="sub" role="alert">{finance.error}</p>
            <button onClick={finance.retry}>Reintentar</button>
          </div>
        ) : (
          <div className="startup-content" role="status" aria-live="polite">
            <span className="startup-spinner" aria-hidden="true"/>
            <p>Estamos iniciando el programa…</p>
          </div>
        )}
      </main>
    )
  }

  return (
    <div className="shell">
      <main className="main">
        <header className="head" id="overview">
          <div>
            <div className="eyebrow">Mi espacio financiero</div>
            <h1>Planifica tu dinero.</h1>
            <p className={'save-status' + (finance.error ? ' negative' : finance.saving ? '' : ' positive')} role="status">
              {finance.error ? 'Sin guardar' : finance.saving ? 'Guardando…' : 'Guardado en PostgreSQL'}
            </p>
          </div>
          <div className="actions">
            <button disabled={finance.busy} onClick={finance.refresh}>↻ Actualizar datos</button>
            <button onClick={() => exportCsv(state.periods, state.initial)}>↓ Exportar CSV</button>
            <button className="primary" disabled={!visible.length} onClick={() => setEditor({ periodId: visible[0].p.id })}>
              ＋ Movimiento
            </button>
            <button className="settings-trigger" title="Configuración" aria-label="Configuración"
              aria-haspopup="dialog" onClick={() => setSettingsOpen(true)}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
                strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9.5 3.8 10 2h4l.5 1.8.6 1.3 1.8 1 1.5-.2 1.7-.5 2 3.5-1.3 1.3-1 1.1v1.4l1 1.1 1.3 1.3-2 3.5-1.7-.5-1.5-.2-1.8 1-.6 1.3L14 22h-4l-.5-1.8-.6-1.3-1.8-1-1.5.2-1.7.5-2-3.5 1.3-1.3 1-1.1v-1.4l-1-1.1-1.3-1.3 2-3.5 1.7.5 1.5.2 1.8-1z"/>
                <circle cx="12" cy="12" r="3.2"/>
              </svg>
            </button>
          </div>
        </header>
        {finance.error && (
          <div className="notice" role="alert">
            <span>{finance.error} · Conserva esta pestaña abierta hasta guardar o exportar.</span>
            <button onClick={finance.retry}>Reintentar</button>
          </div>
        )}
        <section className="report-section" aria-label="Resumen financiero">
          <div className="report-header">
            <div><h2>Resumen financiero</h2><p className="sub">{report.label}</p></div>
            <div className="report-controls">
              <div className="report-segments" aria-label="Rango del resumen">
                {([['month', 'Mensual'], ['semester', 'Semestral'], ['year', 'Anual']] as const).map(([value, label]) => (
                  <button key={value} aria-pressed={reportRange === value} onClick={() => setReportRange(value)}>{label}</button>
                ))}
              </div>
              <select className="search report-month" aria-label="Mes de referencia" value={months.length ? anchor : ''} disabled={!months.length}
                onChange={event => setReportMonth(event.target.value)}>
                {!months.length && <option value="">Sin períodos</option>}
                {months.map(key => <option key={key} value={key}>{monthName(key)}</option>)}
              </select>
            </div>
          </div>
          <FinancialOverview report={report} categories={state.categories} balances={balances} anchor={anchor} trackedConcepts={state.trackedConcepts} />
        </section>
        <section className="section" id="planning">
          <div className="sectionhead">
            <h2>Planificación de pagos</h2>
            <div className="actions">
              <input className="search" type="search" aria-label="Buscar concepto" placeholder="Buscar concepto…"
                value={query} onChange={event => setQuery(event.target.value)} />
              <button aria-label="Período anterior" disabled={offset === 0} onClick={() => setStart(offset - 1)}>‹</button>
              <button aria-label="Período siguiente" disabled={offset + count >= balances.length} onClick={() => setStart(offset + 1)}>›</button>
              <button onClick={() => setDeleteSelection([])} disabled={!state.periods.length}>Eliminar períodos</button>
              <button className="primary" onClick={() => setPeriodEditor({})}>＋ Período</button>
            </div>
          </div>
          <div className="board">
            {visible.map(x => (
              <PeriodCard key={x.p.id} balance={x} query={query.trim().toLowerCase()}
                month={monthly.get(x.p.id.slice(0, 7))}
                onIncome={value => finance.setIncome(x.p.id, value)}
                onToggle={id => finance.togglePaid(x.p.id, id)}
                onEdit={item => setEditor({ periodId: x.p.id, item })}
                onAdd={() => setEditor({ periodId: x.p.id })}
                onDuplicate={() => setPeriodEditor({ sourceId: x.p.id })}
                onDelete={() => setDeleteSelection([x.p.id])} />
            ))}
          </div>
          {!state.periods.length && (
            <div className="panel planning-empty">
              <h3>Sin períodos planificados</h3>
              <button className="primary" onClick={() => setPeriodEditor({})}>＋ Crear período</button>
            </div>
          )}
          <div className="legend">
            <span><i style={{ background: '#31956c' }}/>Pagado</span>
            <span><i style={{ background: '#d2dce1' }}/>Pendiente</span>
            <span><i style={{ background: '#e8c77b' }}/>Monto por definir</span>
            <span>Los filtros no cambian los totales proyectados.</span>
          </div>
        </section>
        <PeriodSummary balances={report.rows} label={report.label} />
      </main>
      {periodEditor && (
        <PeriodDialog periods={state.periods} frequency={state.frequency} sourceId={periodEditor.sourceId}
          onCreate={createPeriods} onClose={() => setPeriodEditor(null)} />
      )}
      {deleteSelection !== null && (
        <DeletePeriodsDialog periods={state.periods} initialIds={deleteSelection}
          onDelete={deletePeriods} onClose={() => setDeleteSelection(null)} />
      )}
      {settingsOpen && (
        <SettingsDialog initial={state.initial} frequency={state.frequency} range={range}
          categories={state.categories}
          first={canSetFirst ? first : undefined} onSave={applySettings} onClose={() => setSettingsOpen(false)} />
      )}
      {editor && (
        <MovementDialog editor={editor} periods={state.periods} categories={state.categories} trackedConcepts={state.trackedConcepts} onClose={() => setEditor(null)}
          onSave={finance.saveMovement} onDelete={finance.deleteMovement} />
      )}
    </div>
  )
}

export default App
