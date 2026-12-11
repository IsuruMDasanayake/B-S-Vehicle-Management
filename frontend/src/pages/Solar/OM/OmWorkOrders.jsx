import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Wrench, Plus, Search, AlertTriangle, CheckCircle2, X, Camera } from 'lucide-react';
import api from '../../../services/api';
import toast from 'react-hot-toast';
import {
  OM_PRIMARY, SEVERITY_META, WO_STATUS_META, FAULT_CATEGORIES
} from './omConstants';

const OmWorkOrders = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [workOrders, setWorkOrders] = useState([]);
  const [plants, setPlants] = useState([]);
  const [assets, setAssets] = useState([]);
  const [techLinks, setTechLinks] = useState([]);
  const [loading, setLoading] = useState(true);

  const [plantFilter, setPlantFilter] = useState(searchParams.get('plant') || '');
  const [severityFilter, setSeverityFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('active');
  const [search, setSearch] = useState(searchParams.get('search') || '');

  const [showCreate, setShowCreate] = useState(searchParams.get('new') === '1');
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    om_plant_id: searchParams.get('plant') || '',
    om_asset_id: searchParams.get('asset') || '',
    type: 'corrective',
    severity: 'P2',
    title: '',
    description: '',
    fault_category: 'inverter_trip',
    affected_capacity_kwp: '',
    is_grid_outage: false,
    requires_loto: true,
    assigned_technician_link_id: '',
  });

  const loadRefs = useCallback(async () => {
    try {
      const [pRes, tRes] = await Promise.all([
        api.get('/solar/om/plants'),
        api.get('/solar/om/technician-links'),
      ]);
      setPlants(pRes.data || []);
      setTechLinks(tRes.data || []);
    } catch {
      // silent
    }
  }, []);

  const loadAssetsForPlant = useCallback(async (pid) => {
    if (!pid) { setAssets([]); return; }
    try {
      const res = await api.get('/solar/om/assets', { params: { om_plant_id: pid } });
      setAssets(res.data || []);
    } catch {
      setAssets([]);
    }
  }, []);

  const fetchWorkOrders = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (plantFilter) params.om_plant_id = plantFilter;
      if (severityFilter) params.severity = severityFilter;
      if (statusFilter) params.status = statusFilter;
      if (search) params.search = search;
      const res = await api.get('/solar/om/work-orders', { params });
      setWorkOrders(res.data || []);
    } catch {
      toast.error('Failed to load work orders');
    } finally {
      setLoading(false);
    }
  }, [plantFilter, severityFilter, statusFilter, search]);

  useEffect(() => { loadRefs(); }, [loadRefs]);
  useEffect(() => { fetchWorkOrders(); }, [fetchWorkOrders]);
  useEffect(() => { loadAssetsForPlant(form.om_plant_id); }, [form.om_plant_id, loadAssetsForPlant]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        om_asset_id: form.om_asset_id || null,
        assigned_technician_link_id: form.assigned_technician_link_id || null,
        affected_capacity_kwp: form.affected_capacity_kwp ? Number(form.affected_capacity_kwp) : 0,
      };
      const res = await api.post('/solar/om/work-orders', payload);
      toast.success(`Work Order ${res.data.wo_number} created`);
      setShowCreate(false);
      if (searchParams.get('new')) {
        searchParams.delete('new');
        setSearchParams(searchParams, { replace: true });
      }
      navigate(`/solar/om/admin/work-orders/${res.data.id}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create work order');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Header */}
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.6rem', marginBottom: '0.2rem' }}>Work Orders (CMMS)</h1>
          <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.875rem' }}>
            Corrective maintenance tickets, SLA timers, field dispatch &amp; fault resolution
          </p>
        </div>

        <button className="btn btn-primary" onClick={() => setShowCreate(true)}>
          <Plus size={16} /> Log Fault / Work Order
        </button>
      </div>

      {/* Filters */}
      <div className="card" style={{ padding: '1rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: '200px', position: 'relative' }}>
          <Search size={16} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            type="text"
            className="form-control"
            style={{ paddingLeft: '2.2rem' }}
            placeholder="Search WO #, title, fault..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <select className="form-control" style={{ width: 'auto', minWidth: '170px' }} value={plantFilter} onChange={e => setPlantFilter(e.target.value)}>
          <option value="">All Plants</option>
          {plants.map(p => <option key={p.id} value={p.id}>{p.plant_code} – {p.name}</option>)}
        </select>
        <select className="form-control" style={{ width: 'auto', minWidth: '140px' }} value={severityFilter} onChange={e => setSeverityFilter(e.target.value)}>
          <option value="">All Severities</option>
          {Object.entries(SEVERITY_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <select className="form-control" style={{ width: 'auto', minWidth: '150px' }} value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
          <option value="active">Active (Open–Hold)</option>
          <option value="">All Statuses</option>
          {Object.entries(WO_STATUS_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
      </div>

      {/* Work Orders Table */}
      <div className="card" style={{ padding: '1rem' }}>
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>WO #</th>
                <th>Severity</th>
                <th>Title &amp; Plant</th>
                <th>Asset</th>
                <th>Status</th>
                <th>SLA Status</th>
                <th>Assigned To</th>
                <th>Reported</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>Loading work orders...</td></tr>
              ) : workOrders.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-muted)' }}>
                    <Wrench size={30} color={OM_PRIMARY} style={{ margin: '0 auto 0.5rem' }} />
                    <div>No work orders found for the selected filters.</div>
                  </td>
                </tr>
              ) : workOrders.map(wo => {
                const sev = SEVERITY_META[wo.severity] || SEVERITY_META.P3;
                const st = WO_STATUS_META[wo.status] || WO_STATUS_META.open;
                const breached = wo.is_sla_response_overdue || wo.is_sla_resolution_overdue;
                return (
                  <tr key={wo.id} style={{ cursor: 'pointer' }} onClick={() => navigate(`/solar/om/admin/work-orders/${wo.id}`)}>
                    <td>
                      <div style={{ fontWeight: 700, color: OM_PRIMARY }}>{wo.wo_number}</div>
                      {wo.photos_count > 0 && (
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                          <Camera size={11} /> {wo.photos_count}
                        </span>
                      )}
                    </td>
                    <td>
                      <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '0.18rem 0.55rem', borderRadius: 999, background: sev.bg, color: sev.color, border: `1px solid ${sev.border}` }}>
                        {wo.severity}
                      </span>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{wo.title}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {wo.plant?.name} {wo.affected_capacity_kwp > 0 ? `· ${wo.affected_capacity_kwp} kWp affected` : ''}
                      </div>
                    </td>
                    <td>{wo.asset ? `${wo.asset.asset_code}` : '—'}</td>
                    <td>
                      <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '0.18rem 0.55rem', borderRadius: 999, background: st.bg, color: st.color }}>
                        {st.label}
                      </span>
                    </td>
                    <td>
                      {wo.is_excluded_from_sla ? (
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Excluded (Grid/FM)</span>
                      ) : breached ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.72rem', fontWeight: 700, color: '#dc2626' }}>
                          <AlertTriangle size={13} /> Breached
                        </span>
                      ) : (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.72rem', fontWeight: 600, color: '#059669' }}>
                          <CheckCircle2 size={13} /> On Track
                        </span>
                      )}
                    </td>
                    <td>
                      {wo.assigned_technician_link ? (
                        <div>
                          <div style={{ fontWeight: 500, fontSize: '0.82rem' }}>{wo.assigned_technician_link.name}</div>
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                            {wo.assigned_technician_link.assignee_type === 'sub_contractor' ? 'Sub-Contractor' : 'In-House'}
                          </div>
                        </div>
                      ) : (
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Unassigned</span>
                      )}
                    </td>
                    <td style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {new Date(wo.reported_at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Work Order Modal */}
      {showCreate && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card" style={{ width: '100%', maxWidth: '640px', maxHeight: '90vh', overflowY: 'auto', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0 }}>Create Corrective Work Order</h3>
              <button className="icon-btn" onClick={() => setShowCreate(false)}><X size={20} /></button>
            </div>
            <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">Plant *</label>
                  <select className="form-control" required value={form.om_plant_id} onChange={e => setForm({ ...form, om_plant_id: e.target.value, om_asset_id: '' })}>
                    <option value="">-- Select Plant --</option>
                    {plants.map(p => <option key={p.id} value={p.id}>{p.plant_code} – {p.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label">Affected Asset (Optional)</label>
                  <select className="form-control" value={form.om_asset_id} onChange={e => setForm({ ...form, om_asset_id: e.target.value })}>
                    <option value="">Whole Plant / General</option>
                    {assets.map(a => <option key={a.id} value={a.id}>{a.asset_code} – {a.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label">Severity &amp; SLA *</label>
                  <select className="form-control" value={form.severity} onChange={e => setForm({ ...form, severity: e.target.value, requires_loto: ['P1', 'P2'].includes(e.target.value) })}>
                    {Object.entries(SEVERITY_META).map(([k, v]) => (
                      <option key={k} value={k}>{v.label} ({v.sla})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="form-label">Fault Category</label>
                  <select className="form-control" value={form.fault_category} onChange={e => setForm({ ...form, fault_category: e.target.value })}>
                    {FAULT_CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label">Affected Capacity (kWp)</label>
                  <input type="number" step="0.01" className="form-control" placeholder="e.g. 250 for 1 inverter"
                    value={form.affected_capacity_kwp} onChange={e => setForm({ ...form, affected_capacity_kwp: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">Assign Technician / Sub-Contractor</label>
                  <select className="form-control" value={form.assigned_technician_link_id} onChange={e => setForm({ ...form, assigned_technician_link_id: e.target.value })}>
                    <option value="">Unassigned (Open)</option>
                    {techLinks.filter(t => t.is_active).map(t => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.assignee_type === 'sub_contractor' ? 'Sub-Contractor' : 'In-House'})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="form-label">Fault Title *</label>
                <input type="text" className="form-control" required placeholder="e.g. Sungrow INV-04 DC Isolation Fault"
                  value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
              </div>

              <div>
                <label className="form-label">Description / Error Codes</label>
                <textarea className="form-control" rows={3} placeholder="Details, inverter alarm code, observations..."
                  value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
              </div>

              <div style={{ display: 'flex', gap: '1.5rem', fontSize: '0.85rem', flexWrap: 'wrap' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={form.requires_loto} onChange={e => setForm({ ...form, requires_loto: e.target.checked })} />
                  Requires LOTO / Electrical Permit
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={form.is_grid_outage} onChange={e => setForm({ ...form, is_grid_outage: e.target.checked })} />
                  Grid Outage (Exclude from Contractual SLA)
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowCreate(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Creating...' : 'Create Work Order'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default OmWorkOrders;
