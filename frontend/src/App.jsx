import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity, AlertTriangle, ArrowUpRight, Bot, Check, CheckCircle2,
  Clock3, Database, Fingerprint, GitBranch, LayoutDashboard,
  LockKeyhole, Menu, Network, Play, Plus, RefreshCw, Search,
  Shield, ShieldAlert, ShieldCheck, StopCircle, Users, X,
  XCircle, Trash2
} from 'lucide-react'
import './App.css'

const API = 'http://localhost:5000'

const nav = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'agents', label: 'Agent Network', icon: Bot },
  { id: 'trust', label: 'Trust Graph', icon: Network },
  { id: 'tasks', label: 'Tasks & Work', icon: Database },
  { id: 'security', label: 'Security Center', icon: ShieldCheck },
]

const initialRows = [
  { sku: 'SKU-001', name: 'Wireless Mouse', unitsSold: 120, currentStock: 35, unitPrice: 599, leadTimeDays: 7 },
  { sku: 'SKU-002', name: 'Mechanical Keyboard', unitsSold: 80, currentStock: 100, unitPrice: 2499, leadTimeDays: 10 },
  { sku: 'SKU-003', name: 'USB-C Hub', unitsSold: 70, currentStock: 12, unitPrice: 1299, leadTimeDays: 5 },
]

const attacks = [
  {
    name: 'Agent impersonation',
    icon: Fingerprint,
    description: 'Forged identity signature rejected',
    detail: 'Ed25519 test rejected an invalid cryptographic signature.',
    limitation: 'Replay and compromised-key protection are not established.'
  },
  {
    name: 'Fake reputation reviews',
    icon: Users,
    description: 'Duplicate owner review rejected',
    detail: 'Duplicate reviews from the same declared owner and task were rejected.',
    limitation: 'Owner IDs are self-declared; distinct fake identities remain possible.'
  },
  {
    name: 'Incorrect work submission',
    icon: ShieldAlert,
    description: 'Independent verification failed',
    detail: 'Sentinel detected incorrect inventory calculations and approval was blocked.',
    limitation: 'Checks cover this inventory workflow, not arbitrary agent outputs.'
  },
]

const unwrap = x => x?.task || x?.data?.task || x?.data || x

const list = (x, key) =>
  Array.isArray(x) ? x : x?.[key] || x?.data || []

const date = x =>
  x && !Number.isNaN(new Date(x).getTime())
    ? new Date(x).toLocaleString([], {
        dateStyle: 'medium',
        timeStyle: 'short'
      })
    : '—'

function Status({ value }) {
  const v = String(value || 'unknown').toLowerCase()

  const tone = [
    'approved', 'verified', 'passed', 'active', 'tested'
  ].includes(v)
    ? 'success'
    : ['awaiting_human_review', 'pending', 'running'].includes(v)
      ? 'warning'
      : ['rejected', 'failed', 'stopped', 'suspended'].includes(v)
        ? 'danger'
        : 'neutral'

  return (
    <span className={`status status-${tone}`}>
      <i />
      {v.replaceAll('_', ' ')}
    </span>
  )
}

function Metric({ label, value, note, icon: Icon, tone = 'blue' }) {
  return (
    <div className="metric-card">
      <div className={`metric-icon metric-${tone}`}>
        <Icon size={19} />
      </div>
      <div className="metric-label">{label}</div>
      <div className="metric-value">{value ?? '—'}</div>
      <div className="metric-note">{note}</div>
    </div>
  )
}

function Empty({ title, message }) {
  return (
    <div className="empty-state">
      <Database size={25} />
      <strong>{title}</strong>
      <span>{message}</span>
    </div>
  )
}

function PageTitle({ eyebrow, title, subtitle }) {
  return (
    <div className="page-heading">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
    </div>
  )
}

function SearchBox({ value, onChange, placeholder }) {
  return (
    <div className="search-box">
      <Search size={16} />
      <input
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
      />
    </div>
  )
}

