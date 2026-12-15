import { useState, useEffect, useCallback } from 'react';
import { Package, Plus, ArrowDownUp, AlertTriangle, Trash2, X, Landmark } from 'lucide-react';
import api from '../../../services/api';
import toast from 'react-hot-toast';
import { OM_PRIMARY, formatCurrencyLkr } from './omConstants';

const CATEGORIES = [
  { value: 'fuse', label: 'DC / AC Fuses' },
  { value: 'mc4_connector', label: 'MC4 Connectors' },
  { value: 'spd', label: 'Surge Protection (SPD)' },
  { value: 'inverter_part', label: 'Inverter Boards / Fans' },
  { value: 'module', label: 'Spare PV Modules' },
  { value: 'cable', label: 'DC / AC Cables' },
  { value: 'breaker_switchgear', label: 'Breakers / Switchgear' },
  { value: 'sensor', label: 'Weather / Pyranometer Sensors' },
  { value: 'consumable', label: 'Consumables' },
  { value: 'other', label: 'Other' },
];

const OmSpares = () => {
  const [parts, setParts] = useState([]);
  const [movements, setMovements] = useState([]);
  const [summary, setSummary] = useState({});
  const [plants, setPlants] = useState([]);
  const [workOrders, setWorkOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('inventory'); // inventory | movements
  const [lowStockOnly, setLowStockOnly] = useState(false);

  // Add Spare Modal
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    part_code: '', name: '', category: 'fuse', om_plant_id: '', location: 'main_store',
    unit: 'pcs', stock_qty: 0, min_stock_qty: 5, unit_cost_lkr: 0, is_critical: false, supplier: '', part_number: '',
  });

  // Movement Modal
  const [mvPart, setMvPart] = useState(null);
  const [mvForm, setMvForm] = useState({ movement_type: 'out', quantity: 1, om_work_order_id: '', reference: '', notes: '' });

  // Raise Finance Cash Request Modal
  const [showFinance, setShowFinance] = useState(false);
  const [finForm, setFinForm] = useState({ om_plant_id: '', amount_requested: '', purpose: '', urgency: 'normal' });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, pRes, wRes] = await Promise.all([
        api.get('/solar/om/spares', { params: lowStockOnly ? { low_stock_only: 1 } : {} }),
        api.get('/solar/om/plants'),
        api.get('/solar/om/work-orders', { params: { status: 'active' } }),
      ]);
      setParts(sRes.data?.parts || []);
      setMovements(sRes.data?.recent_movements || []);
      setSummary(sRes.data?.summary || {});
      setPlants(pRes.data || []);
      setWorkOrders(wRes.data || []);
    } catch {
      toast.error('Failed to load spare parts');
    } finally {
      setLoading(false);
    }
  }, [lowStockOnly]);

  useEffect(() => { loadData(); }, [loadData]);

  const handleAddPart = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/solar/om/spares', {
        ...form,
        om_plant_id: form.om_plant_id || null,
      });
      toast.success('Spare part added to catalogue');
      setShowAdd(false);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to add spare part');
    } finally {
      setSaving(false);
    }
  };

  const handleMovement = async (e) => {
    e.preventDefault();
    if (!mvPart) return;
    setSaving(true);
    try {
      await api.post(`/solar/om/spares/${mvPart.id}/movements`, {
        ...mvForm,
        quantity: Number(mvForm.quantity),
        om_work_order_id: mvForm.om_work_order_id || null,
      });
      toast.success('Stock movement recorded');
      setMvPart(null);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Movement failed');
    } finally {
      setSaving(false);
    }
  };

  const handleFinanceRequest = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.post('/solar/om/spares/finance-request', {
        ...finForm,
        amount_requested: Number(finForm.amount_requested),
      });
      toast.success(`Solar Finance Cash Request ${res.data.request_no} submitted!`);
      setShowFinance(false);
      setFinForm({ om_plant_id: '', amount_requested: '', purpose: '', urgency: 'normal' });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to raise cash request');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this spare part?')) return;
    try {
      await api.delete(`/solar/om/spares/${id}`);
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
          <h1 style={{ fontSize: '1.6rem', marginBottom: '0.2rem' }}>Spare Parts &amp; Inventory</h1>
          <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.875rem' }}>
            Critical spares stock per store/plant, issue against Work Orders &amp; Solar Finance cash requests
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <button className="btn btn-outline" onClick={() => setShowFinance(true)}>
            <Landmark size={15} /> Raise Finance Cash Request
          </button>
          <button className="btn btn-primary" onClick={() => setShowAdd(true)}>
            <Plus size={16} /> Add Spare Part
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '1rem' }}>
        <div className="card" style={{ padding: '1.1rem', borderTop: `3px solid ${OM_PRIMARY}` }}>
          <div style={{ fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-muted)' }}>TOTAL SKUS</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>{summary.total_skus || 0}</div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{summary.critical_count || 0} critical spares</div>
        </div>
        <div className="card" style={{ padding: '1.1rem', borderTop: '3px solid #ef4444' }}>
          <div style={{ fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-muted)' }}>LOW STOCK ALERTS</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 700, color: (summary.low_stock_count || 0) > 0 ? '#dc2626' : '#059669' }}>
            {summary.low_stock_count || 0}
          </div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>At or below min level</div>
        </div>
        <div className="card" style={{ padding: '1.1rem', borderTop: '3px solid #10b981' }}>
          <div style={{ fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-muted)' }}>TOTAL STOCK VALUE</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>{formatCurrencyLkr(summary.total_value_lkr)}</div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Across stores &amp; vehicles</div>
        </div>
      </div>

      {/* Tabs + Filter */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button className={`btn ${tab === 'inventory' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setTab('inventory')}>
            <Package size={15} /> Stock Catalogue ({parts.length})
          </button>
          <button className={`btn ${tab === 'movements' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setTab('movements')}>
            <ArrowDownUp size={15} /> Movements ({movements.length})
          </button>
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.84rem', cursor: 'pointer' }}>
          <input type="checkbox" checked={lowStockOnly} onChange={e => setLowStockOnly(e.target.checked)} />
          Low Stock Only
        </label>
      </div>

      {tab === 'inventory' ? (
        <div className="card" style={{ padding: '1rem' }}>
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Part Name</th>
                  <th>Category / Store</th>
                  <th>Stock / Min</th>
                  <th>Unit Cost</th>
                  <th>Value</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={7} style={{ textAlign: 'center', padding: '2rem' }}>Loading...</td></tr>
                ) : parts.length === 0 ? (
                  <tr><td colSpan={7} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>No spare parts in catalogue yet.</td></tr>
                ) : parts.map(p => (
                  <tr key={p.id}>
                    <td style={{ fontWeight: 700, color: OM_PRIMARY }}>{p.part_code}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{p.name} {p.is_critical && <span style={{ fontSize: '0.65rem', background: '#fef2f2', color: '#dc2626', padding: '0.1rem 0.4rem', borderRadius: 999 }}>CRITICAL</span>}</div>
                      {p.part_number && <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>P/N: {p.part_number}</div>}
                    </td>
                    <td>
                      <div style={{ textTransform: 'capitalize' }}>{p.category.replace('_', ' ')}</div>
                      <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>{p.plant ? p.plant.plant_code : p.location.replace('_', ' ')}</div>
                    </td>
                    <td>
                      <span style={{ fontWeight: 700, color: p.is_low_stock ? '#dc2626' : '#059669' }}>
                        {p.stock_qty} {p.unit}
                      </span>
                      <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginLeft: 4 }}>(min {p.min_stock_qty})</span>
                      {p.is_low_stock && <AlertTriangle size={13} color="#dc2626" style={{ marginLeft: 4, verticalAlign: 'middle' }} />}
                    </td>
                    <td>LKR {Number(p.unit_cost_lkr).toLocaleString()}</td>
                    <td style={{ fontWeight: 600 }}>{formatCurrencyLkr(p.stock_value_lkr)}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.3rem' }}>
                        <button className="btn btn-outline" style={{ fontSize: '0.72rem', padding: '0.25rem 0.55rem' }} onClick={() => { setMvPart(p); setMvForm({ movement_type: 'out', quantity: 1, om_work_order_id: '', reference: '', notes: '' }); }}>
                          In / Issue
                        </button>
                        <button className="icon-btn delete" onClick={() => handleDelete(p.id)}><Trash2 size={15} /></button>
                      </div>
                    </td>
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
                  <th>Date</th>
                  <th>Part</th>
                  <th>Type</th>
                  <th>Qty</th>
                  <th>Work Order</th>
                  <th>Total Cost</th>
                  <th>By</th>
                </tr>
              </thead>
              <tbody>
                {movements.map(m => (
                  <tr key={m.id}>
                    <td>{new Date(m.created_at).toLocaleDateString()}</td>
                    <td style={{ fontWeight: 600 }}>{m.spare_part?.part_code} – {m.spare_part?.name}</td>
                    <td>
                      <span style={{
                        fontSize: '0.7rem', fontWeight: 700, padding: '0.15rem 0.5rem', borderRadius: 999, textTransform: 'uppercase',
                        background: m.movement_type === 'in' ? '#ecfdf5' : '#fef2f2',
                        color: m.movement_type === 'in' ? '#059669' : '#dc2626',
                      }}>{m.movement_type}</span>
                    </td>
                    <td>{m.quantity} {m.spare_part?.unit}</td>
                    <td>{m.work_order?.wo_number || m.reference || '—'}</td>
                    <td>{formatCurrencyLkr(m.total_cost_lkr)}</td>
                    <td>{m.creator?.name || 'System'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Spare Part Modal */}
      {showAdd && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card" style={{ width: '100%', maxWidth: '580px', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0 }}>Add Spare Part</h3>
              <button className="icon-btn" onClick={() => setShowAdd(false)}><X size={20} /></button>
            </div>
            <form onSubmit={handleAddPart} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '0.75rem' }}>
                <div><label className="form-label">Part Code *</label><input className="form-control" required placeholder="SP-FUSE-15A" value={form.part_code} onChange={e => setForm({ ...form, part_code: e.target.value })} /></div>
                <div><label className="form-label">Name *</label><input className="form-control" required placeholder="15A 1500V DC String Fuse" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">Category</label>
                  <select className="form-control" value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}>
                    {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label">Plant Store (optional)</label>
                  <select className="form-control" value={form.om_plant_id} onChange={e => setForm({ ...form, om_plant_id: e.target.value })}>
                    <option value="">Main Central Store</option>
                    {plants.map(p => <option key={p.id} value={p.id}>{p.plant_code} – {p.name}</option>)}
                  </select>
                </div>
                <div><label className="form-label">Opening Qty</label><input type="number" step="0.01" className="form-control" value={form.stock_qty} onChange={e => setForm({ ...form, stock_qty: Number(e.target.value) })} /></div>
                <div><label className="form-label">Min Stock Alert</label><input type="number" step="0.01" className="form-control" value={form.min_stock_qty} onChange={e => setForm({ ...form, min_stock_qty: Number(e.target.value) })} /></div>
                <div><label className="form-label">Unit Cost (LKR)</label><input type="number" step="0.01" className="form-control" value={form.unit_cost_lkr} onChange={e => setForm({ ...form, unit_cost_lkr: Number(e.target.value) })} /></div>
                <div><label className="form-label">Unit</label><input className="form-control" value={form.unit} onChange={e => setForm({ ...form, unit: e.target.value })} /></div>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem' }}>
                <input type="checkbox" checked={form.is_critical} onChange={e => setForm({ ...form, is_critical: e.target.checked })} />
                Critical Spare (keep on-site to minimize downtime)
              </label>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowAdd(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Add Spare Part'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock In / Issue to WO Modal */}
      {mvPart && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card" style={{ width: '100%', maxWidth: '460px', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0 }}>Stock Movement: {mvPart.part_code}</h3>
              <button className="icon-btn" onClick={() => setMvPart(null)}><X size={20} /></button>
            </div>
            <form onSubmit={handleMovement} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <select className="form-control" value={mvForm.movement_type} onChange={e => setMvForm({ ...mvForm, movement_type: e.target.value })}>
                <option value="out">Issue Out (Deduct Stock)</option>
                <option value="in">Stock In (Restock / Purchase)</option>
                <option value="adjustment">Set Exact Stock Count</option>
              </select>
              <input type="number" step="0.01" min="0.01" className="form-control" required placeholder={`Quantity (${mvPart.unit})`}
                value={mvForm.quantity} onChange={e => setMvForm({ ...mvForm, quantity: e.target.value })} />
              {mvForm.movement_type === 'out' && (
                <select className="form-control" value={mvForm.om_work_order_id} onChange={e => setMvForm({ ...mvForm, om_work_order_id: e.target.value })}>
                  <option value="">-- Link to Work Order (Optional) --</option>
                  {workOrders.map(w => <option key={w.id} value={w.id}>{w.wo_number} – {w.title}</option>)}
                </select>
              )}
              <input type="text" className="form-control" placeholder="Reference / PO # / Notes" value={mvForm.reference} onChange={e => setMvForm({ ...mvForm, reference: e.target.value })} />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setMvPart(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Confirm Movement'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Raise Solar Finance Cash Request Modal */}
      {showFinance && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card" style={{ width: '100%', maxWidth: '480px', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0 }}>Raise Solar Finance Cash Request</h3>
              <button className="icon-btn" onClick={() => setShowFinance(false)}><X size={20} /></button>
            </div>
            <form onSubmit={handleFinanceRequest} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <select className="form-control" required value={finForm.om_plant_id} onChange={e => setFinForm({ ...finForm, om_plant_id: e.target.value })}>
                <option value="">-- Select O&M Plant --</option>
                {plants.map(p => <option key={p.id} value={p.id}>{p.plant_code} – {p.name}</option>)}
              </select>
              <input type="number" step="0.01" className="form-control" required placeholder="Amount Requested (LKR)"
                value={finForm.amount_requested} onChange={e => setFinForm({ ...finForm, amount_requested: e.target.value })} />
              <select className="form-control" value={finForm.urgency} onChange={e => setFinForm({ ...finForm, urgency: e.target.value })}>
                <option value="normal">Normal Urgency</option>
                <option value="high">High Urgency</option>
                <option value="urgent">Urgent (Plant Downtime)</option>
              </select>
              <textarea className="form-control" rows={3} required placeholder="Purpose (e.g. Purchase 20x 15A DC fuses & Sungrow fan kit)..."
                value={finForm.purpose} onChange={e => setFinForm({ ...finForm, purpose: e.target.value })} />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowFinance(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Submitting...' : 'Submit to Solar Finance'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default OmSpares;
