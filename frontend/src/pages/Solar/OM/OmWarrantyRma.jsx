import { useState, useEffect, useCallback } from 'react';
import { Shield, Plus, Trash2, X } from 'lucide-react';
import api from '../../../services/api';
import toast from 'react-hot-toast';
import { OM_PRIMARY } from './omConstants';

const RMA_STATUSES = ['opened', 'approved', 'dispatched', 'replacement_received', 'installed', 'closed', 'rejected'];

const OmWarrantyRma = () => {
  const [rmas, setRmas] = useState([]);
  const [warranties, setWarranties] = useState([]);
  const [summary, setSummary] = useState({});
  const [plants, setPlants] = useState([]);
  const [assets, setAssets] = useState([]);
  const [tab, setTab] = useState('rmas'); // rmas | warranties
  const [loading, setLoading] = useState(true);

  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    om_plant_id: '', om_asset_id: '', oem_name: 'Sungrow', claim_number: '',
    faulty_serial: '', failure_description: '', pause_sla: true,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [rRes, pRes] = await Promise.all([
        api.get('/solar/om/rmas'),
        api.get('/solar/om/plants'),
      ]);
      setRmas(rRes.data?.rmas || []);
      setWarranties(rRes.data?.warranties || []);
      setSummary(rRes.data?.summary || {});
      setPlants(pRes.data || []);
    } catch {
      toast.error('Failed to load warranty & RMA data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  useEffect(() => {
    if (!form.om_plant_id) { setAssets([]); return; }
    api.get('/solar/om/assets', { params: { om_plant_id: form.om_plant_id } })
      .then(res => setAssets(res.data || []))
      .catch(() => setAssets([]));
  }, [form.om_plant_id]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/solar/om/rmas', { ...form, om_asset_id: form.om_asset_id || null });
      toast.success('RMA claim created');
      setShowCreate(false);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create RMA');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (rmaId, status) => {
    try {
      await api.put(`/solar/om/rmas/${rmaId}`, { status });
      toast.success('RMA status updated');
      loadData();
    } catch {
      toast.error('Update failed');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this RMA case?')) return;
    try {
      await api.delete(`/solar/om/rmas/${id}`);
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
          <h1 style={{ fontSize: '1.6rem', marginBottom: '0.2rem' }}>Warranty Register &amp; OEM RMA Claims</h1>
          <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.875rem' }}>
            Equipment warranty expiry alerts (90-day window) &amp; OEM replacement tracking
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowCreate(true)}>
          <Plus size={16} /> Open RMA Claim
        </button>
      </div>

      {/* KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
        <div className="card" style={{ padding: '1.1rem', borderTop: `3px solid ${OM_PRIMARY}` }}>
          <div style={{ fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-muted)' }}>OPEN RMA CASES</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>{summary.open_rmas || 0}</div>
        </div>
        <div className="card" style={{ padding: '1.1rem', borderTop: '3px solid #f59e0b' }}>
          <div style={{ fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-muted)' }}>WARRANTIES EXPIRING (&lt;90D)</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 700, color: (summary.expiring_90d || 0) > 0 ? '#d97706' : '#059669' }}>{summary.expiring_90d || 0}</div>
        </div>
        <div className="card" style={{ padding: '1.1rem', borderTop: '3px solid #10b981' }}>
          <div style={{ fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-muted)' }}>ACTIVE WARRANTIES</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>{summary.active_count || 0}</div>
        </div>
        <div className="card" style={{ padding: '1.1rem', borderTop: '3px solid #ef4444' }}>
          <div style={{ fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-muted)' }}>EXPIRED WARRANTIES</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>{summary.expired_count || 0}</div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '0.5rem' }}>
        <button className={`btn ${tab === 'rmas' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setTab('rmas')}>
          OEM RMA Cases ({rmas.length})
        </button>
        <button className={`btn ${tab === 'warranties' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setTab('warranties')}>
          <Shield size={15} /> Asset Warranty Register ({warranties.length})
        </button>
      </div>

      {tab === 'rmas' ? (
        <div className="card" style={{ padding: '1rem' }}>
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>RMA #</th>
                  <th>Plant / Asset</th>
                  <th>OEM &amp; Claim #</th>
                  <th>Faulty Serial</th>
                  <th>SLA Pause</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={7} style={{ textAlign: 'center', padding: '2rem' }}>Loading...</td></tr>
                ) : rmas.length === 0 ? (
                  <tr><td colSpan={7} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>No RMA cases logged.</td></tr>
                ) : rmas.map(r => (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 700, color: OM_PRIMARY }}>{r.rma_number}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{r.plant?.plant_code}</div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{r.asset?.asset_code || 'General'}</div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{r.oem_name}</div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{r.claim_number || '—'}</div>
                    </td>
                    <td>{r.faulty_serial || '—'}</td>
                    <td>{r.pause_sla ? 'Yes' : 'No'}</td>
                    <td>
                      <select className="form-control" style={{ width: 'auto', fontSize: '0.78rem', padding: '0.25rem 0.5rem' }}
                        value={r.status} onChange={e => handleStatusChange(r.id, e.target.value)}>
                        {RMA_STATUSES.map(st => <option key={st} value={st}>{st.replace('_', ' ')}</option>)}
                      </select>
                    </td>
                    <td><button className="icon-btn delete" onClick={() => handleDelete(r.id)}><Trash2 size={15} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="card" style={{ padding: '1rem' }}>
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>Plant</th>
                  <th>Asset</th>
                  <th>Make / Model / S/N</th>
                  <th>Warranty End</th>
                  <th>Days Left</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {warranties.length === 0 ? (
                  <tr><td colSpan={6} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>No assets with warranty dates configured.</td></tr>
                ) : warranties.map(w => (
                  <tr key={w.id}>
                    <td>{w.plant_code}</td>
                    <td style={{ fontWeight: 600 }}>{w.asset_code} – {w.name}</td>
                    <td>{[w.make, w.model, w.serial_number].filter(Boolean).join(' · ') || '—'}</td>
                    <td>{w.warranty_end_date}</td>
                    <td style={{ fontWeight: 700, color: w.days_remaining < 0 ? '#dc2626' : w.days_remaining <= 90 ? '#d97706' : '#059669' }}>
                      {w.days_remaining < 0 ? `Expired (${Math.abs(w.days_remaining)}d ago)` : `${w.days_remaining} days`}
                    </td>
                    <td>
                      <span style={{
                        fontSize: '0.7rem', fontWeight: 700, padding: '0.15rem 0.5rem', borderRadius: 999, textTransform: 'uppercase',
                        background: w.warranty_status === 'active' ? '#ecfdf5' : w.warranty_status === 'expiring_soon' ? '#fffbeb' : '#fef2f2',
                        color: w.warranty_status === 'active' ? '#059669' : w.warranty_status === 'expiring_soon' ? '#d97706' : '#dc2626',
                      }}>
                        {w.warranty_status.replace('_', ' ')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showCreate && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card" style={{ width: '100%', maxWidth: '520px', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0 }}>Open OEM Warranty / RMA Claim</h3>
              <button className="icon-btn" onClick={() => setShowCreate(false)}><X size={20} /></button>
            </div>
            <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <select className="form-control" required value={form.om_plant_id} onChange={e => setForm({ ...form, om_plant_id: e.target.value, om_asset_id: '' })}>
                <option value="">-- Select Plant --</option>
                {plants.map(p => <option key={p.id} value={p.id}>{p.plant_code} – {p.name}</option>)}
              </select>
              <select className="form-control" value={form.om_asset_id} onChange={e => {
                const a = assets.find(x => String(x.id) === e.target.value);
                setForm({ ...form, om_asset_id: e.target.value, faulty_serial: a?.serial_number || form.faulty_serial, oem_name: a?.make || form.oem_name });
              }}>
                <option value="">-- Select Asset (Optional) --</option>
                {assets.map(a => <option key={a.id} value={a.id}>{a.asset_code} – {a.name}</option>)}
              </select>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <input className="form-control" required placeholder="OEM Name (e.g. Sungrow)" value={form.oem_name} onChange={e => setForm({ ...form, oem_name: e.target.value })} />
                <input className="form-control" placeholder="OEM Claim / Ticket #" value={form.claim_number} onChange={e => setForm({ ...form, claim_number: e.target.value })} />
              </div>
              <input className="form-control" placeholder="Faulty Serial Number" value={form.faulty_serial} onChange={e => setForm({ ...form, faulty_serial: e.target.value })} />
              <textarea className="form-control" rows={3} placeholder="Failure description & diagnostics..." value={form.failure_description} onChange={e => setForm({ ...form, failure_description: e.target.value })} />
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.84rem' }}>
                <input type="checkbox" checked={form.pause_sla} onChange={e => setForm({ ...form, pause_sla: e.target.checked })} />
                Pause contractual SLA clock while awaiting OEM replacement
              </label>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowCreate(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Creating...' : 'Create RMA'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default OmWarrantyRma;
