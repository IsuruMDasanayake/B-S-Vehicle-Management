import { useState, useEffect, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  Cpu, Plus, Upload, Download, Search, QrCode, Edit2, Trash2, X, Wrench
} from 'lucide-react';
import api from '../../../services/api';
import toast from 'react-hot-toast';
import { OM_PRIMARY, ASSET_TYPES, ASSET_STATUS_META } from './omConstants';

const EMPTY_ASSET = {
  om_plant_id: '',
  parent_id: '',
  asset_code: '',
  name: '',
  asset_type: 'inverter',
  make: '',
  model: '',
  serial_number: '',
  rated_capacity_kw: '',
  install_date: '',
  warranty_start_date: '',
  warranty_end_date: '',
  supplier: '',
  status: 'operational',
  notes: '',
};

const OmAssets = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [plants, setPlants] = useState([]);
  const [assets, setAssets] = useState([]);
  const [loading, setLoading] = useState(true);

  const [plantFilter, setPlantFilter] = useState(searchParams.get('plant') || '');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  // Create/Edit Modal
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_ASSET);
  const [saving, setSaving] = useState(false);

  // Bulk Import Modal
  const [showImportModal, setShowImportModal] = useState(false);
  const [importPlantId, setImportPlantId] = useState(searchParams.get('plant') || '');
  const [importFile, setImportFile] = useState(null);
  const [importing, setImporting] = useState(false);

  // QR Modal
  const [qrAsset, setQrAsset] = useState(null);

  const fetchPlants = useCallback(async () => {
    try {
      const res = await api.get('/solar/om/plants');
      setPlants(res.data || []);
    } catch {
      // silent
    }
  }, []);

  const fetchAssets = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (plantFilter) params.om_plant_id = plantFilter;
      if (typeFilter) params.asset_type = typeFilter;
      if (statusFilter) params.status = statusFilter;
      if (search) params.search = search;
      const res = await api.get('/solar/om/assets', { params });
      setAssets(res.data || []);
    } catch {
      toast.error('Failed to load assets');
    } finally {
      setLoading(false);
    }
  }, [plantFilter, typeFilter, statusFilter, search]);

  useEffect(() => {
    fetchPlants();
  }, [fetchPlants]);

  useEffect(() => {
    fetchAssets();
  }, [fetchAssets]);

  const openCreate = () => {
    setEditingId(null);
    setForm({ ...EMPTY_ASSET, om_plant_id: plantFilter || (plants[0]?.id ? String(plants[0].id) : '') });
    setShowModal(true);
  };

  const openEdit = (asset) => {
    setEditingId(asset.id);
    setForm({
      om_plant_id: String(asset.om_plant_id),
      parent_id: asset.parent_id ? String(asset.parent_id) : '',
      asset_code: asset.asset_code || '',
      name: asset.name || '',
      asset_type: asset.asset_type || 'inverter',
      make: asset.make || '',
      model: asset.model || '',
      serial_number: asset.serial_number || '',
      rated_capacity_kw: asset.rated_capacity_kw ?? '',
      install_date: asset.install_date || '',
      warranty_start_date: asset.warranty_start_date || '',
      warranty_end_date: asset.warranty_end_date || '',
      supplier: asset.supplier || '',
      status: asset.status || 'operational',
      notes: asset.notes || '',
    });
    setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { ...form };
      ['parent_id', 'rated_capacity_kw', 'install_date', 'warranty_start_date', 'warranty_end_date'].forEach(k => {
        if (payload[k] === '') payload[k] = null;
      });
      if (editingId) {
        await api.put(`/solar/om/assets/${editingId}`, payload);
        toast.success('Asset updated');
      } else {
        await api.post('/solar/om/assets', payload);
        toast.success('Asset added');
      }
      setShowModal(false);
      fetchAssets();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save asset');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this asset?')) return;
    try {
      await api.delete(`/solar/om/assets/${id}`);
      toast.success('Asset deleted');
      fetchAssets();
    } catch {
      toast.error('Failed to delete asset');
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      const res = await api.get('/solar/om/assets/import-template', { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'om_assets_import_template.csv';
      a.click();
      window.URL.revokeObjectURL(url);
    } catch {
      toast.error('Failed to download template');
    }
  };

  const handleBulkImport = async (e) => {
    e.preventDefault();
    if (!importPlantId || !importFile) {
      toast.error('Please select a plant and upload a CSV/Excel file');
      return;
    }
    setImporting(true);
    try {
      const fd = new FormData();
      fd.append('om_plant_id', importPlantId);
      fd.append('file', importFile);
      const res = await api.post('/solar/om/assets/bulk-import', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success(res.data?.message || 'Assets imported');
      setShowImportModal(false);
      setImportFile(null);
      fetchAssets();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Bulk import failed');
    } finally {
      setImporting(false);
    }
  };

  const parentCandidates = assets.filter(
    a => String(a.om_plant_id) === String(form.om_plant_id) && a.id !== editingId
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Header */}
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.6rem', marginBottom: '0.2rem' }}>Asset Register</h1>
          <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.875rem' }}>
            Utility-scale equipment hierarchy: Block → Inverter → Combiner → String &amp; Balance of Plant (BOP)
          </p>
        </div>

        <div className="header-controls" style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <button className="btn btn-outline" onClick={handleDownloadTemplate}>
            <Download size={15} /> CSV Template
          </button>
          <button className="btn btn-outline" onClick={() => { setImportPlantId(plantFilter || (plants[0]?.id ? String(plants[0].id) : '')); setShowImportModal(true); }}>
            <Upload size={15} /> Bulk Import
          </button>
          <button className="btn btn-primary" onClick={openCreate}>
            <Plus size={16} /> Add Asset
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="card" style={{ padding: '1rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: '200px', position: 'relative' }}>
          <Search size={16} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            type="text"
            className="form-control"
            style={{ paddingLeft: '2.2rem' }}
            placeholder="Search code, name, serial, make, model..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <select className="form-control" style={{ width: 'auto', minWidth: '170px' }} value={plantFilter} onChange={e => setPlantFilter(e.target.value)}>
          <option value="">All Plants</option>
          {plants.map(p => <option key={p.id} value={p.id}>{p.plant_code} – {p.name}</option>)}
        </select>
        <select className="form-control" style={{ width: 'auto', minWidth: '160px' }} value={typeFilter} onChange={e => setTypeFilter(e.target.value)}>
          <option value="">All Types</option>
          {ASSET_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
        <select className="form-control" style={{ width: 'auto', minWidth: '140px' }} value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
          <option value="">All Status</option>
          {Object.entries(ASSET_STATUS_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
      </div>

      {/* Assets Table */}
      <div className="card" style={{ padding: '1rem' }}>
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Asset Name</th>
                <th>Plant</th>
                <th>Type / Parent</th>
                <th>Make / Model / Serial</th>
                <th>Capacity</th>
                <th>Warranty End</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={9} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>Loading assets...</td></tr>
              ) : assets.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-muted)' }}>
                    <Cpu size={32} color={OM_PRIMARY} style={{ margin: '0 auto 0.5rem' }} />
                    <div>No assets registered matching your filters.</div>
                  </td>
                </tr>
              ) : assets.map(a => {
                const st = ASSET_STATUS_META[a.status] || ASSET_STATUS_META.operational;
                return (
                  <tr key={a.id}>
                    <td style={{ fontWeight: 700, color: OM_PRIMARY }}>{a.asset_code}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{a.name}</div>
                      {a.open_work_orders_count > 0 && (
                        <span style={{ fontSize: '0.7rem', color: '#dc2626', fontWeight: 600 }}>
                          {a.open_work_orders_count} open WO
                        </span>
                      )}
                    </td>
                    <td>{a.plant?.plant_code}</td>
                    <td>
                      <div style={{ textTransform: 'capitalize', fontWeight: 500 }}>{a.asset_type.replace('_', ' ')}</div>
                      {a.parent && <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>↳ {a.parent.asset_code}</div>}
                    </td>
                    <td>
                      <div>{[a.make, a.model].filter(Boolean).join(' ') || '—'}</div>
                      {a.serial_number && <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>S/N: {a.serial_number}</div>}
                    </td>
                    <td>{a.rated_capacity_kw ? `${a.rated_capacity_kw} kW` : '—'}</td>
                    <td>{a.warranty_end_date || '—'}</td>
                    <td>
                      <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '0.18rem 0.55rem', borderRadius: 999, background: st.bg, color: st.color }}>
                        {st.label}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.25rem' }}>
                        <button className="icon-btn" title="QR Label" onClick={() => setQrAsset(a)}><QrCode size={16} color={OM_PRIMARY} /></button>
                        <button className="icon-btn" title="Log Fault WO" onClick={() => navigate(`/solar/om/admin/work-orders?plant=${a.om_plant_id}&asset=${a.id}&new=1`)}><Wrench size={15} /></button>
                        <button className="icon-btn edit" title="Edit" onClick={() => openEdit(a)}><Edit2 size={15} /></button>
                        <button className="icon-btn delete" title="Delete" onClick={() => handleDelete(a.id)}><Trash2 size={15} /></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Asset Modal */}
      {showModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card" style={{ width: '100%', maxWidth: '680px', maxHeight: '90vh', overflowY: 'auto', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0 }}>{editingId ? 'Edit Asset' : 'Add Equipment Asset'}</h3>
              <button className="icon-btn" onClick={() => setShowModal(false)}><X size={20} /></button>
            </div>
            <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">Plant *</label>
                  <select className="form-control" required disabled={Boolean(editingId)} value={form.om_plant_id} onChange={e => setForm({ ...form, om_plant_id: e.target.value, parent_id: '' })}>
                    <option value="">-- Select Plant --</option>
                    {plants.map(p => <option key={p.id} value={p.id}>{p.plant_code} – {p.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label">Parent Asset (Hierarchy)</label>
                  <select className="form-control" value={form.parent_id} onChange={e => setForm({ ...form, parent_id: e.target.value })}>
                    <option value="">None (Top-level)</option>
                    {parentCandidates.map(a => <option key={a.id} value={a.id}>{a.asset_code} – {a.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label">Asset Code *</label>
                  <input type="text" className="form-control" required placeholder="e.g. INV-01" value={form.asset_code} onChange={e => setForm({ ...form, asset_code: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">Asset Name *</label>
                  <input type="text" className="form-control" required placeholder="e.g. Inverter 01 (Block A)" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">Asset Type *</label>
                  <select className="form-control" value={form.asset_type} onChange={e => setForm({ ...form, asset_type: e.target.value })}>
                    {ASSET_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label">Status</label>
                  <select className="form-control" value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}>
                    {Object.entries(ASSET_STATUS_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label">Make / Brand</label>
                  <input type="text" className="form-control" placeholder="Sungrow, LONGi, ABB..." value={form.make} onChange={e => setForm({ ...form, make: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">Model</label>
                  <input type="text" className="form-control" placeholder="SG250HX" value={form.model} onChange={e => setForm({ ...form, model: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">Serial Number</label>
                  <input type="text" className="form-control" value={form.serial_number} onChange={e => setForm({ ...form, serial_number: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">Rated Capacity (kW / kWp)</label>
                  <input type="number" step="0.01" className="form-control" value={form.rated_capacity_kw} onChange={e => setForm({ ...form, rated_capacity_kw: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">Warranty Start</label>
                  <input type="date" className="form-control" value={form.warranty_start_date} onChange={e => setForm({ ...form, warranty_start_date: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">Warranty End</label>
                  <input type="date" className="form-control" value={form.warranty_end_date} onChange={e => setForm({ ...form, warranty_end_date: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="form-label">Notes</label>
                <textarea className="form-control" rows={2} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save Asset'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Import Modal */}
      {showImportModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card" style={{ width: '100%', maxWidth: '480px', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0 }}>Bulk Import Assets (Excel / CSV)</h3>
              <button className="icon-btn" onClick={() => setShowImportModal(false)}><X size={20} /></button>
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
                <label className="form-label">Upload File (.csv, .xlsx, .xls) *</label>
                <input type="file" accept=".csv,.xlsx,.xls" className="form-control" required onChange={e => setImportFile(e.target.files?.[0] || null)} />
                <small style={{ color: 'var(--text-muted)' }}>
                  Supports parent_code linking (e.g. Strings linked to Inverters, Inverters linked to Blocks).
                </small>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowImportModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={importing}>{importing ? 'Importing...' : 'Run Import'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QR Code Label Modal */}
      {qrAsset && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card" style={{ width: '100%', maxWidth: '360px', padding: '1.5rem', textAlign: 'center' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0, fontSize: '1rem' }}>Asset QR Tag</h3>
              <button className="icon-btn" onClick={() => setQrAsset(null)}><X size={18} /></button>
            </div>
            <img
              src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(qrAsset.qr_token)}`}
              alt="Asset QR"
              style={{ width: 180, height: 180, margin: '0 auto 1rem', border: '1px solid var(--surface-2)', borderRadius: 8, padding: 8 }}
            />
            <div style={{ fontWeight: 700, fontSize: '1.1rem', color: OM_PRIMARY }}>{qrAsset.asset_code}</div>
            <div style={{ fontWeight: 600, marginBottom: '0.25rem' }}>{qrAsset.name}</div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
              {qrAsset.plant?.name} · S/N: {qrAsset.serial_number || 'N/A'}<br />
              Token: {qrAsset.qr_token}
            </div>
            <button className="btn btn-primary" style={{ width: '100%' }} onClick={() => window.print()}>
              Print QR Label
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default OmAssets;
