import { useEffect, useState } from 'react';
import {
  Activity,
  LayoutDashboard,
  Route,
  FlaskConical,
  Layers,
  Box,
  ClipboardCheck,
  BarChart3,
  ShieldAlert,
  SlidersHorizontal,
  FileText,
  Settings,
  Download,
  Upload,
  Plus,
  X,
  Check,
  MapPin,
  ChevronDown,
  RotateCcw,
  Search,
  ArrowUpRight,
  HardHat,
} from 'lucide-react';
import {
  Project,
  Test,
  Lot,
  Rule,
  NCR,
  demonstration,
  layers,
  states,
  coverage,
  lotStatus,
  lotLabel,
  required,
  failureStats,
  ncrStages,
  transition,
  validateLot,
} from './model';
import { chainage, parseChainage, randomPositions, stats, ageDays } from './engineering';
import { csv, download, importCSV, validateProject, validateRule, report, template } from './io';
import { Badge, Chart } from './components';
import Laboratory from './Laboratory';
const nav = [
  ['Overview', LayoutDashboard],
  ['Corridor quality', Route],
  ['Soil laboratory', FlaskConical],
  ['Aggregate laboratory', Layers],
  ['Concrete laboratory', Box],
  ['Sampling & inspections', ClipboardCheck],
  ['Quality analytics', BarChart3],
  ['Nonconformities', ShieldAlert],
  ['Criteria & reports', SlidersHorizontal],
  ['Project setup', Settings],
] as const;
const key = 'pavecheck-project-v1';
let loadWarning = '';
function load() {
  try {
    const s = localStorage.getItem(key);
    if (s) return validateProject(JSON.parse(s));
  } catch (e) {
    loadWarning = `Saved data could not be loaded: ${(e as Error).message}. Export a backup regularly.`;
  }
  return demonstration();
}
export default function App() {
  const [p, setP] = useState<Project>(load);
  const [page, setPage] = useState('Overview');
  const [cw, setCw] = useState('L');
  const [layer, setLayer] = useState('All layers');
  const [source, setSource] = useState('All sources');
  const [query, setQuery] = useState('');
  const [lab, setLab] = useState('All laboratories');
  const [metric, setMetric] = useState('All test types');
  const [state, setState] = useState('All states');
  const [from, setFrom] = useState('2026-01-01');
  const [to, setTo] = useState('2026-12-31');
  const [start, setStart] = useState('0+000');
  const [end, setEnd] = useState('1+000');
  const [selected, setSelected] = useState<Lot | null>(null);
  const [detail, setDetail] = useState<Test | null>(null);
  const [notice, setNotice] = useState(loadWarning);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState('');
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(p));
    } catch (e) {
      setNotice('Browser storage is unavailable or full. Export project JSON to keep your work.');
    }
  }, [p]);
  const change = (next: Project) => setP(next);
  const announce = (s: string) => setNotice(s);
  const lots = p.lots.filter(
    (l) =>
      l.carriageway === cw &&
      (layer === 'All layers' || l.layer === layer) &&
      (source === 'All sources' || l.source === source) &&
      l.end > safeChain(start, p.start) &&
      l.start < safeChain(end, p.end),
  );
  const tests = p.tests.filter(
    (t) =>
      lots.some((l) => l.id === t.lotId) &&
      (lab === 'All laboratories' || t.lab === lab) &&
      (metric === 'All test types' || t.metric === metric) &&
      (state === 'All states' || t.evaluation === state) &&
      t.date >= from &&
      t.date <= to &&
      `${t.id} ${t.metric} ${t.sample} ${t.source}`.toLowerCase().includes(query.toLowerCase()),
  );
  const ts = tests,
    constructed = lots.filter((l) => l.constructed),
    ready = lots.filter((l) => lotStatus(p, l) === 'Ready for review'),
    req = constructed.reduce((s, l) => s + required(l), 0),
    done = constructed.reduce((s, l) => s + Math.min(coverage(p, l).completed, required(l)), 0),
    openNcr = p.ncrs.filter((n) => n.status !== ncrStages[7] && lots.some((l) => l.id === n.lotId));
  function newNcr(t: Test) {
    if (p.ncrs.some((n) => n.testId === t.id)) {
      announce('This result already has a linked NCR.');
      setPage('Nonconformities');
      return;
    }
    const n: NCR = {
      id: `NCR-${Date.now()}`,
      lotId: t.lotId,
      testId: t.id,
      issue: `${t.metric}: ${t.value ?? 'missing'} ${t.unit}. ${t.evaluation}.`,
      action: '',
      responsible: 'Site engineer',
      status: ncrStages[0],
      created: new Date().toISOString().slice(0, 10),
      events: [
        {
          date: new Date().toISOString(),
          status: ncrStages[0],
          actor: 'Local site engineer',
          comment: 'Nonconformity recorded from inspection.',
        },
      ],
    };
    change({ ...p, ncrs: [...p.ncrs, n] });
    setDetail(null);
    setSelected(null);
    setPage('Nonconformities');
    announce(`Created ${n.id}. Original result retained.`);
  }
  function exportTests() {
    download(
      'pavecheck-tests.csv',
      csv(
        p.tests.map((t) => ({
          test_id: t.id,
          lot_id: t.lotId,
          chainage_m: t.chainage,
          carriageway: p.lots.find((l) => l.id === t.lotId)?.carriageway,
          layer: p.lots.find((l) => l.id === t.lotId)?.layer,
          test_type: t.metric,
          test_date: t.date,
          value: t.value,
          unit: t.unit,
          material_id: t.material,
          method_ref: t.method,
          source: t.source,
          sample_id: t.sample,
          location_id: t.location,
          condition: t.condition,
          evaluation: t.evaluation,
          rule_version: t.rule ? `${t.rule.id}@${t.rule.version}` : '',
          retest_of: t.retestOf || '',
          provenance: t.provenance,
        })),
      ),
      'text/csv',
    );
  }
  function runImport() {
    try {
      const next = importText.trim().startsWith('{')
        ? validateProject(JSON.parse(importText))
        : importCSV(p, importText);
      change(next);
      setImportOpen(false);
      setImportText('');
      announce('Import validated and saved.');
    } catch (e) {
      setImportError((e as Error).message);
    }
  }
  const filters = (
    <div className="filterbar">
      <div className="filter">
        <MapPin size={15} />
        <select aria-label="Carriageway" value={cw} onChange={(e) => setCw(e.target.value)}>
          <option value="L">Left carriageway</option>
          <option value="R">Right carriageway</option>
        </select>
      </div>
      <select aria-label="Layer filter" value={layer} onChange={(e) => setLayer(e.target.value)}>
        <option>All layers</option>
        {layers.map((l) => (
          <option key={l}>{l}</option>
        ))}
      </select>
      <select aria-label="Source filter" value={source} onChange={(e) => setSource(e.target.value)}>
        <option>All sources</option>
        {[...new Set(p.lots.map((l) => l.source))].map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
      <div className="range">
        <input
          aria-label="Start chainage"
          value={start}
          onChange={(e) => setStart(e.target.value)}
        />
        <span>to</span>
        <input aria-label="End chainage" value={end} onChange={(e) => setEnd(e.target.value)} />
      </div>
      <span className="filter-summary">{lots.length} lots in view</span>
    </div>
  );
  return (
    <div className="shell">
      <aside className="sidebar">
        <a
          className="brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            setPage('Overview');
          }}
        >
          <span className="brandmark">
            <Route size={26} />
          </span>
          <span>
            PaveCheck<small>HIGHWAY QUALITY ASSURANCE</small>
          </span>
        </a>
        <div className="workspace">
          <span className="project-icon">
            <HardHat size={20} />
          </span>
          <div>
            Karnataka corridor<small>Synthetic training project</small>
          </div>
          <ChevronDown size={16} />
        </div>
        <span className="nav-caption">WORKSPACE</span>
        <nav>
          {nav.map(([name, Icon], i) => (
            <button
              key={name}
              aria-label={name}
              title={name}
              className={page === name ? 'active' : ''}
              onClick={() => {
                setPage(name);
                setQuery('');
              }}
            >
              <Icon size={18} />
              <span>{name}</span>
              {i === 7 && <b>{p.ncrs.filter((n) => n.status !== ncrStages[7]).length}</b>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="training">
            <span className="training-icon">
              <FlaskConical size={18} />
            </span>
            <strong>Built for engineering review</strong>
            <p>
              Transparent calculations.
              <br />
              Traceable quality decisions.
            </p>
          </div>
          <div className="author">
            <span>DS</span>
            <div>
              Dipayan Sardar<small>Jadavpur University</small>
            </div>
          </div>
        </div>
      </aside>
      <main>
        <header className="topbar">
          <span>
            Workspace <span className="slash">/</span> <strong>{page}</strong>
          </span>
          <div>
            <span className="saved">
              <Check size={14} /> Saved in this browser
            </span>
            <span className="avatar">DS</span>
          </div>
        </header>
        <div className="content">
          <div className="page-heading">
            <div>
              <span className="eyebrow">
                PAVECHECK / {page === 'Overview' ? 'PROJECT INTELLIGENCE' : 'ENGINEERING WORKSPACE'}
              </span>
              <h1>{page === 'Overview' ? 'Project overview' : page}</h1>
              <p>
                {page === 'Overview'
                  ? 'A connected view of materials, inspections and corridor quality.'
                  : page.includes('laboratory')
                    ? 'From raw observations to traceable engineering results.'
                    : 'Manage evidence, investigate issues and document engineering decisions.'}
              </p>
            </div>
            <div className="actions">
              <button
                onClick={() => {
                  setImportOpen(true);
                  setImportError('');
                }}
              >
                <Upload size={16} />
                Import data
              </button>
              <button
                className="primary"
                onClick={() => download('PaveCheck-technical-report.html', report(p), 'text/html')}
              >
                <Download size={16} />
                Export report
              </button>
            </div>
          </div>
          <div className="project-banner">
            <div>
              <span className="pill">DEMONSTRATION PROJECT</span>
              <strong>{p.name}</strong>
              <span>
                Ch. {chainage(p.start)}–{chainage(p.end)} <i /> {p.width} m / carriageway <i /> Seed{' '}
                {p.seed}
              </span>
            </div>
            <span className="chip">Illustrative training criteria</span>
          </div>
          {notice && (
            <div role="status" className="toast">
              <span>{notice}</span>
              <button aria-label="Dismiss notification" onClick={() => setNotice('')}>
                <X size={16} />
              </button>
            </div>
          )}
          {['Overview', 'Corridor quality', 'Sampling & inspections', 'Quality analytics'].includes(
            page,
          ) && filters}
          {page === 'Overview' && (
            <>
              <div className="metrics">
                <Metric
                  title="CONSTRUCTED LOTS"
                  value={`${constructed.length}`}
                  sub={`of ${lots.length} planned lots`}
                  icon={<Layers size={20} />}
                  foot="Construction evidence recorded"
                />
                <Metric
                  title="READY FOR REVIEW"
                  value={`${ready.length}`}
                  sub="lots with required evidence"
                  icon={<ClipboardCheck size={20} />}
                  foot="All configured checks complete"
                  green
                />
                <Metric
                  title="SAMPLING COVERAGE"
                  value={`${req ? Math.round((done / req) * 100) : 0}%`}
                  sub={`${done} of ${req} required locations`}
                  icon={<Activity size={20} />}
                  foot={`${Math.max(0, req - done)} independent samples outstanding`}
                />
                <Metric
                  title="OPEN NONCONFORMITIES"
                  value={`${openNcr.length}`}
                  sub="requiring corrective action"
                  icon={<ShieldAlert size={20} />}
                  foot="Original results preserved"
                  red
                />
              </div>
              <div className="overview-grid">
                <section className="panel corridor-panel">
                  <div className="panel-head">
                    <div>
                      <span className="eyebrow">CORRIDOR EVIDENCE</span>
                      <h2>Quality along the alignment</h2>
                      <p>Choose a lot to inspect results and outstanding evidence.</p>
                    </div>
                    <button className="text-button" onClick={() => setPage('Corridor quality')}>
                      Full register <ArrowUpRight size={15} />
                    </button>
                  </div>
                  <Matrix p={p} lots={lots} onSelect={setSelected} />
                  <div className="panel-foot">
                    <span>
                      <MapPin size={14} /> {cw === 'L' ? 'Left' : 'Right'} carriageway · 100 m lots
                    </span>
                    <small>Ready for review is not construction release.</small>
                  </div>
                </section>
                <section className="panel section-panel">
                  <div className="panel-head">
                    <div>
                      <span className="eyebrow">LAYER EXPLORER</span>
                      <h2>Pavement cross-section</h2>
                    </div>
                    <Layers size={20} />
                  </div>
                  <div className="road-section">
                    <div className="road-top">
                      <span>Shoulder</span>
                      <b>Carriageway</b>
                      <span>Shoulder</span>
                    </div>
                    {[
                      'Wearing course',
                      'Bituminous base',
                      'WMM',
                      'GSB',
                      'Subgrade',
                      'Embankment',
                    ].map((l, i) => (
                      <button
                        key={l}
                        className={`stratum s${i}`}
                        onClick={() => {
                          if (layers.includes(l as (typeof layers)[number])) {
                            setLayer(l);
                            setPage('Corridor quality');
                          } else
                            announce(
                              'Bituminous layers shown for context. Optional asphalt calculator is in Concrete laboratory.',
                            );
                        }}
                      >
                        <span>{l}</span>
                        <span>{p.thickness[l]} mm</span>
                      </button>
                    ))}
                    <div className="ground">Natural ground / formation</div>
                  </div>
                  <p className="caption">Illustrative thicknesses · not a pavement design</p>
                </section>
              </div>
              <div className="overview-grid bottom-grid">
                <section className="panel">
                  <div className="panel-head">
                    <div>
                      <span className="eyebrow">ACTION QUEUE</span>
                      <h2>Needs your attention</h2>
                    </div>
                    <span className="chip">{openNcr.length} open NCRs</span>
                  </div>
                  {openNcr.slice(0, 3).map((n) => (
                    <button
                      className="attention"
                      key={n.id}
                      onClick={() => {
                        setPage('Nonconformities');
                      }}
                    >
                      <span className="attention-icon">
                        <ShieldAlert size={18} />
                      </span>
                      <span>
                        <strong>{n.issue}</strong>
                        <small>
                          {n.id} · {n.lotId} · {n.status}
                        </small>
                      </span>
                      <ArrowUpRight size={16} />
                    </button>
                  ))}
                  {constructed
                    .filter((l) => coverage(p, l).outstanding)
                    .slice(0, 2)
                    .map((l) => (
                      <button key={l.id} className="attention" onClick={() => setSelected(l)}>
                        <span className="attention-icon amber">
                          <ClipboardCheck size={18} />
                        </span>
                        <span>
                          <strong>Routine sampling incomplete</strong>
                          <small>
                            {l.id} · {coverage(p, l).outstanding} location outstanding
                          </small>
                        </span>
                        <ArrowUpRight size={16} />
                      </button>
                    ))}
                </section>
                <section className="panel">
                  <div className="panel-head">
                    <div>
                      <span className="eyebrow">LABORATORY ACTIVITY</span>
                      <h2>Recent test records</h2>
                    </div>
                    <button className="text-button" onClick={() => setPage('Corridor quality')}>
                      View all
                    </button>
                  </div>
                  <TestTable
                    tests={[...ts].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4)}
                    onSelect={setDetail}
                    compact
                  />
                </section>
              </div>
            </>
          )}
          {page === 'Corridor quality' && (
            <>
              <section className="panel">
                <div className="panel-head">
                  <div>
                    <h2>Chainage-wise quality register</h2>
                    <p>Every cell represents one layer and one construction lot.</p>
                  </div>
                  <Badge state={`${ready.length} Ready for review`} />
                </div>
                <Matrix p={p} lots={lots} onSelect={setSelected} />
              </section>
              <section className="panel">
                <div className="panel-head">
                  <h2>
                    Inspection records <span className="muted">({ts.length})</span>
                  </h2>
                  <div className="search">
                    <Search size={16} />
                    <input
                      aria-label="Search records"
                      placeholder="Search test, source or sample"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                  </div>
                </div>
                <div className="form-grid filters">
                  <label>
                    Laboratory
                    <select value={lab} onChange={(e) => setLab(e.target.value)}>
                      <option>All laboratories</option>
                      {[...new Set(p.tests.map((t) => t.lab))].map((l) => (
                        <option key={l}>{l}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Test type
                    <select value={metric} onChange={(e) => setMetric(e.target.value)}>
                      <option>All test types</option>
                      {[...new Set(p.tests.map((t) => t.metric))].map((l) => (
                        <option key={l}>{l}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    State
                    <select value={state} onChange={(e) => setState(e.target.value)}>
                      <option>All states</option>
                      {states.map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    From
                    <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
                  </label>
                  <label>
                    To
                    <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
                  </label>
                </div>
                <TestTable tests={ts} onSelect={setDetail} />
              </section>
            </>
          )}
          {page.includes('laboratory') && (
            <Laboratory key={page} p={p} onChange={change} category={page} onNotice={announce} />
          )}
          {page === 'Sampling & inspections' && (
            <Sampling p={p} lots={lots} onSelect={setSelected} onChange={change} />
          )}
          {page === 'Quality analytics' && <Analytics p={p} tests={ts} onSelect={setDetail} />}
          {page === 'Nonconformities' && (
            <NcrRegister
              p={p}
              onChange={change}
              onNotice={announce}
              onTest={setDetail}
              onNew={() => {
                setPage('Corridor quality');
                announce('Select a test record, then choose Create NCR.');
              }}
            />
          )}
          {page === 'Criteria & reports' && (
            <Criteria p={p} onChange={change} onNotice={announce} onTests={exportTests} />
          )}
          {page === 'Project setup' && <Setup p={p} onChange={change} onNotice={announce} />}
          <footer>
            <span>PaveCheck · Dipayan Sardar · Jadavpur University</span>
            <span>
              Synthetic training data. Preliminary QC records; engineering review required.
            </span>
          </footer>
        </div>
      </main>
      {selected && (
        <div className="modal-backdrop" onClick={() => setSelected(null)}>
          <section className="drawer" onClick={(e) => e.stopPropagation()}>
            <button className="close" aria-label="Close lot" onClick={() => setSelected(null)}>
              <X />
            </button>
            <span className="eyebrow">LOT EVIDENCE</span>
            <h1>{selected.id}</h1>
            <p>{lotLabel(selected)}</p>
            <Badge state={lotStatus(p, selected)} />
            <dl className="results">
              <div>
                <dt>Material source</dt>
                <dd>{selected.source}</dd>
              </div>
              <div>
                <dt>Material / sublot</dt>
                <dd>
                  {selected.material} / {selected.sublot}
                </dd>
              </div>
              <div>
                <dt>Constructed quantity</dt>
                <dd>
                  {selected.quantity} {selected.quantityUnit}
                </dd>
              </div>
              <div>
                <dt>Routine locations</dt>
                <dd>
                  {coverage(p, selected).completed} / {coverage(p, selected).required}
                </dd>
              </div>
            </dl>
            <div className="notice">
              Outstanding: {coverage(p, selected).outstanding} routine samples. Required metrics:{' '}
              {selected.requiredMetrics.join(', ')}. Review labels are not official acceptance.
            </div>
            <h2>Test evidence</h2>
            <TestTable
              tests={p.tests.filter((t) => t.lotId === selected.id)}
              onSelect={setDetail}
            />
            <h2>Corrective actions & history</h2>
            {p.ncrs
              .filter((n) => n.lotId === selected.id)
              .map((n) => (
                <div className="history" key={n.id}>
                  <strong>
                    {n.id} · {n.status}
                  </strong>
                  <p>{n.action || 'Corrective action not yet recorded.'}</p>
                  {n.events.map((e, i) => (
                    <p key={i}>
                      {e.date.slice(0, 10)} · {e.actor} · {e.status}: {e.comment}
                    </p>
                  ))}
                </div>
              ))}
            <h2>Construction record</h2>
            <p>
              {selected.constructed ? 'Constructed' : 'Not constructed'} · {selected.date} ·{' '}
              {selected.thickness} mm illustrative layer
            </p>
          </section>
        </div>
      )}
      {detail && (
        <div className="modal-backdrop top" onClick={() => setDetail(null)}>
          <section className="drawer" onClick={(e) => e.stopPropagation()}>
            <button className="close" aria-label="Close test" onClick={() => setDetail(null)}>
              <X />
            </button>
            <span className="eyebrow">TRACEABLE TEST RECORD</span>
            <h1>{detail.id}</h1>
            <h2>
              {detail.metric}: {detail.value?.toFixed(3) ?? 'No valid result'} {detail.unit}
            </h2>
            <Badge state={detail.evaluation} />
            <p>
              {detail.lotId} · {chainage(detail.chainage)} · {detail.date}
            </p>
            <p>
              {detail.provenance} · {detail.lab} · {detail.method} · {detail.condition}
            </p>
            <h2>Evaluation criterion</h2>
            {detail.rule ? (
              <p>
                {detail.rule.id} v{detail.rule.version} ·{' '}
                {detail.rule.lower !== null ? `minimum ${detail.rule.lower}` : ''}{' '}
                {detail.rule.upper !== null ? `maximum ${detail.rule.upper}` : ''} {detail.unit}
                <br />
                {detail.rule.source}
              </p>
            ) : (
              <p>No applicable criterion. Result is not accepted by this software.</p>
            )}
            <h2>Raw observations & calculation</h2>
            <pre>{JSON.stringify(detail.raw, null, 2)}</pre>
            {detail.invalidReason && <p className="error">{detail.invalidReason}</p>}
            {detail.retestOf && (
              <p>Retest linked to {detail.retestOf}; original result remains recorded.</p>
            )}
            <button className="primary" onClick={() => newNcr(detail)}>
              <Plus size={16} />
              Create NCR
            </button>
          </section>
        </div>
      )}
      {importOpen && (
        <div className="modal-backdrop">
          <section className="import-modal">
            <button
              className="close"
              aria-label="Close import"
              onClick={() => setImportOpen(false)}
            >
              <X />
            </button>
            <span className="eyebrow">VALIDATED DATA EXCHANGE</span>
            <h1>Import project or test records</h1>
            <p>
              CSV adds externally reported values. Project JSON replaces the active browser project
              after validation. Export a backup before replacement.
            </p>
            <div className="actions">
              <button onClick={() => download('PaveCheck-test-template.csv', template, 'text/csv')}>
                Download CSV template
              </button>
              <label className="file-input">
                Choose file
                <input
                  type="file"
                  accept=".csv,.json"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) setImportText(await f.text());
                  }}
                />
              </label>
            </div>
            <textarea
              aria-label="Import content"
              rows={12}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder="Paste CSV or portable project JSON"
            />
            {importError && (
              <pre className="error" role="alert">
                {importError}
              </pre>
            )}
            <button className="primary" onClick={runImport}>
              Validate and import
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
function safeChain(s: string, fallback: number) {
  try {
    return parseChainage(s);
  } catch {
    return fallback;
  }
}
function Metric({
  title,
  value,
  sub,
  icon,
  foot,
  green,
  red,
}: {
  title: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
  foot: string;
  green?: boolean;
  red?: boolean;
}) {
  return (
    <div className="metric-card">
      <div className="metric-top">
        <span>{title}</span>
        <span className={red ? 'red-icon' : green ? 'green-icon' : ''}>{icon}</span>
      </div>
      <div className="metric-value">{value}</div>
      <p>{sub}</p>
      <div className="metric-foot">{foot}</div>
    </div>
  );
}
function Matrix({ p, lots, onSelect }: { p: Project; lots: Lot[]; onSelect: (l: Lot) => void }) {
  const starts = [...new Set(lots.map((l) => l.start))].sort((a, b) => a - b);
  return (
    <div className="matrix-wrap">
      <div
        className="matrix"
        style={{ gridTemplateColumns: `110px repeat(${starts.length},minmax(45px,1fr))` }}
      >
        <div className="axis-title">LAYER / CH.</div>
        {starts.map((s) => (
          <div className="axis" key={s}>
            {chainage(s)}
          </div>
        ))}
        {layers.map((layer) => (
          <div className="matrix-row" key={layer}>
            <strong>{layer}</strong>
            {starts.map((start) => {
              const l = lots.find((l) => l.start === start && l.layer === layer);
              if (!l)
                return (
                  <div className="cell absent" key={start}>
                    —
                  </div>
                );
              const state = lotStatus(p, l),
                color =
                  state === 'Ready for review'
                    ? 'good'
                    : /NCR|Nonconforming/.test(state)
                      ? 'bad'
                      : state === 'Not constructed'
                        ? 'unbuilt'
                        : state === 'Not tested'
                          ? 'untested'
                          : 'review';
              return (
                <button
                  aria-label={`${l.id} ${state}`}
                  title={`${lotLabel(l)}: ${state}`}
                  key={start}
                  className={`cell ${color}`}
                  onClick={() => onSelect(l)}
                >
                  {color === 'good' ? (
                    <Check size={15} />
                  ) : color === 'bad' ? (
                    '!'
                  ) : color === 'review' ? (
                    '·'
                  ) : (
                    '—'
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div className="legend">
        <span>
          <i className="good" />
          Ready for review
        </span>
        <span>
          <i className="bad" />
          Unresolved failure / NCR
        </span>
        <span>
          <i className="review" />
          Evidence / review needed
        </span>
        <span>
          <i className="unbuilt" />
          Not constructed
        </span>
        <span>
          <i className="untested" />
          Not tested
        </span>
      </div>
    </div>
  );
}
function TestTable({
  tests,
  onSelect,
  compact = false,
}: {
  tests: Test[];
  onSelect: (t: Test) => void;
  compact?: boolean;
}) {
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Test / sample</th>
            <th>Result</th>
            {!compact && <th>Lot / chainage</th>}
            <th>Evaluation</th>
          </tr>
        </thead>
        <tbody>
          {tests.map((t) => (
            <tr
              key={t.id}
              onClick={() => onSelect(t)}
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && onSelect(t)}
            >
              <td>
                <strong>{t.id}</strong>
                <small>{t.metric}</small>
              </td>
              <td className="numeric">
                {t.value?.toFixed(2) ?? '—'} <small className="inline">{t.unit}</small>
              </td>
              {!compact && (
                <td>
                  {t.lotId}
                  <small>
                    {chainage(t.chainage)} · {t.date}
                  </small>
                </td>
              )}
              <td>
                <Badge state={t.evaluation} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!tests.length && <p className="empty">No records in this view.</p>}
    </div>
  );
}
function Sampling({
  p,
  lots,
  onSelect,
  onChange,
}: {
  p: Project;
  lots: Lot[];
  onSelect: (l: Lot) => void;
  onChange: (p: Project) => void;
}) {
  const [lot, setLot] = useState(lots.find((l) => l.constructed)?.id || '');
  const [seed, setSeed] = useState(p.seed);
  const [positions, setPositions] = useState<number[]>([]);
  const l = p.lots.find((l) => l.id === lot);
  return (
    <>
      <section className="panel">
        <div className="panel-head">
          <div>
            <span className="eyebrow">QUANTITY-BASED PLAN</span>
            <h2>Independent sampling coverage</h2>
            <p>
              Ceiling of constructed quantity / quantity per test; retests and replicates excluded.
            </p>
          </div>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Lot / layer</th>
                <th>Constructed</th>
                <th>Required</th>
                <th>Completed</th>
                <th>Pending / invalid</th>
                <th>Outstanding</th>
                <th>Coverage</th>
              </tr>
            </thead>
            <tbody>
              {lots.map((l) => {
                const c = coverage(p, l);
                return (
                  <tr key={l.id} onClick={() => onSelect(l)}>
                    <td>
                      <strong>{l.id}</strong>
                      <small>{l.layer}</small>
                    </td>
                    <td>
                      {l.quantity} {l.quantityUnit}
                    </td>
                    <td>{c.required}</td>
                    <td>{c.completed}</td>
                    <td>
                      {c.pending} / {c.invalid}
                    </td>
                    <td>{c.outstanding}</td>
                    <td>
                      <div className="progress">
                        <span style={{ width: `${c.percent}%` }} />
                      </div>
                      {c.percent.toFixed(0)}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      <section className="panel">
        <h2>Reproducible suggested sampling positions</h2>
        <div className="form-grid">
          <label>
            Constructed lot
            <select
              value={lot}
              onChange={(e) => {
                setLot(e.target.value);
                setPositions([]);
              }}
            >
              {lots
                .filter((l) => l.constructed)
                .map((l) => (
                  <option key={l.id}>{l.id}</option>
                ))}
            </select>
          </label>
          <label>
            Random seed
            <input type="number" value={seed} onChange={(e) => setSeed(Number(e.target.value))} />
          </label>
        </div>
        <button
          className="primary"
          onClick={() => {
            if (l) {
              const positions = randomPositions(
                seed,
                l.start,
                l.end,
                Math.max(1, coverage(p, l).outstanding),
              );
              setPositions(positions);
              onChange({
                ...p,
                audit: [
                  ...p.audit,
                  {
                    date: new Date().toISOString(),
                    message: JSON.stringify({
                      action: 'Suggested sampling positions',
                      seed,
                      lot: l.id,
                      positions,
                    }),
                  },
                ],
              });
            }
          }}
        >
          Generate positions
        </button>
        <p>
          Seed {seed} · {positions.map(chainage).join(' · ') || 'No positions generated.'}
        </p>
        <small>
          Suggestions are within the constructed lot, using a seeded linear congruential generator.
          They do not replace an approved sampling plan.
        </small>
      </section>
    </>
  );
}
function Analytics({
  p,
  tests,
  onSelect,
}: {
  p: Project;
  tests: Test[];
  onSelect: (t: Test) => void;
}) {
  const [metric, setMetric] = useState('Relative compaction');
  const [axis, setAxis] = useState('chainage');
  const [population, setPopulation] = useState('');
  const populationKey = (t: Test) =>
    [t.method, t.condition || 'condition unspecified', t.material, t.unit].join(' / ');
  const populations = [...new Set(tests.filter((t) => t.metric === metric).map(populationKey))];
  const selectedPopulation = populations.includes(population) ? population : populations[0];
  const comparable = tests.filter(
    (t) =>
      t.metric === metric &&
      populationKey(t) === selectedPopulation &&
      t.value !== null &&
      ![states[2], states[3]].includes(t.evaluation as (typeof states)[2]),
  );
  const st = stats(comparable.map((t) => t.value!)),
    s = failureStats(tests);
  const groups = [...new Set(tests.map((t) => t.source))].map((source) => ({
    source,
    ...failureStats(tests.filter((t) => t.source === source)),
  }));
  const pareto = [
    ...new Set(p.ncrs.map((n) => p.tests.find((t) => t.id === n.testId)?.metric || 'Unknown')),
  ]
    .map((m) => ({
      name: m,
      n: p.ncrs.filter((n) => p.tests.find((t) => t.id === n.testId)?.metric === m).length,
    }))
    .sort((a, b) => b.n - a.n);
  const ordered = [...comparable].sort((a, b) =>
    axis === 'chainage' ? a.chainage - b.chainage : a.date.localeCompare(b.date),
  );
  return (
    <>
      <div className="metrics">
        <Metric
          title="EVALUATED RECORDS"
          value={String(s.n)}
          sub="Valid results with a matching criterion"
          icon={<FlaskConical size={20} />}
          foot={`Invalid ${s.invalid} · Pending ${s.pending}`}
        />
        <Metric
          title="FAILURE RATE"
          value={`${s.n ? ((100 * s.failed) / s.n).toFixed(1) : '0'}%`}
          sub={`${s.failed} failures / ${s.n} evaluated records`}
          icon={<ShieldAlert size={20} />}
          foot="Retests remain separate observations"
          red
        />
        <Metric
          title="COMPARABLE MEAN"
          value={st.mean?.toFixed(2) ?? '—'}
          sub={`${metric} · n = ${st.n}`}
          icon={<Activity size={20} />}
          foot={`Sample SD: ${st.sd?.toFixed(3) ?? 'not available'}`}
        />
      </div>
      <div className="overview-grid">
        <section className="panel">
          <h2>Measured result trend</h2>
          <div className="form-grid">
            <label>
              Metric
              <select value={metric} onChange={(e) => setMetric(e.target.value)}>
                {[...new Set(tests.map((t) => t.metric))].map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
            <label>
              Comparable population
              <select value={selectedPopulation} onChange={(e) => setPopulation(e.target.value)}>
                {populations.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </label>
            <label>
              Horizontal axis
              <select value={axis} onChange={(e) => setAxis(e.target.value)}>
                <option value="chainage">Chainage</option>
                <option value="date">Test date (days since 2026-01-01)</option>
              </select>
            </label>
          </div>
          <Chart
            points={ordered.map((t) => ({
              x: axis === 'chainage' ? t.chainage : ageDays('2026-01-01', t.date),
              y: t.value!,
            }))}
            label={`${metric} · n = ${ordered.length}`}
            onPoint={(i) => onSelect(ordered[i])}
          />
          <small>
            Descriptive statistics only. Mixed methods, conditions and retests must be assessed
            before process inference.
          </small>
        </section>
        <section className="panel">
          <h2>Nonconformity Pareto</h2>
          {pareto.map((g) => (
            <div className="bar-row" key={g.name}>
              <span>{g.name}</span>
              <div className="bar">
                <i style={{ width: `${(100 * g.n) / (pareto[0]?.n || 1)}%` }} />
              </div>
              <b>{g.n}</b>
            </div>
          ))}
          <small>
            Counts include all recorded NCRs. n = {p.ncrs.length}; specification limits are not
            statistical control limits.
          </small>
        </section>
      </div>
      <section className="panel">
        <h2>Material-source comparison</h2>
        <table>
          <thead>
            <tr>
              <th>Source</th>
              <th>Evaluated n</th>
              <th>Failures</th>
              <th>Failure rate</th>
              <th>Pending</th>
              <th>Invalid</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <tr key={g.source}>
                <td>{g.source}</td>
                <td>{g.n}</td>
                <td>{g.failed}</td>
                <td>{g.n ? ((100 * g.failed) / g.n).toFixed(1) + '%' : 'No evaluated records'}</td>
                <td>{g.pending}</td>
                <td>{g.invalid}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <h2>Failure counts by layer</h2>
        {layers.map((l) => {
          const t = tests.filter((t) => p.lots.find((x) => x.id === t.lotId)?.layer === l),
            s = failureStats(t);
          return (
            <p key={l}>
              {l}: {s.failed} / {s.n} evaluated records; {s.invalid} invalid, {s.pending} pending.
            </p>
          );
        })}
        <h2>Concrete specimen groups</h2>
        {[
          ...new Set(
            p.tests
              .filter((t) => t.metric === 'Compressive strength')
              .map((t) => String(t.raw.group)),
          ),
        ].map((g) => {
          const t = p.tests.filter((t) => t.raw.group === g),
            s = stats(t.map((t) => t.value!));
          return (
            <p key={g}>
              {g}: n = {s.n}, mean {s.mean?.toFixed(2)} MPa, sample SD {s.sd?.toFixed(2) ?? '—'}{' '}
              MPa; missing replicates {Math.max(0, 3 - s.n)}. No contractual acceptance.
            </p>
          );
        })}
      </section>
    </>
  );
}
function NcrRegister({
  p,
  onChange,
  onNotice,
  onTest,
  onNew,
}: {
  p: Project;
  onChange: (p: Project) => void;
  onNotice: (s: string) => void;
  onTest: (t: Test) => void;
  onNew: () => void;
}) {
  const [actor, setActor] = useState('Site engineer');
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  return (
    <>
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Nonconformity & corrective-action register</h2>
            <p>Failures remain in history after a satisfactory retest.</p>
          </div>
          <button className="primary" onClick={onNew}>
            <Plus size={16} />
            Create NCR from test
          </button>
        </div>
        <div className="form-grid">
          <label>
            Local reviewer / role
            <input value={actor} onChange={(e) => setActor(e.target.value)} />
          </label>
          <label>
            Transition comment
            <input
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Evidence or review decision"
            />
          </label>
        </div>
        <small>Local names are not authenticated signatures or secure permissions.</small>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </section>
      {p.ncrs.map((n) => {
        const t = p.tests.find((t) => t.id === n.testId)!,
          l = p.lots.find((l) => l.id === n.lotId)!;
        return (
          <section className="panel ncr-card" key={n.id}>
            <div className="panel-head">
              <div>
                <span className="eyebrow">
                  {n.id} · {n.lotId}
                </span>
                <h2>
                  {t.metric} · {t.value} {t.unit}
                </h2>
                <p>
                  {lotLabel(l)} · {l.source}
                </p>
              </div>
              <Badge state={n.status} />
            </div>
            <p>{n.issue}</p>
            <small>
              Age: {Math.max(0, Math.floor((Date.now() - Date.parse(n.created)) / 86400000))} days ·
              Original test{' '}
              <button className="text-button" onClick={() => onTest(t)}>
                {n.testId}
              </button>{' '}
              · Criterion {t.rule?.id ?? 'unconfigured'} v{t.rule?.version ?? '—'}
            </small>
            <div className="form-grid">
              <label>
                Corrective action
                <textarea
                  value={n.action}
                  onChange={(e) =>
                    onChange({
                      ...p,
                      ncrs: p.ncrs.map((x) =>
                        x.id === n.id ? { ...x, action: e.target.value } : x,
                      ),
                    })
                  }
                />
              </label>
              <label>
                Responsible role
                <input
                  value={n.responsible}
                  onChange={(e) =>
                    onChange({
                      ...p,
                      ncrs: p.ncrs.map((x) =>
                        x.id === n.id ? { ...x, responsible: e.target.value } : x,
                      ),
                    })
                  }
                />
                <span>Linked retest: {n.retestId || 'Not recorded'}</span>
              </label>
            </div>
            <div className="workflow">
              {ncrStages.map((s, i) => (
                <span key={s} className={i <= ncrStages.indexOf(n.status) ? 'reached' : ''}>
                  {i + 1}. {s}
                </span>
              ))}
            </div>
            {n.status !== ncrStages[7] && (
              <button
                className="primary"
                onClick={() => {
                  try {
                    const next = ncrStages[ncrStages.indexOf(n.status) + 1];
                    if (ncrStages.indexOf(next) >= 3 && !n.action.trim())
                      throw Error('Record the corrective action before advancing.');
                    onChange(transition(p, n.id, next, actor, comment));
                    setComment('');
                    setError('');
                    onNotice(`${n.id}: ${next}`);
                  } catch (e) {
                    setError((e as Error).message);
                  }
                }}
              >
                Advance to {ncrStages[ncrStages.indexOf(n.status) + 1]}
              </button>
            )}
            <details>
              <summary>Event history ({n.events.length})</summary>
              {n.events.map((e, i) => (
                <div className="history" key={i}>
                  <strong>{e.status}</strong>
                  <p>
                    {e.date} · {e.actor}
                  </p>
                  <p>{e.comment}</p>
                </div>
              ))}
            </details>
          </section>
        );
      })}
    </>
  );
}
function Criteria({
  p,
  onChange,
  onNotice,
  onTests,
}: {
  p: Project;
  onChange: (p: Project) => void;
  onNotice: (s: string) => void;
  onTests: () => void;
}) {
  const [editing, setEditing] = useState<Rule | null>(null);
  const [error, setError] = useState('');
  const latest = p.rules.filter(
    (r) => !p.rules.some((n) => n.id === r.id && n.profile === r.profile && n.version > r.version),
  );
  function save() {
    try {
      if (!editing) return;
      const next = {
        ...editing,
        version:
          Math.max(
            0,
            ...p.rules
              .filter((r) => r.id === editing.id && r.profile === editing.profile)
              .map((r) => r.version),
          ) + 1,
      };
      validateRule(next);
      onChange({
        ...p,
        rules: [...p.rules, next],
        audit: [
          ...p.audit,
          {
            date: new Date().toISOString(),
            message: `Saved rule ${next.id} v${next.version}; historical results unchanged.`,
          },
        ],
      });
      setEditing(null);
      onNotice(
        'New criteria version saved. Historical evaluations retain their original rule snapshots.',
      );
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <>
      <section className="panel">
        <div className="panel-head">
          <div>
            <span className="eyebrow">VERSIONED PROJECT RULES</span>
            <h2>Acceptance criteria profiles</h2>
            <p>Test methods and project acceptance criteria are separate records.</p>
          </div>
          <button
            onClick={() => {
              setError('');
              setEditing({
                id: `USER-${latest.length + 1}`,
                version: 1,
                profile: 'User-defined project criteria',
                layer: 'Subgrade',
                metric: 'Relative compaction',
                unit: 'percent',
                lower: 97,
                upper: null,
                inclusive: true,
                method: '',
                condition: '',
                material: '',
                effective: '2026-01-01',
                source: '',
                notes: '',
                sampling: 'User-defined quantity rule; configure in Project setup',
              });
            }}
          >
            <Plus size={16} />
            New project rule
          </button>
        </div>
        <div className="notice">
          Illustrative training limits are synthetic. No verified MoRTH, IRC, IS or contractual
          acceptance profile is bundled.
        </div>
        <label>
          Active profile for new records
          <select value={p.profile} onChange={(e) => onChange({ ...p, profile: e.target.value })}>
            <option>Illustrative training criteria</option>
            <option>User-defined project criteria</option>
            {[...new Set(p.rules.map((r) => r.profile))]
              .filter(
                (x) =>
                  !['Illustrative training criteria', 'User-defined project criteria'].includes(x),
              )
              .map((x) => (
                <option key={x}>{x}</option>
              ))}
          </select>
        </label>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Rule</th>
                <th>Layer / metric</th>
                <th>Limits</th>
                <th>Method / condition</th>
                <th>Source / profile</th>
                <th>Version</th>
              </tr>
            </thead>
            <tbody>
              {latest.map((r) => (
                <tr
                  key={r.id + r.profile}
                  onClick={() => {
                    setEditing({ ...r });
                    setError('');
                  }}
                >
                  <td>{r.id}</td>
                  <td>
                    {r.layer}
                    <small>{r.metric}</small>
                  </td>
                  <td>
                    {r.lower ?? '—'} to {r.upper ?? '—'} {r.unit}
                    <small>{r.inclusive ? 'Inclusive' : 'Exclusive'}</small>
                  </td>
                  <td>
                    {r.method || 'Any documented method'}
                    <small>{r.condition || 'Any condition'}</small>
                  </td>
                  <td>
                    {r.source}
                    <small>{r.profile}</small>
                  </td>
                  <td>v{r.version} · Edit</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <small>
          {p.rules.length} total versions retained. Editing never rewrites stored evaluations.
        </small>
      </section>
      {editing && (
        <section className="panel" aria-label="Edit criterion">
          <h2>Edit criterion · {editing.id}</h2>
          <div className="form-grid">
            {(
              [
                'id',
                'profile',
                'layer',
                'metric',
                'unit',
                'method',
                'condition',
                'material',
                'source',
                'notes',
                'sampling',
              ] as const
            ).map((k) => (
              <label key={k}>
                {k}
                <input
                  value={editing[k]}
                  onChange={(e) => setEditing({ ...editing, [k]: e.target.value })}
                />
              </label>
            ))}
            <label>
              Lower limit
              <input
                aria-label="Lower limit"
                type="number"
                step="any"
                value={editing.lower ?? ''}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    lower: e.target.value === '' ? null : Number(e.target.value),
                  })
                }
              />
            </label>
            <label>
              Upper limit
              <input
                type="number"
                step="any"
                value={editing.upper ?? ''}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    upper: e.target.value === '' ? null : Number(e.target.value),
                  })
                }
              />
            </label>
            <label>
              Effective date
              <input
                type="date"
                value={editing.effective}
                onChange={(e) => setEditing({ ...editing, effective: e.target.value })}
              />
            </label>
            <label>
              Expiry (optional)
              <input
                type="date"
                value={editing.expires ?? ''}
                onChange={(e) => setEditing({ ...editing, expires: e.target.value || undefined })}
              />
            </label>
            <label>
              Comparison
              <select
                value={String(editing.inclusive)}
                onChange={(e) => setEditing({ ...editing, inclusive: e.target.value === 'true' })}
              >
                <option value="true">Inclusive</option>
                <option value="false">Exclusive</option>
              </select>
            </label>
          </div>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <div className="actions">
            <button className="primary" onClick={save}>
              Save new rule version
            </button>
            <button onClick={() => setEditing(null)}>Cancel</button>
          </div>
        </section>
      )}
      <section className="panel">
        <div className="panel-head">
          <div>
            <span className="eyebrow">PORTABLE ENGINEERING RECORDS</span>
            <h2>Reports & exports</h2>
          </div>
          <FileText size={22} />
        </div>
        <div className="export-grid">
          <button onClick={onTests}>
            <Download />
            Test register CSV<small>Values, provenance and historical rule versions</small>
          </button>
          <button
            onClick={() =>
              download(
                'pavecheck-lots.csv',
                csv(p.lots.map((l) => ({ ...l, state: lotStatus(p, l), ...coverage(p, l) }))),
                'text/csv',
              )
            }
          >
            <Download />
            Lot & sampling register CSV
            <small>Constructed quantities and independent locations</small>
          </button>
          <button
            onClick={() =>
              download('pavecheck-ncr.csv', csv(p.ncrs.map((n) => ({ ...n }))), 'text/csv')
            }
          >
            <Download />
            NCR register CSV<small>Original failures, corrective actions and history</small>
          </button>
          <button
            onClick={() =>
              download('PaveCheck-project.json', JSON.stringify(p, null, 2), 'application/json')
            }
          >
            <Download />
            Full portable project JSON<small>Raw observations, rules and workflow history</small>
          </button>
          <button
            onClick={() => download('PaveCheck-technical-report.html', report(p), 'text/html')}
          >
            <FileText />
            Self-contained HTML report<small>Open locally and print to PDF</small>
          </button>
        </div>
      </section>
    </>
  );
}
function Setup({
  p,
  onChange,
  onNotice,
}: {
  p: Project;
  onChange: (p: Project) => void;
  onNotice: (s: string) => void;
}) {
  const [lot, setLot] = useState<Lot>({ ...p.lots[0] });
  const [error, setError] = useState('');
  const [reset, setReset] = useState(false);
  return (
    <>
      <section className="panel">
        <h2>Project identity & corridor</h2>
        <div className="form-grid">
          <label>
            Project name
            <input value={p.name} onChange={(e) => onChange({ ...p, name: e.target.value })} />
          </label>
          <label>
            Corridor description
            <input
              value={p.description}
              onChange={(e) => onChange({ ...p, description: e.target.value })}
            />
          </label>
          <label>
            Project start (m)
            <input
              type="number"
              value={p.start}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (n >= 0 && n <= Math.min(...p.lots.map((l) => l.start)))
                  onChange({ ...p, start: n });
              }}
            />
          </label>
          <label>
            Project end (m)
            <input
              type="number"
              value={p.end}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (n >= Math.max(...p.lots.map((l) => l.end))) onChange({ ...p, end: n });
              }}
            />
          </label>
          <label>
            Default width (m)
            <input
              type="number"
              min="1"
              value={p.width}
              onChange={(e) =>
                Number(e.target.value) > 0 && onChange({ ...p, width: Number(e.target.value) })
              }
            />
          </label>
        </div>
        <p>Corridor boundaries cannot exclude existing lots. Edit lot boundaries first.</p>
        <h2>Illustrative cross-section thicknesses</h2>
        <div className="form-grid">
          {Object.entries(p.thickness).map(([name, n]) => (
            <label key={name}>
              {name} (mm)
              <input
                type="number"
                min="1"
                value={n}
                onChange={(e) =>
                  Number(e.target.value) > 0 &&
                  onChange({ ...p, thickness: { ...p.thickness, [name]: Number(e.target.value) } })
                }
              />
            </label>
          ))}
        </div>
        <small>Display inputs only; not IRC structural design or recommended thickness.</small>
      </section>
      <section className="panel">
        <h2>Construction lot & sampling rule</h2>
        <label>
          Select lot
          <select
            value={lot.id}
            onChange={(e) => setLot({ ...p.lots.find((l) => l.id === e.target.value)! })}
          >
            {p.lots.map((l) => (
              <option key={l.id}>{l.id}</option>
            ))}
          </select>
        </label>
        <div className="actions">
          <button
            onClick={() =>
              setLot({
                ...p.lots[0],
                id: 'NEW-LOT',
                start: p.end,
                end: p.end + 100,
                constructed: false,
                quantity: 0,
              })
            }
          >
            <Plus size={16} />
            New lot
          </button>
        </div>
        <div className="form-grid">
          {(['id', 'source', 'material', 'sublot', 'quantityUnit'] as const).map((k) => (
            <label key={k}>
              {k}
              <input value={lot[k]} onChange={(e) => setLot({ ...lot, [k]: e.target.value })} />
            </label>
          ))}
          {(
            [
              'start',
              'end',
              'width',
              'thickness',
              'quantity',
              'quantityPerTest',
              'minimum',
            ] as const
          ).map((k) => (
            <label key={k}>
              {k}
              <input
                type="number"
                step="any"
                value={lot[k]}
                onChange={(e) => setLot({ ...lot, [k]: Number(e.target.value) })}
              />
            </label>
          ))}
          <label>
            Carriageway
            <select
              value={lot.carriageway}
              onChange={(e) => setLot({ ...lot, carriageway: e.target.value as 'L' | 'R' })}
            >
              <option>L</option>
              <option>R</option>
            </select>
          </label>
          <label>
            Layer
            <select
              value={lot.layer}
              onChange={(e) => setLot({ ...lot, layer: e.target.value as Lot['layer'] })}
            >
              {layers.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </label>
          <label>
            Construction date
            <input
              type="date"
              value={lot.date}
              onChange={(e) => setLot({ ...lot, date: e.target.value })}
            />
          </label>
          <label>
            Construction state
            <select
              value={String(lot.constructed)}
              onChange={(e) => setLot({ ...lot, constructed: e.target.value === 'true' })}
            >
              <option value="true">Constructed</option>
              <option value="false">Not constructed</option>
            </select>
          </label>
          <label>
            Required metrics (comma separated)
            <input
              value={lot.requiredMetrics.join(', ')}
              onChange={(e) =>
                setLot({
                  ...lot,
                  requiredMetrics: e.target.value
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
            />
          </label>
        </div>
        {error && <p className="error">{error}</p>}
        <button
          className="primary"
          onClick={() => {
            try {
              const exists = p.lots.some((l) => l.id === lot.id);
              validateLot(p, lot, exists ? lot.id : undefined);
              const linked = p.tests.filter((t) => t.lotId === lot.id);
              if (
                linked.some(
                  (t) =>
                    t.chainage < lot.start ||
                    t.chainage >= lot.end ||
                    t.material !== lot.material ||
                    t.source !== lot.source,
                ) ||
                (linked.length && !lot.constructed)
              )
                throw Error('Lot changes conflict with existing test evidence.');
              onChange({
                ...p,
                lots: exists ? p.lots.map((l) => (l.id === lot.id ? lot : l)) : [...p.lots, lot],
              });
              onNotice('Construction lot and sampling inputs saved.');
              setError('');
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          Save lot & sampling rule
        </button>
      </section>
      <section className="panel">
        <h2>Demonstration data</h2>
        <p>{p.provenance}</p>
        <div className="actions">
          <button
            onClick={() =>
              download('PaveCheck-backup.json', JSON.stringify(p, null, 2), 'application/json')
            }
          >
            <Download size={16} />
            Back up project
          </button>
          <button onClick={() => setReset(true)}>
            <RotateCcw size={16} />
            Reset demonstration
          </button>
          {reset && (
            <button
              className="danger"
              onClick={() => {
                onChange(demonstration());
                setReset(false);
                onNotice('Deterministic seed 748 demonstration restored.');
              }}
            >
              Confirm replace current project
            </button>
          )}
        </div>
      </section>
    </>
  );
}
