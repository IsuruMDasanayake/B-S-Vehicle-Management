import { useState, useEffect, useCallback } from 'react';
import { Droplets, Plus, Trash2, X, CheckCircle2, AlertTriangle } from 'lucide-react';
import api from '../../../services/api';
import toast from 'react-hot-toast';
import { OM_PRIMARY, formatCurrencyLkr } from './omConstants';

const OmCleaning = () => {
  const [plants, setPlants] = useState([]);
  const [logs, setLogs] = useState([]);
  const [recs, setRecs] = useState([]);
  const [plantFilter, setPlantFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    om_plant_id: '',
    cleaning_date: new Date().toISOString().slice(0, 10),
    blocks_cleaned: '',
    coverage_pct: 100,
    method: 'manual_water',
    water_used_litres: '',
    water_tds_ppm: '',
    crew_name: '',
    crew_size: '',
    cost_lkr: '',
    pre_cleaning_pr: '',
    post_cleaning_pr: '',
    notes: '',
  });
  const [beforePhoto, setBeforePhoto] = useState(null);
  const [afterPhoto, setAfterPhoto] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, cRes] = await Promise.all([
        api.get('/solar/om/plants'),
        api.get('/solar/om/cleaning', { params: plantFilter ? { om_plant_id: plantFilter } : {} }),
      ]);
      setPlants(pRes.data || []);
      setLogs(cRes.data?.logs || []);
      setRecs(cRes.data?.recommendations || []);
    } catch {
      toast.error('Failed to load cleaning logs');
    } finally {
      setLoading(false);
    }
  }, [plantFilter]);

  useEffect(() => { loadData(); }, [loadData]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => {
        if (v !== '' && v !== null) fd.append(k, v);
      });
      if (beforePhoto) fd.append('before_photo', beforePhoto);
      if (afterPhoto) fd.append('after_photo', afterPhoto);

      await api.post('/solar/om/cleaning', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('Module cleaning logged');
      setShowModal(false);
      setBeforePhoto(null);
      setAfterPhoto(null);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save cleaning log');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this cleaning log?')) return;
    try {
      await api.delete(`/solar/om/cleaning/${id}`);
      toast.success('Deleted');
      loadData();
    } catch {
      toast.error('Delete failed');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.6rem', marginBottom: '0.2rem' }}>Module Cleaning &amp; Soiling Logs</h1>
          <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.875rem' }}>
            Track washing cycles, water TDS (&lt; 200 ppm), coverage %, crew cost &amp; soiling recovery
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <select className="form-control" style={{ width: 'auto' }} value={plantFilter} onChange={e => setPlantFilter(e.target.value)}>
            <option value="">All Plants</option>
            {plants.map(p => <option key={p.id} value={p.id}>{p.plant_code} – {p.name}</option>)}
          </select>
          <button className="btn btn-primary" onClick={() => { setForm(f => ({ ...f, om_plant_id: plantFilter || (plants[0]?.id ? String(plants[0].id) : '') })); setShowModal(true); }}>
            <Plus size={16} /> Log Cleaning Cycle
          </button>
        </div>
      </div>

      {/* Cleaning Due Cards */}
      {recs.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: '0.85rem' }}>
          {recs.map(r => (
            <div key={r.om_plant_id} className="card" style={{
              padding: '1rem',
              borderLeft: `4px solid ${r.status === 'due' ? '#dc2626' : r.status === 'soon' ? '#f59e0b' : '#10b981'}`,
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: '0.88rem' }}>{r.plant_code} – {r.plant_name}</strong>
                {r.status === 'due' ? <AlertTriangle size={16} color="#dc2626" /> : <CheckCircle2 size={16} color="#10b981" />}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>
                {r.last_cleaned_date ? `Last cleaned: ${r.last_cleaned_date} (${r.days_since_clean}d ago)` : 'No cleaning logged yet'}
              </div>
              <div style={{ fontSize: '0.74rem', fontWeight: 700, marginTop: '0.3rem', color: r.status === 'due' ? '#dc2626' : r.status === 'soon' ? '#d97706' : '#059669' }}>
                {r.status === 'due' ? 'CLEANING DUE (≥ 30 days)' : r.status === 'soon' ? 'Due Soon' : 'Clean Cycle Healthy'}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Logs Table */}
      <div className="card" style={{ padding: '1rem' }}>
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Plant</th>
                <th>Blocks &amp; Coverage</th>
                <th>Method / Water</th>
                <th>TDS (ppm)</th>
                <th>PR Gain / Soiling</th>
                <th>Cost (LKR)</th>
                <th>Photos</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={9} style={{ textAlign: 'center', padding: '2rem' }}>Loading...</td></tr>
              ) : logs.length === 0 ? (
                <tr><td colSpan={9} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>No cleaning logs recorded yet.</td></tr>
              ) : logs.map(l => (
                <tr key={l.id}>
                  <td style={{ fontWeight: 600 }}>{l.cleaning_date}</td>
                  <td>{l.plant?.plant_code} – {l.plant?.name}</td>
                  <td>
                    <div>{l.blocks_cleaned || 'Full Array'}</div>
                    <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>{l.coverage_pct}% coverage</div>
                  </td>
                  <td>
                    <div style={{ textTransform: 'capitalize' }}>{l.method.replace('_', ' ')}</div>
                    {l.water_used_litres && <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>{Number(l.water_used_litres).toLocaleString()} L</div>}
                  </td>
                  <td style={{ fontWeight: 600, color: l.water_tds_ppm && l.water_tds_ppm > 200 ? '#dc2626' : '#059669' }}>
                    {l.water_tds_ppm ? `${l.water_tds_ppm} ppm` : '—'}
                  </td>
                  <td>
                    {l.soiling_loss_pct !== null ? `+${l.soiling_loss_pct}% recovered` : '—'}
                  </td>
                  <td>{formatCurrencyLkr(l.cost_lkr)}</td>
                  <td>
                    <div style={{ display: 'flex', gap: '0.35rem' }}>
                      {l.before_photo_url && <a href={l.before_photo_url} target="_blank" rel="noreferrer" style={{ fontSize: '0.75rem' }}>Before</a>}
                      {l.after_photo_url && <a href={l.after_photo_url} target="_blank" rel="noreferrer" style={{ fontSize: '0.75rem' }}>After</a>}
                      {!l.before_photo_url && !l.after_photo_url && '—'}
                    </div>
                  </td>
                  <td><button className="icon-btn delete" onClick={() => handleDelete(l.id)}><Trash2 size={15} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Cleaning Modal */}
      {showModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card" style={{ width: '100%', maxWidth: '620px', maxHeight: '90vh', overflowY: 'auto', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0 }}>Log Module Cleaning</h3>
              <button className="icon-btn" onClick={() => setShowModal(false)}><X size={20} /></button>
            </div>
            <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">Plant *</label>
                  <select className="form-control" required value={form.om_plant_id} onChange={e => setForm({ ...form, om_plant_id: e.target.value })}>
                    <option value="">-- Select Plant --</option>
                    {plants.map(p => <option key={p.id} value={p.id}>{p.plant_code} – {p.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label">Cleaning Date *</label>
                  <input type="date" className="form-control" required value={form.cleaning_date} onChange={e => setForm({ ...form, cleaning_date: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">Blocks / Rows Cleaned</label>
                  <input type="text" className="form-control" placeholder="e.g. Blocks A–D (All Strings)" value={form.blocks_cleaned} onChange={e => setForm({ ...form, blocks_cleaned: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">Method</label>
                  <select className="form-control" value={form.method} onChange={e => setForm({ ...form, method: e.target.value })}>
                    <option value="manual_water">Manual Water Wash</option>
                    <option value="dry_brush">Dry Brush</option>
                    <option value="robot">Cleaning Robot</option>
                    <option value="rain_assisted">Rain Assisted</option>
                  </select>
                </div>
                <div>
                  <label className="form-label">Water Used (Litres)</label>
                  <input type="number" className="form-control" value={form.water_used_litres} onChange={e => setForm({ ...form, water_used_litres: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">Water TDS (ppm — target &lt; 200)</label>
                  <input type="number" className="form-control" value={form.water_tds_ppm} onChange={e => setForm({ ...form, water_tds_ppm: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">Pre-Cleaning PR (%)</label>
                  <input type="number" step="0.1" className="form-control" value={form.pre_cleaning_pr} onChange={e => setForm({ ...form, pre_cleaning_pr: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">Post-Cleaning PR (%)</label>
                  <input type="number" step="0.1" className="form-control" value={form.post_cleaning_pr} onChange={e => setForm({ ...form, post_cleaning_pr: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">Crew / Contractor Name</label>
                  <input type="text" className="form-control" value={form.crew_name} onChange={e => setForm({ ...form, crew_name: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">Cost (LKR)</label>
                  <input type="number" className="form-control" value={form.cost_lkr} onChange={e => setForm({ ...form, cost_lkr: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">Before Photo</label>
                  <input type="file" accept="image/*" className="form-control" onChange={e => setBeforePhoto(e.target.files?.[0] || null)} />
                </div>
                <div>
                  <label className="form-label">After Photo</label>
                  <input type="file" accept="image/*" className="form-control" onChange={e => setAfterPhoto(e.target.files?.[0] || null)} />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save Cleaning Log'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default OmCleaning;
