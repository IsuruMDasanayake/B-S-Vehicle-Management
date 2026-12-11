import { useState, useEffect, useCallback } from 'react';
import {
  Sun, Plus, Upload, Download, Trash2, CloudSun, X, AlertTriangle, CheckCircle2
} from 'lucide-react';
import {
  ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend
} from 'recharts';
import api from '../../../services/api';
import toast from 'react-hot-toast';
import { OM_PRIMARY, formatCurrencyLkr } from './omConstants';

const OmGeneration = () => {
  const [plants, setPlants] = useState([]);
  const [logs, setLogs] = useState([]);
  const [summary, setSummary] = useState({});
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [plantFilter, setPlantFilter] = useState('');
  const [fromDate, setFromDate] = useState(() => new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10));
  const [toDate, setToDate] = useState(() => new Date().toISOString().slice(0, 10));

  // Entry Modal
  const [showEntry, setShowEntry] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fetchingSat, setFetchingSat] = useState(false);
  const [form, setForm] = useState({
    om_plant_id: '',
    log_date: new Date().toISOString().slice(0, 10),
    exported_kwh: '',
    poa_irradiance_kwh_m2: '',
    irradiance_source: 'pyranometer',
    daylight_hours: 12,
    grid_outage_hours: 0,
    plant_downtime_hours: 0,
    ambient_temp_c: '',
    notes: '',
  });

  // Bulk Import Modal
  const [showImport, setShowImport] = useState(false);
  const [importPlantId, setImportPlantId] = useState('');
  const [importFile, setImportFile] = useState(null);
  const [importing, setImporting] = useState(false);

  const loadRefs = useCallback(async () => {
    try {
      const res = await api.get('/solar/om/plants');
      setPlants(res.data || []);
    } catch {
      // silent
    }
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = { from_date: fromDate, to_date: toDate };
      if (plantFilter) params.om_plant_id = plantFilter;
      const [gRes, aRes] = await Promise.all([
        api.get('/solar/om/generation', { params }),
        api.get('/solar/om/alerts', { params: { status: 'open', ...(plantFilter ? { om_plant_id: plantFilter } : {}) } }),
      ]);
      setLogs(gRes.data?.logs || []);
      setSummary(gRes.data?.summary || {});
      setAlerts(aRes.data || []);
    } catch {
      toast.error('Failed to load generation data');
    } finally {
      setLoading(false);
    }
  }, [plantFilter, fromDate, toDate]);

  useEffect(() => { loadRefs(); }, [loadRefs]);
  useEffect(() => { loadData(); }, [loadData]);

  const handleFetchSatellite = async () => {
    if (!form.om_plant_id || !form.log_date) {
      toast.error('Select plant and date first');
      return;
    }
    setFetchingSat(true);
    try {
      const res = await api.post('/solar/om/generation/satellite-preview', {
        om_plant_id: form.om_plant_id,
        log_date: form.log_date,
      });
      setForm(f => ({
        ...f,
        poa_irradiance_kwh_m2: res.data.poa_irradiance_kwh_m2,
        irradiance_source: 'satellite',
        ambient_temp_c: res.data.ambient_temp_c ?? f.ambient_temp_c,
      }));
      toast.success(`Fetched satellite irradiance: ${res.data.poa_irradiance_kwh_m2} kWh/m²`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Satellite fetch failed');
    } finally {
      setFetchingSat(false);
    }
  };

  const handleSaveEntry = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/solar/om/generation', {
        ...form,
        exported_kwh: Number(form.exported_kwh),
        poa_irradiance_kwh_m2: form.poa_irradiance_kwh_m2 === '' ? null : Number(form.poa_irradiance_kwh_m2),
        ambient_temp_c: form.ambient_temp_c === '' ? null : Number(form.ambient_temp_c),
      });
      toast.success('Daily generation logged & KPIs calculated');
      setShowEntry(false);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save generation log');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      const res = await api.get('/solar/om/generation/import-template', { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'om_generation_import_template.csv';
      a.click();
      window.URL.revokeObjectURL(url);
    } catch {
      toast.error('Failed to download template');
    }
  };

  const handleBulkImport = async (e) => {
    e.preventDefault();
    if (!importPlantId || !importFile) return;
    setImporting(true);
    try {
      const fd = new FormData();
      fd.append('om_plant_id', importPlantId);
      fd.append('file', importFile);
      const res = await api.post('/solar/om/generation/bulk-import', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success(res.data?.message || 'Generation logs imported');
      setShowImport(false);
      setImportFile(null);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  const handleConvertAlert = async (alertId) => {
    try {
      const res = await api.post(`/solar/om/alerts/${alertId}/convert-wo`);
      toast.success(`Corrective WO ${res.data.wo_number} created from alert`);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to convert alert');
    }
  };

  const handleDeleteLog = async (id) => {
    if (!window.confirm('Delete this generation log?')) return;
    try {
      await api.delete(`/solar/om/generation/${id}`);
      toast.success('Deleted');
      loadData();
    } catch {
      toast.error('Delete failed');
    }
  };

  // Chart series (chronological)
  const chartData = [...logs].reverse().map(l => ({
    date: l.log_date,
    actual_mwh: Number((l.exported_kwh / 1000).toFixed(3)),
    expected_mwh: l.expected_kwh ? Number((l.expected_kwh / 1000).toFixed(3)) : null,
    pr: l.performance_ratio,
  }));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Header */}
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.6rem', marginBottom: '0.2rem' }}>Generation &amp; Performance (IEC 61724-1)</h1>
          <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.875rem' }}>
            Daily meter export, pyranometer or satellite irradiance, PR, availability &amp; underperformance alerts
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <button className="btn btn-outline" onClick={handleDownloadTemplate}><Download size={15} /> CSV Template</button>
          <button className="btn btn-outline" onClick={() => { setImportPlantId(plantFilter || (plants[0]?.id ? String(plants[0].id) : '')); setShowImport(true); }}>
            <Upload size={15} /> Bulk CSV Upload
          </button>
          <button className="btn btn-primary" onClick={() => { setForm(f => ({ ...f, om_plant_id: plantFilter || (plants[0]?.id ? String(plants[0].id) : '') })); setShowEntry(true); }}>
            <Plus size={16} /> Log Daily Generation
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="card" style={{ padding: '1rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <select className="form-control" style={{ width: 'auto', minWidth: '180px' }} value={plantFilter} onChange={e => setPlantFilter(e.target.value)}>
          <option value="">All Plants</option>
          {plants.map(p => <option key={p.id} value={p.id}>{p.plant_code} – {p.name}</option>)}
        </select>
        <input type="date" className="form-control" style={{ width: 'auto' }} value={fromDate} onChange={e => setFromDate(e.target.value)} />
        <span style={{ color: 'var(--text-muted)' }}>to</span>
        <input type="date" className="form-control" style={{ width: 'auto' }} value={toDate} onChange={e => setToDate(e.target.value)} />
      </div>

      {/* KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '1rem' }}>
        <div className="card" style={{ padding: '1.1rem', borderTop: `3px solid ${OM_PRIMARY}` }}>
          <div style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)' }}>EXPORTED ENERGY</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>{((summary.total_exported_kwh || 0) / 1000).toFixed(2)} MWh</div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{summary.days_logged || 0} log entries</div>
        </div>
        <div className="card" style={{ padding: '1.1rem', borderTop: '3px solid #10b981' }}>
          <div style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)' }}>AVG PERFORMANCE RATIO</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 700, color: (summary.avg_pr ?? 80) >= 75 ? '#059669' : '#d97706' }}>
            {summary.avg_pr !== null && summary.avg_pr !== undefined ? `${summary.avg_pr}%` : '—'}
          </div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Target 75–85%</div>
        </div>
        <div className="card" style={{ padding: '1.1rem', borderTop: '3px solid #0284c7' }}>
          <div style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)' }}>CONTRACTUAL AVAIL.</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>{summary.avg_contractual_avail ?? 100}%</div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Excludes grid outages</div>
        </div>
        <div className="card" style={{ padding: '1.1rem', borderTop: '3px solid #ec4899' }}>
          <div style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)' }}>EST. LOST REVENUE</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>{formatCurrencyLkr(summary.total_lost_lkr)}</div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{Number(summary.total_lost_kwh || 0).toLocaleString()} kWh lost</div>
        </div>
      </div>

      {/* Open Underperformance Alerts */}
      {alerts.length > 0 && (
        <div className="card" style={{ padding: '1.15rem', borderLeft: '4px solid #dc2626', background: '#fef2f2' }}>
          <div style={{ fontWeight: 700, color: '#dc2626', display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.65rem' }}>
            <AlertTriangle size={17} /> Underperformance Alerts ({alerts.length})
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {alerts.map(al => (
              <div key={al.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', padding: '0.6rem 0.75rem', background: '#fff', borderRadius: 6, border: '1px solid #fecaca' }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{al.title}</div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{al.message}</div>
                </div>
                <button className="btn btn-danger" style={{ fontSize: '0.75rem', padding: '0.3rem 0.65rem' }} onClick={() => handleConvertAlert(al.id)}>
                  Create Corrective WO
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Actual vs Expected Generation Chart */}
      <div className="card" style={{ padding: '1.25rem' }}>
        <h3 style={{ fontSize: '1rem', marginBottom: '0.75rem' }}>Daily Actual vs Expected Generation (MWh) &amp; PR %</h3>
        {chartData.length === 0 ? (
          <div style={{ height: 220, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
            Log daily generation or upload a CSV to see generation charts.
          </div>
        ) : (
          <div style={{ height: 270 }}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="date" fontSize={11} />
                <YAxis yAxisId="left" fontSize={11} />
                <YAxis yAxisId="right" orientation="right" domain={[0, 100]} unit="%" fontSize={11} />
                <Tooltip />
                <Legend />
                <Bar yAxisId="left" dataKey="actual_mwh" name="Actual (MWh)" fill={OM_PRIMARY} radius={[4, 4, 0, 0]} />
                <Line yAxisId="left" type="monotone" dataKey="expected_mwh" name="Expected (MWh)" stroke="#10b981" strokeWidth={2} dot={false} />
                <Line yAxisId="right" type="monotone" dataKey="pr" name="PR (%)" stroke="#f59e0b" strokeWidth={2} dot={{ r: 2 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Logs Table */}
      <div className="card" style={{ padding: '1rem' }}>
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Plant</th>
                <th>Exported (kWh)</th>
                <th>POA (kWh/m²)</th>
                <th>Specific Yield</th>
                <th>PR %</th>
                <th>Contract. Avail</th>
                <th>Lost LKR</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={9} style={{ textAlign: 'center', padding: '2rem' }}>Loading...</td></tr>
              ) : logs.length === 0 ? (
                <tr><td colSpan={9} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>No generation logs in selected date range.</td></tr>
              ) : logs.map(l => (
                <tr key={l.id}>
                  <td style={{ fontWeight: 600 }}>{l.log_date}</td>
                  <td>{l.plant?.plant_code} – {l.plant?.name}</td>
                  <td style={{ fontWeight: 600 }}>{Number(l.exported_kwh).toLocaleString()}</td>
                  <td>
                    {l.poa_irradiance_kwh_m2 ?? '—'}
                    {l.poa_irradiance_kwh_m2 && (
                      <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginLeft: 4 }}>({l.irradiance_source})</span>
                    )}
                  </td>
                  <td>{l.specific_yield} kWh/kWp</td>
                  <td style={{ fontWeight: 700, color: l.performance_ratio !== null ? (l.performance_ratio < 70 ? '#dc2626' : '#059669') : 'var(--text-muted)' }}>
                    {l.performance_ratio !== null ? `${l.performance_ratio}%` : '—'}
                  </td>
                  <td>{l.contractual_availability}%</td>
                  <td>{formatCurrencyLkr(l.lost_lkr)}</td>
                  <td>
                    <button className="icon-btn delete" onClick={() => handleDeleteLog(l.id)}><Trash2 size={15} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Daily Entry Modal */}
      {showEntry && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card" style={{ width: '100%', maxWidth: '580px', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0 }}>Log Daily Generation</h3>
              <button className="icon-btn" onClick={() => setShowEntry(false)}><X size={20} /></button>
            </div>
            <form onSubmit={handleSaveEntry} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">Plant *</label>
                  <select className="form-control" required value={form.om_plant_id} onChange={e => setForm({ ...form, om_plant_id: e.target.value })}>
                    <option value="">-- Select Plant --</option>
                    {plants.map(p => <option key={p.id} value={p.id}>{p.plant_code} – {p.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label">Date *</label>
                  <input type="date" className="form-control" required value={form.log_date} onChange={e => setForm({ ...form, log_date: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">Exported AC Energy (kWh) *</label>
                  <input type="number" step="0.01" className="form-control" required placeholder="e.g. 215000"
                    value={form.exported_kwh} onChange={e => setForm({ ...form, exported_kwh: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">POA Irradiance (kWh/m²)</label>
                  <div style={{ display: 'flex', gap: '0.35rem' }}>
                    <input type="number" step="0.001" className="form-control" placeholder="e.g. 5.45"
                      value={form.poa_irradiance_kwh_m2} onChange={e => setForm({ ...form, poa_irradiance_kwh_m2: e.target.value })} />
                    <button type="button" className="btn btn-outline" title="Fetch Free Open-Meteo Satellite Irradiance" disabled={fetchingSat} onClick={handleFetchSatellite}>
                      <CloudSun size={16} />
                    </button>
                  </div>
                </div>
                <div>
                  <label className="form-label">Grid Outage Hours (Excluded)</label>
                  <input type="number" step="0.1" className="form-control" value={form.grid_outage_hours} onChange={e => setForm({ ...form, grid_outage_hours: Number(e.target.value) })} />
                </div>
                <div>
                  <label className="form-label">Plant Downtime Hours</label>
                  <input type="number" step="0.1" className="form-control" value={form.plant_downtime_hours} onChange={e => setForm({ ...form, plant_downtime_hours: Number(e.target.value) })} />
                </div>
              </div>
              <div>
                <label className="form-label">Notes</label>
                <textarea className="form-control" rows={2} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowEntry(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save & Calculate KPIs'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk CSV Import Modal */}
      {showImport && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card" style={{ width: '100%', maxWidth: '460px', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0 }}>Bulk Upload Daily Generation (CSV/Excel)</h3>
              <button className="icon-btn" onClick={() => setShowImport(false)}><X size={20} /></button>
            </div>
            <form onSubmit={handleBulkImport} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label className="form-label">Target Plant *</label>
                <select className="form-control" required value={importPlantId} onChange={e => setImportPlantId(e.target.value)}>
                  <option value="">-- Select Plant --</option>
                  {plants.map(p => <option key={p.id} value={p.id}>{p.plant_code} – {p.name}</option>)}
                </select>
              </div>
              <div>
                <label className="form-label">Upload File (.csv, .xlsx) *</label>
                <input type="file" accept=".csv,.xlsx,.xls" className="form-control" required onChange={e => setImportFile(e.target.files?.[0] || null)} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowImport(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={importing}>{importing ? 'Importing...' : 'Import Logs'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default OmGeneration;