export default function App() {
  const [page, setPage] = useState('overview')
  const [agents, setAgents] = useState([])
  const [tasks, setTasks] = useState([])
  const [graph, setGraph] = useState(null)

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(false)

  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [lastUpdated, setLastUpdated] = useState(null)

  const [title, setTitle] = useState('Q4 Inventory Analysis')
  const [rows, setRows] = useState(initialRows)

  const request = useCallback(async (path, options = {}) => {
    const res = await fetch(`${API}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers
      }
    })

    const data = await res.json().catch(() => ({}))

    if (!res.ok) {
      throw new Error(
        data.error || data.message || `Request failed (${res.status})`
      )
    }

    return data
  }, [])

  const refresh = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true)

    try {
      const results = await Promise.allSettled([
        request('/api/agents'),
        request('/api/tasks'),
        request('/api/trust-graph')
      ])

      const [a, t, g] = results
      const failed = results.filter(x => x.status === 'rejected')

      if (a.status === 'fulfilled') {
        setAgents(list(a.value, 'agents'))
      }

      if (t.status === 'fulfilled') {
        setTasks(list(t.value, 'tasks'))
      }

      if (g.status === 'fulfilled') {
        setGraph(g.value?.data || g.value)
      }

      if (failed.length === 3) {
        throw new Error(
          'Cannot connect to backend. Check that the API server is running on port 5000.'
        )
      }

      setError(
        failed.length
          ? 'Some dashboard data could not be refreshed.'
          : ''
      )

      setLastUpdated(new Date())
    } catch (e) {
      setError(e.message || 'Unable to load dashboard.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [request])

  useEffect(() => {
    const first = setTimeout(() => refresh(), 0)
    const timer = setInterval(() => refresh(), 15000)

    return () => {
      clearTimeout(first)
      clearInterval(timer)
    }
  }, [refresh])

  const summary = graph?.summary || {}
  const nodes = graph?.nodes || agents
  const taskRows = graph?.tasks || tasks
  const edges = graph?.edges || []
  const history = graph?.trustHistory || []
  const verifications = graph?.verifications || []

  const filteredAgents = useMemo(
    () => nodes.filter(a =>
      `${a.name || ''} ${(a.capabilities || []).join(' ')}`
        .toLowerCase()
        .includes(search.toLowerCase())
    ),
    [nodes, search]
  )

  const filteredTasks = useMemo(
    () => taskRows.filter(t =>
      `${t.title || ''} ${t.taskType || t.task_type || ''} ${t.status || ''}`
        .toLowerCase()
        .includes(search.toLowerCase())
    ),
    [taskRows, search]
  )

  const openTask = async task => {
    setSelected(task)

    try {
      setSelected(
        unwrap(await request(`/api/tasks/${task.id}`))
      )
    } catch (e) {
      setNotice(`Task details unavailable: ${e.message}`)
    }
  }

  const createTask = async e => {
    e.preventDefault()
    setError('')
    setNotice('')

    if (title.trim().length < 3) {
      return setError('Task title must contain at least 3 characters.')
    }

    if (!rows.length) {
      return setError('Add at least one inventory row.')
    }

    if (
      rows.some(r => !r.sku.trim() || !r.name.trim()) ||
      new Set(rows.map(r => r.sku.trim())).size !== rows.length
    ) {
      return setError(
        'Each row needs a product name and a unique SKU.'
      )
    }

    setCreating(true)

    try {
      const payload = {
        title: title.trim(),
        rows: rows.map(r => ({
          ...r,
          sku: r.sku.trim(),
          name: r.name.trim(),
          unitsSold: Number(r.unitsSold),
          currentStock: Number(r.currentStock),
          unitPrice: Number(r.unitPrice),
          leadTimeDays: Number(r.leadTimeDays)
        }))
      }

      const created = unwrap(
        await request('/api/tasks/inventory-analysis', {
          method: 'POST',
          body: JSON.stringify(payload)
        })
      )

      setNotice(
        'Three-agent workflow completed. Inspect verification evidence and make the human decision.'
      )

      await refresh(true)

      if (created?.id) {
        setSelected(
          unwrap(await request(`/api/tasks/${created.id}`))
        )
      }
    } catch (e) {
      setError(e.message || 'Could not create task.')
    } finally {
      setCreating(false)
    }
  }

  const act = async (task, action) => {
    let reason = ''

    if (action === 'reject') {
      reason = window.prompt('Why are you rejecting this task?') || ''

      if (reason.trim().length < 3) return
    }

    if (action === 'stop' && !window.confirm('Stop this task?')) {
      return
    }

    setBusy(true)
    setError('')

    try {
      await request(`/api/tasks/${task.id}/${action}`, {
        method: 'POST',
        ...(action === 'reject'
          ? { body: JSON.stringify({ reason: reason.trim() }) }
          : {})
      })

      setSelected(null)
      setNotice(`Task ${action} completed and recorded.`)

      await refresh(true)
    } catch (e) {
      setError(e.message || `Could not ${action} task.`)
    } finally {
      setBusy(false)
    }
  }

  const go = id => {
    setPage(id)
    setSearch('')
    setSidebarOpen(false)
  }

  const active =
    summary.activeAgents ??
    agents.filter(a => a.status === 'active').length

  const passed = summary.passedVerifications ?? 0
  const failed = summary.failedVerifications ?? 0

  return (
    <div className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
        <div className="brand">
          <div className="brand-mark">
            <svg width="40" height="40" viewBox="0 0 100 100">
              <path d="M9 76L40 19H59L29 76H9Z" fill="#00D4DE" />
              <path d="M42 19H61L92 76H72L42 19Z" fill="#F5FAFC" />
              <path d="M43 76L58 49L73 76H43Z" fill="#00D4DE" />
            </svg>
          </div>

          <div className="brand-copy">
            <div className="brand-name">AGENTVERSE</div>
            <div className="brand-caption">TRUST NETWORK</div>
          </div>

          <button
            className="mobile-close"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={18} />
          </button>
        </div>

        <div className="workspace-label">WORKSPACE</div>

        <div className="workspace-switch">
          <div className="workspace-avatar">A</div>
          <div className="workspace-text">
            <strong>Demo environment</strong>
            <span>Local deployment</span>
          </div>
        </div>

        <div className="nav-label">PLATFORM</div>

        <nav className="navigation">
          {nav.map(n => {
            const I = n.icon

            return (
              <button
                key={n.id}
                className={`nav-item ${page === n.id ? 'nav-active' : ''}`}
                onClick={() => go(n.id)}
              >
                <I size={17} />
                <span>{n.label}</span>
                {n.id === 'security' && (
                  <span className="nav-count">3</span>
                )}
              </button>
            )
          })}
        </nav>

        <div className="sidebar-bottom">
          <div className="system-card">
            <div className="system-heading">
              <span className="online-dot" />
              System status
            </div>

            <strong>
              {loading
                ? 'Connecting...'
                : error
                  ? 'Connection issue'
                  : 'Monitoring active'}
            </strong>

            <span>Local API · Port 5000</span>
          </div>

          <div className="sidebar-footer">
            <div className="operator-avatar">H</div>
            <div>
              <strong>Human operator</strong>
              <span>Supervisor access</span>
            </div>
            <LockKeyhole size={15} />
          </div>
        </div>
      </aside>

      {sidebarOpen && (
        <button
          className="mobile-backdrop"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="mobile-menu"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={20} />
            </button>

            <div className="breadcrumb">
              Workspace
              <span>/</span>
              <strong>
                {nav.find(n => n.id === page)?.label}
              </strong>
            </div>
          </div>

          <div className="topbar-right">
            <div className="environment">
              <span className="online-dot" />
              LOCAL ENVIRONMENT
            </div>

            <button
              className={`icon-button ${refreshing ? 'spinning' : ''}`}
              onClick={() => refresh(true)}
              disabled={refreshing}
            >
              <RefreshCw size={16} />
            </button>

            <div className="top-avatar">H</div>
          </div>
        </header>

        <div className="page-content">
          {error && (
            <div className="error-banner">
              <AlertTriangle size={17} />
              <span>{error}</span>
              <button onClick={() => refresh(true)}>Retry</button>
              <button onClick={() => setError('')}>
                <X size={15} />
              </button>
            </div>
          )}

          {notice && (
            <div className="notice-banner">
              <CheckCircle2 size={17} />
              <span>{notice}</span>
              <button onClick={() => setNotice('')}>
                <X size={15} />
              </button>
            </div>
          )}

          {page === 'overview' && (
            <>
              <div className="page-heading overview-heading">
                <div>
                  <div className="eyebrow">
                    COMMAND CENTER <span>•</span> LIVE OVERVIEW
                  </div>
                  <h1>Overview</h1>
                  <p>
                    Monitor agent collaboration, reputation and operational safety.
                  </p>
                </div>

                <div className="heading-actions">
                  <span className="updated-label">
                    <Clock3 size={14} />
                    {lastUpdated
                      ? `Updated ${lastUpdated.toLocaleTimeString()}`
                      : 'Waiting for data'}
                  </span>

                  <button
                    className="button-primary"
                    onClick={() => go('tasks')}
                  >
                    <Play size={15} />
                    Create task
                  </button>
                </div>
              </div>

              <div className="metrics-grid">
                <Metric
                  label="Registered agents"
                  value={summary.totalAgents ?? agents.length}
                  note={`${active} currently active`}
                  icon={Bot}
                />

                <Metric
                  label="Tasks processed"
                  value={summary.totalTasks ?? tasks.length}
                  note={`${summary.approvedTasks ?? tasks.filter(t => t.status === 'approved').length} human-approved`}
                  icon={Database}
                  tone="purple"
                />

                <Metric
                  label="Verified checks"
                  value={passed}
                  note={`${failed} failed checks recorded`}
                  icon={ShieldCheck}
                  tone="green"
                />

                <Metric
                  label="Collaborations"
                  value={
                    summary.totalCollaborations ??
                    edges.reduce((n, e) => n + (e.collaborationCount || 0), 0)
                  }
                  note={`${edges.length} connected agent pairs`}
                  icon={GitBranch}
                  tone="orange"
                />
              </div>

              <div className="content-grid overview-grid">
                <section className="panel">
                  <div className="panel-header">
                    <div>
                      <h2>Agent network</h2>
                      <p>Registered agents and their reputation</p>
                    </div>

                    <button
                      className="text-button"
                      onClick={() => go('agents')}
                    >
                      View all <ArrowUpRight size={14} />
                    </button>
                  </div>

                  <AgentList agents={nodes.slice(0, 4)} />

                  <div className="panel-footer">
                    <span>
                      <span className="online-dot" />
                      {active} agents online
                    </span>

                    <button onClick={() => go('trust')}>
                      Explore trust graph <ArrowUpRight size={14} />
                    </button>
                  </div>
                </section>

                <section className="panel verification-panel">
                  <div className="panel-header">
                    <div>
                      <h2>Verification health</h2>
                      <p>Independent checks across tasks</p>
                    </div>
                    <ShieldCheck size={19} />
                  </div>

                  <div className="verification-score">
                    {passed}
                    <span> / {passed + failed}</span>
                  </div>

                  <div className="verification-bar">
                    <div
                      style={{
                        width: `${
                          passed + failed
                            ? passed / (passed + failed) * 100
                            : 0
                        }%`
                      }}
                    />
                  </div>

                  <div className="verification-legend">
                    <span>
                      <i className="legend-green" />
                      Passed <strong>{passed}</strong>
                    </span>
                    <span>
                      <i className="legend-red" />
                      Failed <strong>{failed}</strong>
                    </span>
                  </div>

                  <div className="verification-note">
                    <Shield size={15} />
                    Work is checked independently before approval.
                  </div>
                </section>
              </div>

              <section className="panel recent-panel">
                <div className="panel-header">
                  <div>
                    <h2>Recent task activity</h2>
                    <p>Latest recorded collaboration workflows</p>
                  </div>

                  <button
                    className="text-button"
                    onClick={() => go('tasks')}
                  >
                    All tasks <ArrowUpRight size={14} />
                  </button>
                </div>

                <TaskTable
                  tasks={taskRows.slice(0, 5)}
                  onSelect={openTask}
                />
              </section>

              <div className="content-grid lower-grid">
                <section className="panel">
                  <div className="panel-header">
                    <div>
                      <h2>Security posture</h2>
                      <p>Previously executed attack tests</p>
                    </div>
                    <ShieldCheck size={20} />
                  </div>

                  {attacks.map((a) => {
                    const I = a.icon

                    return (
                      <div className="attack-row" key={a.name}>
                        <div className="attack-icon">
                          <I size={16} />
                        </div>

                        <div className="attack-info">
                          <strong>{a.name}</strong>
                          <span>{a.description}</span>
                        </div>

                        <Status value="tested" />
                      </div>
                    )
                  })}

                  <button
                    className="panel-link"
                    onClick={() => go('security')}
                  >
                    Open security center <ArrowUpRight size={14} />
                  </button>
                </section>

                <section className="panel">
                  <div className="panel-header">
                    <div>
                      <h2>Trust activity</h2>
                      <p>Latest reputation changes</p>
                    </div>
                    <Activity size={19} />
                  </div>

                  <TrustHistory events={history.slice(0, 4)} />
                </section>
              </div>
            </>
          )}

          {page === 'agents' && (
            <>
              <PageTitle
                eyebrow="IDENTITY & DISCOVERY"
                title="Agent network"
                subtitle="Discover registered agents, capabilities and reputation."
              />

              <div className="toolbar">
                <SearchBox
                  value={search}
                  onChange={setSearch}
                  placeholder="Search agents or capabilities..."
                />
                <span className="result-count">
                  {filteredAgents.length} agents
                </span>
              </div>

              <div className="agent-grid">
                {filteredAgents.map(a => (
                  <AgentCard key={a.id} agent={a} />
                ))}

                {!filteredAgents.length && (
                  <Empty
                    title="No agents found"
                    message="Try another search or register an agent through the API."
                  />
                )}
              </div>
            </>
          )}

          {page === 'trust' && (
            <>
              <PageTitle
                eyebrow="REPUTATION INTELLIGENCE"
                title="Trust graph"
                subtitle="Explore collaboration links, verified work and reputation changes."
              />

              <div className="metrics-grid compact-metrics">
                <Metric
                  label="Agent nodes"
                  value={nodes.length}
                  note="Registered identities"
                  icon={Network}
                />

                <Metric
                  label="Collaboration links"
                  value={edges.length}
                  note="Connected agent pairs"
                  icon={GitBranch}
                  tone="purple"
                />

                <Metric
                  label="Verified checks"
                  value={passed}
                  note="Independent validations passed"
                  icon={CheckCircle2}
                  tone="green"
                />

                <Metric
                  label="Trust events"
                  value={history.length}
                  note="Recorded score changes"
                  icon={Activity}
                  tone="orange"
                />
              </div>

              <section className="panel graph-panel">
                <div className="panel-header">
                  <div>
                    <h2>Collaboration map</h2>
                    <p>Connections are derived from shared task participation.</p>
                  </div>

                  <span className="graph-legend">
                    <i /> Verified collaboration
                  </span>
                </div>

                <TrustGraph agents={nodes} edges={edges} />
              </section>

              <div className="content-grid">
                <section className="panel">
                  <div className="panel-header">
                    <div>
                      <h2>Collaboration evidence</h2>
                      <p>Task-level connections between agents</p>
                    </div>
                  </div>

                  <EdgeTable edges={edges} agents={nodes} />
                </section>

                <section className="panel">
                  <div className="panel-header">
                    <div>
                      <h2>Trust history</h2>
                      <p>Why reputation changed</p>
                    </div>
                  </div>

                  <TrustHistory events={history} />
                </section>
              </div>
            </>
          )}

          {page === 'tasks' && (
            <>
              <PageTitle
                eyebrow="WORKFLOW CONTROL"
                title="Tasks & work"
                subtitle="Create inventory work, inspect agent contributions and make human decisions."
              />

              <section className="panel task-creator">
                <div className="panel-header">
                  <div>
                    <h2>Create collaboration task</h2>
                    <p>
                      Submit inventory data to the existing three-agent workflow.
                    </p>
                  </div>
                  <Status value="active" />
                </div>

                <form onSubmit={createTask}>
                  <label className="form-label">Task title</label>

                  <input
                    className="form-input"
                    value={title}
                    onChange={e => setTitle(e.target.value)}
                    minLength={3}
                    maxLength={120}
                    required
                  />

                  <div className="inventory-heading">
                    <div>
                      <strong>Inventory dataset</strong>
                      <span>{rows.length} SKU rows · Maximum 500</span>
                    </div>

                    <button
                      type="button"
                      className="button-quiet"
                      onClick={() =>
                        setRows(r =>
                          r.length < 500
                            ? [
                                ...r,
                                {
                                  sku: `SKU-${String(r.length + 1).padStart(3, '0')}`,
                                  name: '',
                                  unitsSold: 0,
                                  currentStock: 0,
                                  unitPrice: 0,
                                  leadTimeDays: 7
                                }
                              ]
                            : r
                        )
                      }
                      disabled={rows.length >= 500}
                    >
                      <Plus size={14} /> Add row
                    </button>
                  </div>

                  <div className="inventory-table-wrap">
                    <table className="inventory-table">
                      <thead>
                        <tr>
                          <th>SKU</th>
                          <th>Product name</th>
                          <th>Units sold</th>
                          <th>Current stock</th>
                          <th>Unit price</th>
                          <th>Lead days</th>
                          <th />
                        </tr>
                      </thead>

                      <tbody>
                        {rows.map((r, i) => (
                          <tr key={`${i}-${r.sku}`}>
                            <td>
                              <input
                                value={r.sku}
                                aria-label={`SKU ${i + 1}`}
                                onChange={e =>
                                  setRows(x =>
                                    x.map((v, j) =>
                                      j === i
                                        ? { ...v, sku: e.target.value }
                                        : v
                                    )
                                  )
                                }
                                required
                              />
                            </td>

                            <td>
                              <input
                                value={r.name}
                                aria-label={`Product ${i + 1}`}
                                onChange={e =>
                                  setRows(x =>
                                    x.map((v, j) =>
                                      j === i
                                        ? { ...v, name: e.target.value }
                                        : v
                                    )
                                  )
                                }
                                required
                              />
                            </td>

                            {[
                              ['unitsSold', 0, 1000000],
                              ['currentStock', 0, 1000000],
                              ['unitPrice', 0, 10000000],
                              ['leadTimeDays', 1, 365]
                            ].map(([k, min, max]) => (
                              <td key={k}>
                                <input
                                  type="number"
                                  min={min}
                                  max={max}
                                  value={r[k]}
                                  onChange={e =>
                                    setRows(x =>
                                      x.map((v, j) =>
                                        j === i
                                          ? { ...v, [k]: e.target.value }
                                          : v
                                      )
                                    )
                                  }
                                  required
                                />
                              </td>
                            ))}

                            <td>
                              <button
                                type="button"
                                className="remove-row"
                                onClick={() =>
                                  setRows(x =>
                                    x.filter((_, j) => j !== i)
                                  )
                                }
                                disabled={rows.length === 1}
                              >
                                <Trash2 size={15} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="creator-footer">
                    <span>
                      Atlas analyzes · Nova recommends · Sentinel verifies
                    </span>

                    <button
                      className="button-primary"
                      disabled={creating}
                    >
                      {creating ? (
                        <RefreshCw className="spin-icon" size={15} />
                      ) : (
                        <Play size={15} />
                      )}

                      {creating
                        ? 'Running collaboration...'
                        : 'Run collaboration'}
                    </button>
                  </div>
                </form>
              </section>

              <div className="toolbar">
                <SearchBox
                  value={search}
                  onChange={setSearch}
                  placeholder="Search tasks or status..."
                />

                <span className="result-count">
                  {filteredTasks.length} tasks
                </span>
              </div>

              <section className="panel">
                <div className="panel-header">
                  <div>
                    <h2>Task history</h2>
                    <p>
                      Open a task to inspect evidence and make a human decision.
                    </p>
                  </div>
                </div>

                <TaskTable
                  tasks={filteredTasks}
                  onSelect={openTask}
                />
              </section>

              <section className="panel verification-records">
                <div className="panel-header">
                  <div>
                    <h2>Verification records</h2>
                    <p>
                      Evidence produced by the independent verification agent.
                    </p>
                  </div>
                </div>

                <VerificationTable records={verifications} />
              </section>
            </>
          )}

          {page === 'security' && (
            <>
              <PageTitle
                eyebrow="THREAT DETECTION & RESPONSE"
                title="Security center"
                subtitle="Review attack tests, defenses and known limitations."
              />

              <div className="security-banner">
                <div className="security-banner-icon">
                  <ShieldCheck size={23} />
                </div>

                <div>
                  <strong>Three attack scenarios tested</strong>
                  <span>
                    Previously executed local tests, not live simulations or a production security certification.
                  </span>
                </div>

                <Status value="tested" />
              </div>

              <div className="security-cards">
                {attacks.map((a, i) => {
                  const I = a.icon

                  return (
                    <section className="panel attack-card" key={a.name}>
                      <div className="attack-card-top">
                        <div className="attack-icon large">
                          <I size={21} />
                        </div>
                        <Status value="tested" />
                      </div>

                      <div className="attack-number">
                        ATTACK 0{i + 1}
                      </div>

                      <h2>{a.name}</h2>
                      <p>{a.description}</p>

                      <div className="attack-detail">
                        <CheckCircle2 size={15} />
                        {a.detail}
                      </div>

                      <p className="attack-limitation">
                        {a.limitation}
                      </p>
                    </section>
                  )
                })}
              </div>

              <section className="panel limitations-panel">
                <div className="panel-header">
                  <div>
                    <h2>Known limitations</h2>
                    <p>
                      Transparent disclosure of current prototype boundaries.
                    </p>
                  </div>
                  <AlertTriangle size={19} />
                </div>

                <ul>
                  <li>
                    Reviewer owner IDs are self-declared; distinct fake identities are not fully prevented.
                  </li>
                  <li>
                    Registration signatures are checked; replay and compromised-key protection are not established.
                  </li>
                  <li>
                    Three agent roles run in one backend process, not separate deployed services.
                  </li>
                  <li>
                    Deterministic verification covers this inventory workflow, not arbitrary outputs.
                  </li>
                  <li>
                    Tests use synthetic data. This prototype is not a production security guarantee.
                  </li>
                </ul>
              </section>
            </>
          )}

          <footer className="page-footer">
            <span>
              AGENTVERSE <span className="footer-dot">•</span> Trust infrastructure for AI agents
            </span>

            <span>
              <span className="online-dot" />
              Local API {loading ? 'connecting' : error ? 'connection issue' : 'connected'}
              {' · '}
              {date(lastUpdated)}
            </span>
          </footer>
        </div>
      </main>

      {selected && (
        <TaskModal
          task={selected}
          close={() => setSelected(null)}
          act={act}
          busy={busy}
        />
      )}
    </div>
  )
}

function AgentList({ agents }) {
  if (!agents.length) {
    return (
      <Empty
        title="No agent data"
        message="Start backend and refresh."
      />
    )
  }

  return (
    <div className="agent-list">
      {agents.map(a => (
        <div className="agent-row" key={a.id}>
          <div className="agent-avatar">
            {(a.name || 'A')[0]}
          </div>

          <div className="agent-main">
            <strong>{a.name}</strong>
            <span>
              {(a.capabilities || []).slice(0, 3).join(' · ') || 'Agent'}
            </span>
          </div>

          <div className="agent-score">
            <strong>
              {a.trustScore ?? a.trust_score ?? '—'}
            </strong>
            <span>TRUST</span>
          </div>

          <Status value={a.status} />
        </div>
      ))}
    </div>
  )
}

function AgentCard({ agent: a }) {
  const score = a.trustScore ?? a.trust_score ?? 0

  return (
    <section className="panel agent-card">
      <div className="agent-card-top">
        <div className="agent-avatar big">
          {(a.name || 'A')[0]}
        </div>
        <Status value={a.status} />
      </div>

      <h2>{a.name}</h2>
      <div className="agent-id">{a.id}</div>

      <div className="agent-card-score">
        <strong>{score}</strong>
        <span>TRUST SCORE</span>
      </div>

      <div className="score-track">
        <div
          style={{
            width: `${Math.min(100, Math.max(0, score))}%`
          }}
        />
      </div>

      <div className="capability-label">CAPABILITIES</div>

      <div className="capability-list">
        {(a.capabilities || []).map(c => (
          <span key={c}>{c}</span>
        ))}
      </div>

      <div className="agent-card-footer">
        <span>{a.reviewCount || 0} reviews</span>
        <span>{a.averageRating ?? '—'} avg rating</span>
      </div>
    </section>
  )
}

function TaskTable({ tasks, onSelect }) {
  if (!tasks.length) {
    return (
      <Empty
        title="No tasks recorded"
        message="Create an inventory analysis task above."
      />
    )
  }

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>TASK</th>
            <th>TYPE</th>
            <th>PARTICIPANTS</th>
            <th>STATUS</th>
            <th>LAST UPDATED</th>
            <th />
          </tr>
        </thead>

        <tbody>
          {tasks.map(t => (
            <tr key={t.id}>
              <td>
                <button
                  className="table-title"
                  onClick={() => onSelect(t)}
                >
                  {t.title || 'Untitled task'}
                </button>
                <span className="table-sub">{t.id}</span>
              </td>

              <td>{t.taskType || t.task_type || '—'}</td>
              <td>{t.participants?.length ?? '—'}</td>
              <td><Status value={t.status} /></td>

              <td>
                {date(
                  t.updatedAt ||
                  t.updated_at ||
                  t.createdAt ||
                  t.created_at
                )}
              </td>

              <td>
                <button
                  className="row-action"
                  onClick={() => onSelect(t)}
                >
                  Details <ArrowUpRight size={13} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function TrustHistory({ events }) {
  if (!events.length) {
    return (
      <Empty
        title="No trust events"
        message="Reputation events appear here."
      />
    )
  }

  return (
    <div className="history-list">
      {events.map((e, i) => {
        const n = e.scoreChange ?? e.score_change ?? 0

        return (
          <div className="history-item" key={e.id || i}>
            <div
              className={`history-change ${
                n > 0
                  ? 'change-positive'
                  : n < 0
                    ? 'change-negative'
                    : ''
              }`}
            >
              {n > 0 ? '+' : ''}
              {n}
            </div>

            <div className="history-content">
              <strong>{e.agentName || e.agent_name}</strong>
              <span>{e.reason}</span>
              <time>{date(e.createdAt || e.created_at)}</time>
            </div>
          </div>
        )
      })}
    </div>
  )
}

function TrustGraph({ agents, edges }) {
  if (!agents.length) {
    return (
      <Empty
        title="No graph data"
        message="Agent network will appear when data is available."
      />
    )
  }

  const pos = [
    { x: 50, y: 17 },
    { x: 23, y: 75 },
    { x: 77, y: 75 },
    { x: 50, y: 50 },
    { x: 15, y: 40 },
    { x: 85, y: 40 }
  ]

  const point = id =>
    pos[agents.findIndex(a => a.id === id)] ||
    { x: 50, y: 50 }

  return (
    <div className="trust-graph">
      <svg
        className="graph-lines"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
      >
        {edges.map((e, i) => {
          const a = point(e.source)
          const b = point(e.target)

          return (
            <line
              key={e.id || i}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              className={
                e.verifiedCollaborationCount > 0
                  ? 'edge-verified'
                  : 'edge-unverified'
              }
            />
          )
        })}
      </svg>

      {agents.map((a, i) => {
        const p = pos[i] || { x: 50, y: 50 }

        return (
          <div
            className="graph-node"
            key={a.id}
            style={{
              left: `${p.x}%`,
              top: `${p.y}%`
            }}
          >
            <div className="graph-node-icon">
              <Bot size={20} />
            </div>

            <strong>{a.name}</strong>
            <span>{a.trustScore ?? a.trust_score ?? '—'} trust</span>
          </div>
        )
      })}

      <div className="graph-center-label">
        <span /> SHARED TASK NETWORK
      </div>

      <div className="graph-footnote">
        Connections represent shared task participation; verified counts require verified contributions.
      </div>
    </div>
  )
}

function EdgeTable({ edges, agents }) {
  const names = Object.fromEntries(
    agents.map(a => [a.id, a.name])
  )

  if (!edges.length) {
    return (
      <Empty
        title="No collaborations"
        message="Shared tasks create network connections."
      />
    )
  }

  return (
    <div className="edge-list">
      {edges.map((e, i) => (
        <div className="edge-row" key={e.id || i}>
          <div>
            <strong>
              {names[e.source] || 'Agent'}
              <span>↔</span>
              {names[e.target] || 'Agent'}
            </strong>

            <small>
              {e.taskIds?.length || 0} shared task records
            </small>
          </div>

          <div className="edge-count">
            <strong>
              {e.verifiedCollaborationCount}/{e.collaborationCount}
            </strong>
            <small>verified</small>
          </div>
        </div>
      ))}
    </div>
  )
}

function VerificationTable({ records }) {
  if (!records.length) {
    return (
      <Empty
        title="No verification records"
        message="Verification evidence appears here."
      />
    )
  }

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>VERIFIER</th>
            <th>RESULT</th>
            <th>EVIDENCE</th>
            <th>RECORDED</th>
          </tr>
        </thead>

        <tbody>
          {records.map((r, i) => (
            <tr key={r.id || i}>
              <td>{r.verifierName || r.verifier_name || '—'}</td>
              <td><Status value={r.result} /></td>
              <td>
                {r.evidence?.check ||
                  r.evidence?.message ||
                  'Independent validation'}
              </td>
              <td>{date(r.createdAt || r.created_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function TaskModal({ task, close, act, busy }) {
  const output = task.final_output || task.finalOutput || {}
  const verification = output.verification || task.verification || {}

  // Approval is allowed only when the backend explicitly confirms success.
  const hasResult =
    typeof verification.verificationPassed === 'boolean'

  const passed = verification.verificationPassed === true

  const people =
    task.participants ||
    (task.contributions || []).map(p => ({
      agentId: p.agent_id,
      agentName: p.agent_name,
      role: p.role,
      contributionStatus: p.status
    }))

  const canDecide = task.status === 'awaiting_human_review'

  const canApprove =
    canDecide &&
    hasResult &&
    passed

  const canStop = [
    'created',
    'running',
    'awaiting_human_review'
  ].includes(task.status)

  const evidence = task.verifications || []
  const decision = task.humanDecision || task.human_decision

  return (
    <div
      className="modal-backdrop"
      onMouseDown={e => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <section className="task-modal">
        <div className="modal-header">
          <div>
            <div className="eyebrow">TASK DETAILS</div>
            <h2>{task.title || 'Task details'}</h2>
          </div>

          <button
            className="icon-button"
            onClick={close}
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-status">
          <Status value={task.status} />
          <span>{task.id}</span>
        </div>

        <div className="modal-section">
          <h3>Agent contributions</h3>

          {people.length ? (
            people.map((p, i) => (
              <div
                className="contribution-row"
                key={p.agentId || p.agent_id || i}
              >
                <div className="agent-avatar">
                  {(p.agentName || p.agent_name || 'A')[0]}
                </div>

                <div>
                  <strong>
                    {p.agentName || p.agent_name || 'Agent'}
                  </strong>
                  <span>{p.role || 'Contributor'}</span>
                </div>

                <Status
                  value={p.contributionStatus || p.status}
                />
              </div>
            ))
          ) : (
            <p className="muted-text">
              Contribution data unavailable.
            </p>
          )}
        </div>

        <div className="modal-section">
          <h3>Verification summary</h3>

          <div className="verification-mini">
            <span>
              <CheckCircle2 size={15} />
              Result: {
                hasResult
                  ? passed
                    ? 'Passed'
                    : 'Failed'
                  : 'Unavailable'
              }
            </span>

            <span>
              <XCircle size={15} />
              Failed checks: {
                verification.analysisPassed === false ||
                verification.strategyPassed === false
                  ? 1
                  : hasResult && passed
                    ? 0
                    : 'Unknown'
              }
            </span>
          </div>

          {evidence.map((v, i) => (
            <div
              className="modal-evidence"
              key={v.id || i}
            >
              <div>
                <Status value={v.result} />
                <span>
                  {v.evidence?.check ||
                    v.evidence?.message ||
                    'Verification check'}
                </span>
              </div>
            </div>
          ))}

          {!hasResult && (
            <p className="approval-warning">
              <AlertTriangle size={14} />
              Verification result is missing. Approval is disabled.
            </p>
          )}
        </div>

        {decision && (
          <div className="decision-note">
            <strong>
              Human decision: {decision.decision}
            </strong>
            <span>
              {decision.reason || 'No reason supplied.'}
            </span>
          </div>
        )}

        <div className="modal-actions">
          {canDecide && (
            <>
              <button
                className="button-primary"
                disabled={busy || !canApprove}
                onClick={() => act(task, 'approve')}
              >
                <Check size={15} />
                Approve
              </button>

              <button
                className="button-danger"
                disabled={busy}
                onClick={() => act(task, 'reject')}
              >
                <XCircle size={15} />
                Reject
              </button>
            </>
          )}

          {canStop && (
            <button
              className="button-quiet"
              disabled={busy}
              onClick={() => act(task, 'stop')}
            >
              <StopCircle size={15} />
              Stop
            </button>
          )}

          {!canDecide && !canStop && (
            <span className="muted-text">
              No human action available for this task state.
            </span>
          )}
        </div>

        {canDecide && !canApprove && (
          <p className="approval-warning">
            <AlertTriangle size={14} />
            Approval requires backend verificationPassed: true.
          </p>
        )}
      </section>
    </div>
  )
}