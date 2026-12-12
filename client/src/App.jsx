import React from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import {
  createSecret,
  deleteSecret,
  fetchSecret,
  fetchSecrets,
  fetchSummary,
  getErrorMessage,
  renewSecret,
  updateSecret
} from './api.js';

const STATUSES = ['Expired', 'Critical', 'Warning', 'Healthy'];
const SECRET_TYPES = [
  ['api_key', 'API key'],
  ['tls_cert', 'TLS certificate'],
  ['token', 'Token'],
  ['db_password', 'Database password']
];

function PageState({ kind, message, onRetry }) {
  return (
    <div className={`page-state page-state--${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      <span className="state-mark" aria-hidden="true">
        {kind === 'loading' ? <span className="spinner" /> : kind === 'error' ? '!' : '↗'}
      </span>
      <div>
        <strong>{kind === 'loading' ? 'Loading your secrets' : kind === 'error' ? 'Could not load this page' : 'Nothing here yet'}</strong>
        <p>{message}</p>
        {onRetry && <button className="button button--secondary button--small" onClick={onRetry}>Try again</button>}
      </div>
    </div>
  );
}

function StatusBadge({ status }) {
  const style = status === 'Expired' || status === 'Critical'
    ? 'danger'
    : status === 'Warning'
      ? 'warning'
      : 'healthy';
  return <span className={`badge badge--${style}`}>{status}</span>;
}

function formatDate(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' }).format(new Date(value));
}

const toDateInputValue = (iso) => {
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

function AppLayout() {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link className="brand" to="/">
          <span className="brand-mark">K</span>
          <span>keywatch<span className="brand-dot">.</span></span>
        </Link>
        <p className="nav-caption">WORKSPACE</p>
        <nav className="primary-nav" aria-label="Main navigation">
          <NavLink to="/" end className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}>
            <span className="nav-icon">⌂</span> Overview
          </NavLink>
          <NavLink to="/secrets" className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}>
            <span className="nav-icon">▤</span> Secrets
          </NavLink>
        </nav>
        <div className="sidebar-bottom">
          <span className="connection-dot" />
          <span>Expiry monitoring</span>
          <span className="live-label">LIVE</span>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <span className="breadcrumb">Workspace <span>/</span> <strong>Secrets manager</strong></span>
          <Link className="button button--primary topbar-action" to="/secrets/new"><span>＋</span> Add secret</Link>
        </header>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/secrets" element={<SecretsPage />} />
          <Route path="/secrets/new" element={<SecretFormPage />} />
          <Route path="/secrets/:id/edit" element={<SecretFormPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
    </div>
  );
}

function DashboardPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [summary, secrets] = await Promise.all([fetchSummary(), fetchSecrets()]);
      setData({ summary, secrets });
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <section className="page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">MONITORING</p>
          <h1>Overview</h1>
          <p className="page-subtitle">A clear view of your credentials and what needs attention.</p>
        </div>
        <span className="updated-note"><span className="connection-dot" /> Expiry status is up to date</span>
      </div>

      {loading ? <PageState kind="loading" message="Fetching the latest expiry summary…" /> : error ? (
        <PageState kind="error" message={error} onRetry={load} />
      ) : data?.summary.total === 0 ? (
        <PageState kind="empty" message="Add your first secret to start monitoring expiry dates." />
      ) : (
        <>
          <div className="section-title-row">
            <div><h2>Expiry health</h2><p>Secrets grouped by current expiry status</p></div>
            <Link className="text-link" to="/secrets">View all secrets <span>→</span></Link>
          </div>
          <div className="summary-grid">
            {STATUSES.map((status, index) => (
              <article className={`summary-card summary-card--${status.toLowerCase()}`} key={status}>
                <div className="summary-card-top">
                  <span>{status}</span>
                  <span className="summary-icon">{['!', '⌛', '◷', '✓'][index]}</span>
                </div>
                <strong className="summary-number">{data.summary[status] ?? 0}</strong>
                <span className="summary-caption">secrets</span>
              </article>
            ))}
          </div>

          <section className="panel upcoming-panel">
            <div className="panel-heading">
              <div><h2>Expiring soon</h2><p>Credentials that need attention in the next 30 days</p></div>
              <span className="count-pill">{data.secrets.filter((secret) => ['Critical', 'Warning'].includes(secret.status)).length} items</span>
            </div>
            {data.secrets.filter((secret) => ['Critical', 'Warning'].includes(secret.status)).length === 0 ? (
              <div className="inline-empty"><span className="success-check">✓</span><span>You're all clear — nothing is expiring soon.</span></div>
            ) : (
              <div className="upcoming-list">
                {data.secrets.filter((secret) => ['Critical', 'Warning'].includes(secret.status)).slice(0, 6).map((secret) => (
                  <Link className="upcoming-item" to="/secrets" key={secret.id}>
                    <span className={`secret-symbol secret-symbol--${secret.status.toLowerCase()}`}>{secret.type === 'tls_cert' ? '◇' : secret.type === 'db_password' ? '▤' : '⌘'}</span>
                    <span className="upcoming-main"><strong>{secret.name}</strong><small>{secret.owner} <span>·</span> {secret.environment}</small></span>
                    <span className="upcoming-date">{formatDate(secret.expiryDate)}</span>
                    <StatusBadge status={secret.status} />
                  </Link>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </section>
  );
}

function SecretsPage() {
  const [secrets, setSecrets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [filters, setFilters] = useState({ status: '', owner: '', environment: '', type: '' });
  const [renewing, setRenewing] = useState(null);
  const [renewDate, setRenewDate] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setSecrets(await fetchSecrets());
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const options = useMemo(() => ({
    owner: [...new Set(secrets.map((secret) => secret.owner))].sort(),
    environment: [...new Set(secrets.map((secret) => secret.environment))].sort()
  }), [secrets]);

  const filteredSecrets = useMemo(() => secrets.filter((secret) => (
    (!filters.status || secret.status === filters.status)
    && (!filters.owner || secret.owner === filters.owner)
    && (!filters.environment || secret.environment === filters.environment)
    && (!filters.type || secret.type === filters.type)
  )), [filters, secrets]);

  function setFilter(key, value) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  async function handleDelete(secret) {
    if (!window.confirm(`Delete "${secret.name}"? This action cannot be undone.`)) return;
    setActionError('');
    setActionBusy(true);
    try {
      await deleteSecret(secret.id);
      setSecrets((current) => current.filter((item) => item.id !== secret.id));
    } catch (requestError) {
      setActionError(getErrorMessage(requestError));
    } finally {
      setActionBusy(false);
    }
  }

  async function handleRenew(event) {
    event.preventDefault();
    if (!renewing || !renewDate) return;
    setActionError('');
    setActionBusy(true);
    try {
      const updated = await renewSecret(renewing.id, new Date(`${renewDate}T00:00:00`).toISOString());
      setSecrets((current) => current.map((item) => item.id === updated.id ? updated : item));
      setRenewing(null);
      setRenewDate('');
    } catch (requestError) {
      setActionError(getErrorMessage(requestError));
    } finally {
      setActionBusy(false);
    }
  }

  return (
    <section className="page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">INVENTORY</p>
          <h1>Secrets</h1>
          <p className="page-subtitle">Manage credentials, owners, environments, and expiry dates.</p>
        </div>
        <Link className="button button--primary" to="/secrets/new"><span>＋</span> Add secret</Link>
      </div>

      {loading ? <PageState kind="loading" message="Loading your secret inventory…" /> : error ? (
        <PageState kind="error" message={error} onRetry={load} />
      ) : secrets.length === 0 ? (
        <PageState kind="empty" message="Your inventory is empty. Add a secret to get started." />
      ) : (
        <>
          <div className="inventory-meta"><span><strong>{filteredSecrets.length}</strong> of {secrets.length} secrets</span><span>Sorted by expiry date</span></div>
          <div className="filter-bar">
            <span className="filter-label">FILTER BY</span>
            <select aria-label="Filter by status" value={filters.status} onChange={(event) => setFilter('status', event.target.value)}>
              <option value="">All statuses</option>
              {STATUSES.map((status) => <option key={status}>{status}</option>)}
            </select>
            <select aria-label="Filter by owner" value={filters.owner} onChange={(event) => setFilter('owner', event.target.value)}>
              <option value="">All owners</option>
              {options.owner.map((owner) => <option key={owner}>{owner}</option>)}
            </select>
            <select aria-label="Filter by environment" value={filters.environment} onChange={(event) => setFilter('environment', event.target.value)}>
              <option value="">All environments</option>
              {options.environment.map((environment) => <option key={environment}>{environment}</option>)}
            </select>
            <select aria-label="Filter by type" value={filters.type} onChange={(event) => setFilter('type', event.target.value)}>
              <option value="">All types</option>
              {SECRET_TYPES.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
            </select>
            {Object.values(filters).some(Boolean) && <button className="clear-filters" onClick={() => setFilters({ status: '', owner: '', environment: '', type: '' })}>Clear filters</button>}
          </div>

          {actionError && <div className="action-error" role="alert">{actionError}</div>}
          {filteredSecrets.length === 0 ? (
            <div className="panel table-empty"><span className="empty-search">⌕</span><strong>No secrets match these filters</strong><span>Try changing or clearing your filters.</span></div>
          ) : (
            <div className="panel table-panel">
              <div className="table-scroll">
                <table>
                  <thead><tr><th>SECRET</th><th>TYPE</th><th>OWNER</th><th>ENVIRONMENT</th><th>EXPIRY DATE</th><th>STATUS</th><th><span className="sr-only">Actions</span></th></tr></thead>
                  <tbody>
                    {filteredSecrets.map((secret) => (
                      <tr key={secret.id}>
                        <td><span className="table-secret"><span className="table-secret-icon">{secret.type === 'tls_cert' ? '◇' : secret.type === 'db_password' ? '▤' : '⌘'}</span><span><strong>{secret.name}</strong><small>{secret.usedIn?.join(', ') || 'No services listed'}</small></span></span></td>
                        <td>{SECRET_TYPES.find(([value]) => value === secret.type)?.[1] || secret.type}</td>
                        <td>{secret.owner}</td>
                        <td><span className="environment-tag">{secret.environment}</span></td>
                        <td>{formatDate(secret.expiryDate)}</td>
                        <td><StatusBadge status={secret.status} /></td>
                        <td><div className="row-actions">
                          <Link className="icon-action" title="Edit secret" aria-label={`Edit ${secret.name}`} to={`/secrets/${secret.id}/edit`}>✎</Link>
                          <button className="icon-action renew-action" title="Renew secret" aria-label={`Renew ${secret.name}`} disabled={actionBusy} onClick={() => { setRenewing(secret); setRenewDate(''); }}>↻</button>
                          <button className="icon-action delete-action" title="Delete secret" aria-label={`Delete ${secret.name}`} disabled={actionBusy} onClick={() => handleDelete(secret)}>×</button>
                        </div></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {renewing && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !actionBusy) setRenewing(null); }}>
          <section className="renew-modal" role="dialog" aria-modal="true" aria-labelledby="renew-title">
            <button className="modal-close" aria-label="Close" disabled={actionBusy} onClick={() => setRenewing(null)}>×</button>
            <p className="eyebrow">UPDATE CREDENTIAL</p>
            <h2 id="renew-title">Renew {renewing.name}</h2>
            <p className="modal-copy">Choose the new expiry date. The secret's status will update automatically.</p>
            <form onSubmit={handleRenew}>
              <label className="field-label" htmlFor="renew-date">New expiry date <span>*</span></label>
              <input id="renew-date" type="date" required value={renewDate} onChange={(event) => setRenewDate(event.target.value)} />
              <div className="modal-actions"><button type="button" className="button button--secondary" disabled={actionBusy} onClick={() => setRenewing(null)}>Cancel</button><button type="submit" className="button button--primary" disabled={actionBusy || !renewDate}>{actionBusy ? 'Saving…' : 'Update expiry'}</button></div>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}

function SecretFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const editing = Boolean(id);
  const [loading, setLoading] = useState(editing);
  const [loadError, setLoadError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [values, setValues] = useState({
    name: '', type: 'api_key', owner: '', environment: '', expiryDate: '', usedIn: '', notes: ''
  });

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setLoadError('');
    try {
      const secret = await fetchSecret(id);
      setValues({
        name: secret.name || '',
        type: secret.type || 'api_key',
        owner: secret.owner || '',
        environment: secret.environment || '',
        expiryDate: secret.expiryDate ? toDateInputValue(secret.expiryDate) : '',
        usedIn: (secret.usedIn || []).join('\n'),
        notes: secret.notes || ''
      });
    } catch (requestError) {
      setLoadError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  function updateField(event) {
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }));
    setErrors((current) => ({ ...current, [event.target.name]: '' }));
  }

  function validate() {
    const next = {};
    for (const field of ['name', 'owner', 'environment', 'expiryDate']) {
      if (!values[field].trim()) next[field] = 'This field is required.';
    }
    if (!SECRET_TYPES.some(([type]) => type === values.type)) next.type = 'Choose a valid secret type.';
    if (values.expiryDate && Number.isNaN(Date.parse(values.expiryDate))) next.expiryDate = 'Enter a valid expiry date.';
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitError('');
    if (!validate()) return;
    setSaving(true);
    const payload = {
      name: values.name.trim(),
      type: values.type,
      owner: values.owner.trim(),
      environment: values.environment.trim(),
      expiryDate: new Date(`${values.expiryDate}T00:00:00`).toISOString(),
      usedIn: values.usedIn.split(/\r?\n/).map((item) => item.trim()).filter(Boolean),
      notes: values.notes.trim()
    };
    try {
      if (editing) await updateSecret(id, payload);
      else await createSecret(payload);
      navigate('/secrets');
    } catch (requestError) {
      setSubmitError(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <section className="page"><PageState kind="loading" message="Loading secret details…" /></section>;
  if (loadError) return <section className="page"><PageState kind="error" message={loadError} onRetry={load} /></section>;

  return (
    <section className="page form-page">
      <div className="page-heading">
        <div><p className="eyebrow">SECRET DETAILS</p><h1>{editing ? 'Edit secret' : 'Add a secret'}</h1><p className="page-subtitle">Keep ownership and expiry information current.</p></div>
      </div>
      <div className="form-layout">
        <form className="panel secret-form" onSubmit={handleSubmit} noValidate>
          {submitError && <div className="action-error" role="alert">{submitError}</div>}
          <div className="form-section-heading"><span className="form-step">01</span><div><h2>Basic information</h2><p>Identify the credential and its owner.</p></div></div>
          <div className="form-grid">
            <div className="form-field form-field--wide">
              <label className="field-label" htmlFor="name">Secret name <span>*</span></label>
              <input id="name" name="name" value={values.name} onChange={updateField} placeholder="e.g. Production Stripe API key" aria-invalid={Boolean(errors.name)} />
              {errors.name && <span className="field-error">{errors.name}</span>}
            </div>
            <div className="form-field">
              <label className="field-label" htmlFor="type">Secret type <span>*</span></label>
              <select id="type" name="type" value={values.type} onChange={updateField}>
                {SECRET_TYPES.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
              </select>
              {errors.type && <span className="field-error">{errors.type}</span>}
            </div>
            <div className="form-field">
              <label className="field-label" htmlFor="owner">Owner <span>*</span></label>
              <input id="owner" name="owner" value={values.owner} onChange={updateField} placeholder="Team or person" aria-invalid={Boolean(errors.owner)} />
              {errors.owner && <span className="field-error">{errors.owner}</span>}
            </div>
            <div className="form-field">
              <label className="field-label" htmlFor="environment">Environment <span>*</span></label>
              <input id="environment" name="environment" value={values.environment} onChange={updateField} placeholder="e.g. production" aria-invalid={Boolean(errors.environment)} />
              {errors.environment && <span className="field-error">{errors.environment}</span>}
            </div>
            <div className="form-field">
              <label className="field-label" htmlFor="expiryDate">Expiry date <span>*</span></label>
              <input id="expiryDate" name="expiryDate" type="date" value={values.expiryDate} onChange={updateField} aria-invalid={Boolean(errors.expiryDate)} />
              {errors.expiryDate && <span className="field-error">{errors.expiryDate}</span>}
            </div>
          </div>

          <div className="form-section-heading form-section-heading--separated"><span className="form-step">02</span><div><h2>Additional details</h2><p>Where the secret is used and helpful context.</p></div></div>
          <div className="form-field">
            <label className="field-label" htmlFor="usedIn">Used in</label>
            <textarea id="usedIn" name="usedIn" rows="3" value={values.usedIn} onChange={updateField} placeholder={'One service or application per line\nPayments API\nCustomer portal'} />
            <span className="field-hint">Add one service or application per line.</span>
          </div>
          <div className="form-field">
            <label className="field-label" htmlFor="notes">Notes</label>
            <textarea id="notes" name="notes" rows="3" value={values.notes} onChange={updateField} placeholder="Add any useful context…" />
          </div>
          <div className="form-actions"><Link className="button button--secondary" to="/secrets">Cancel</Link><button className="button button--primary" type="submit" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Create secret'}</button></div>
        </form>
        <aside className="form-aside">
          <div className="info-card"><span className="info-icon">✦</span><h3>Expiry status, automatically</h3><p>Your secret is classified based on its expiry date:</p><div className="info-status"><StatusBadge status="Critical" /><span>7 days or less</span></div><div className="info-status"><StatusBadge status="Warning" /><span>Within 30 days</span></div><div className="info-status"><StatusBadge status="Healthy" /><span>More than 30 days</span></div></div>
          <p className="privacy-note"><span>▣</span> This tracker stores metadata only. Never enter secret values or credentials here.</p>
        </aside>
      </div>
    </section>
  );
}

function NotFoundPage() {
  return <section className="page"><PageState kind="empty" message="This page doesn't exist. Head back to the overview." /><Link className="button button--primary" to="/">Go to overview</Link></section>;
}

export default function App() {
  return <AppLayout />;
}
