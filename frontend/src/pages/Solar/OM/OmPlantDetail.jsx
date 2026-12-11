import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Zap, MapPin, Sun, Cpu, Wrench, FileCheck2,
  CheckCircle2, Circle, Upload, Trash2, ExternalLink, Plus
} from 'lucide-react';
import api from '../../../services/api';
import toast from 'react-hot-toast';
import {
  OM_PRIMARY, PLANT_STATUS_META, SEVERITY_META, WO_STATUS_META,
  ASSET_STATUS_META, formatCapacity
} from './omConstants';

const OmPlantDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [plant, setPlant] = useState(null);
  const [assets, setAssets] = useState([]);
  const [workOrders, setWorkOrders] = useState([]);
  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [uploadingDocId, setUploadingDocId] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, aRes, wRes] = await Promise.all([
        api.get(`/solar/om/plants/${id}`),
        api.get('/solar/om/assets', { params: { om_plant_id: id } }),
        api.get('/solar/om/work-orders', { params: { om_plant_id: id } }),
      ]);
      setPlant(pRes.data);
      setAssets(aRes.data || []);
      setWorkOrders(wRes.data || []);
    } catch {
      toast.error('Failed to load plant details');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleToggleVerify = async (doc) => {
    try {
      await api.patch(`/solar/om/documents/${doc.id}/verify`);
      loadData();
    } catch {
      toast.error('Failed to update verification');
    }
  };

  const handleUploadDocFile = async (doc, file) => {
    if (!file) return;
    setUploadingDocId(doc.id);
    try {
      const fd = new FormData();
      fd.append('document_id', doc.id);
      fd.append('title', doc.title);
      fd.append('category', doc.category);
      fd.append('file', file);
      await api.post(`/solar/om/plants/${id}/documents`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('Document uploaded & verified');
      loadData();
    } catch {
      toast.error('Upload failed');
    } finally {
      setUploadingDocId(null);
    }
  };

  const handleDeleteDoc = async (docId) => {
    if (!window.confirm('Delete this document?')) return;
    try {
      await api.delete(`/solar/om/documents/${docId}`);
      toast.success('Document deleted');
      loadData();
    } catch {
      toast.error('Delete failed');
    }
  };

  if (loading) return <div className="card" style={{ padding: '3rem', textAlign: 'center' }}>Loading plant profile...</div>;
  if (!plant) return <div className="card" style={{ padding: '3rem', textAlign: 'center' }}>Plant not found.</div>;

  const st = PLANT_STATUS_META[plant.status] || PLANT_STATUS_META.in_om;
  const docs = plant.documents || [];
  const verifiedCount = docs.filter(d => d.is_verified).length;
  const checklistPct = docs.length ? Math.round((verifiedCount / docs.length) * 100) : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Top Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <button className="btn btn-ghost" onClick={() => navigate('/solar/om/admin/plants')}>
            <ArrowLeft size={18} />
          </button>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: OM_PRIMARY }}>{plant.plant_code}</span>
              <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '0.15rem 0.55rem', borderRadius: '999px', background: st.bg, color: st.color }}>
                {st.label}
              </span>
              <span style={{ fontSize: '0.7rem', fontWeight: 600, padding: '0.15rem 0.55rem', borderRadius: '999px', background: '#ede9fe', color: '#6d28d9' }}>
                {plant.ownership_type === 'third_party' ? 'Third-Party O&M' : 'Built by Us'}
              </span>
            </div>
            <h1 style={{ fontSize: '1.5rem', margin: '0.2rem 0 0' }}>{plant.name}</h1>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <button className="btn btn-outline" onClick={() => navigate(`/solar/om/admin/assets?plant=${plant.id}`)}>
            <Cpu size={15} /> Manage Assets
          </button>
          <button className="btn btn-primary" onClick={() => navigate(`/solar/om/admin/work-orders?plant=${plant.id}&new=1`)}>
            <Plus size={15} /> Log Work Order
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '0.5rem', borderBottom: '1px solid var(--surface-2)', overflowX: 'auto' }}>
        {[
          { id: 'overview', label: 'Overview' },
          { id: 'assets', label: `Assets (${assets.length})` },
          { id: 'work_orders', label: `Work Orders (${workOrders.length})` },
          { id: 'documents', label: `Handover Docs (${verifiedCount}/${docs.length})` },
        ].map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            style={{
              padding: '0.65rem 1.1rem',
              background: 'transparent',
              border: 'none',
              borderBottom: tab === t.id ? `3px solid ${OM_PRIMARY}` : '3px solid transparent',
              color: tab === t.id ? OM_PRIMARY : 'var(--text-muted)',
              fontWeight: tab === t.id ? 700 : 500,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === 'overview' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.25rem' }}>
          <div className="card" style={{ padding: '1.25rem' }}>
            <h3 style={{ fontSize: '1rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Zap size={17} color={OM_PRIMARY} /> Technical Profile
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', fontSize: '0.85rem' }}>
              <div><span style={{ color: 'var(--text-muted)' }}>DC Capacity</span><div style={{ fontWeight: 600 }}>{formatCapacity(plant.dc_capacity_kwp)}</div></div>
              <div><span style={{ color: 'var(--text-muted)' }}>AC Capacity</span><div style={{ fontWeight: 600 }}>{Number(plant.ac_capacity_kw || 0).toLocaleString()} kW</div></div>
              <div><span style={{ color: 'var(--text-muted)' }}>Grid Utility</span><div style={{ fontWeight: 600 }}>{plant.grid_utility || '—'} ({plant.grid_connection_type || '—'})</div></div>
              <div><span style={{ color: 'var(--text-muted)' }}>Tariff</span><div style={{ fontWeight: 600 }}>LKR {plant.tariff_lkr_per_kwh || 0} / kWh</div></div>
              <div><span style={{ color: 'var(--text-muted)' }}>COD Date</span><div style={{ fontWeight: 600 }}>{plant.cod_date || '—'}</div></div>
              <div><span style={{ color: 'var(--text-muted)' }}>Design PR</span><div style={{ fontWeight: 600 }}>{plant.design_pr || 80}%</div></div>
              <div><span style={{ color: 'var(--text-muted)' }}>District</span><div style={{ fontWeight: 600 }}>{plant.district || '—'}</div></div>
              <div><span style={{ color: 'var(--text-muted)' }}>GPS</span><div style={{ fontWeight: 600 }}>{plant.latitude && plant.longitude ? `${plant.latitude}, ${plant.longitude}` : 'Not set'}</div></div>
            </div>
          </div>

          <div className="card" style={{ padding: '1.25rem' }}>
            <h3 style={{ fontSize: '1rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Sun size={17} color="#f59e0b" /> Monitoring & Weather Setup
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', fontSize: '0.85rem' }}>
              <div><span style={{ color: 'var(--text-muted)' }}>Inverter Brand</span><div style={{ fontWeight: 600 }}>{plant.inverter_brand || '—'}</div></div>
              <div><span style={{ color: 'var(--text-muted)' }}>Monitoring Portal</span><div style={{ fontWeight: 600 }}>{plant.monitoring_portal_type || 'Manual'}</div></div>
              <div><span style={{ color: 'var(--text-muted)' }}>Weather Station</span><div style={{ fontWeight: 600 }}>{plant.has_weather_station ? 'Installed' : 'None'}</div></div>
              <div><span style={{ color: 'var(--text-muted)' }}>Pyranometer</span><div style={{ fontWeight: 600 }}>{plant.has_pyranometer ? 'Installed' : 'None'}</div></div>
              <div><span style={{ color: 'var(--text-muted)' }}>Irradiance Source</span><div style={{ fontWeight: 600, textTransform: 'capitalize' }}>{plant.irradiance_source}</div></div>
              <div><span style={{ color: 'var(--text-muted)' }}>Client / Owner</span><div style={{ fontWeight: 600 }}>{plant.client_name || '—'}</div></div>
            </div>
            {plant.monitoring_portal_url && (
              <a href={plant.monitoring_portal_url} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', marginTop: '1rem', fontSize: '0.82rem' }}>
                Open Vendor Monitoring Portal <ExternalLink size={14} />
              </a>
            )}
          </div>

          <div className="card" style={{ padding: '1.25rem' }}>
            <h3 style={{ fontSize: '1rem', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <FileCheck2 size={17} color="#10b981" /> IEC 62446-1 Handover Readiness
            </h3>
            <div style={{ fontSize: '1.75rem', fontWeight: 700, color: OM_PRIMARY }}>{checklistPct}%</div>
            <div style={{ height: 8, background: 'var(--surface-2)', borderRadius: 999, overflow: 'hidden', margin: '0.5rem 0 0.75rem' }}>
              <div style={{ width: `${checklistPct}%`, height: '100%', background: OM_PRIMARY }} />
            </div>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              {verifiedCount} of {docs.length} commissioning & handover documents verified.
            </div>
            <button className="btn btn-outline" style={{ marginTop: '0.85rem', fontSize: '0.8rem' }} onClick={() => setTab('documents')}>
              Open Handover Checklist
            </button>
          </div>
        </div>
      )}

      {tab === 'assets' && (
        <div className="card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 style={{ margin: 0, fontSize: '1rem' }}>Plant Equipment Hierarchy</h3>
            <button className="btn btn-primary" style={{ fontSize: '0.8rem' }} onClick={() => navigate(`/solar/om/admin/assets?plant=${plant.id}`)}>
              Add / Bulk Import Assets
            </button>
          </div>
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Name</th>
                  <th>Type</th>
                  <th>Parent</th>
                  <th>Make / Model</th>
                  <th>Serial</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {assets.length === 0 ? (
                  <tr><td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>No assets registered for this plant yet.</td></tr>
                ) : assets.map(a => {
                  const ast = ASSET_STATUS_META[a.status] || ASSET_STATUS_META.operational;
                  return (
                    <tr key={a.id}>
                      <td style={{ fontWeight: 600 }}>{a.asset_code}</td>
                      <td>{a.name}</td>
                      <td style={{ textTransform: 'capitalize' }}>{a.asset_type.replace('_', ' ')}</td>
                      <td>{a.parent?.asset_code || '—'}</td>
                      <td>{[a.make, a.model].filter(Boolean).join(' ') || '—'}</td>
                      <td>{a.serial_number || '—'}</td>
                      <td>
                        <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '0.15rem 0.5rem', borderRadius: 999, background: ast.bg, color: ast.color }}>
                          {ast.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'work_orders' && (
        <div className="card" style={{ padding: '1.25rem' }}>
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>WO #</th>
                  <th>Severity</th>
                  <th>Title</th>
                  <th>Asset</th>
                  <th>Status</th>
                  <th>Assigned To</th>
                  <th>Reported</th>
                </tr>
              </thead>
              <tbody>
                {workOrders.length === 0 ? (
                  <tr><td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>No work orders for this plant yet.</td></tr>
                ) : workOrders.map(wo => {
                  const sev = SEVERITY_META[wo.severity] || SEVERITY_META.P3;
                  const wst = WO_STATUS_META[wo.status] || WO_STATUS_META.open;
                  return (
                    <tr key={wo.id} style={{ cursor: 'pointer' }} onClick={() => navigate(`/solar/om/admin/work-orders/${wo.id}`)}>
                      <td style={{ fontWeight: 600 }}>{wo.wo_number}</td>
                      <td>
                        <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '0.15rem 0.5rem', borderRadius: 999, background: sev.bg, color: sev.color }}>
                          {wo.severity}
                        </span>
                      </td>
                      <td>{wo.title}</td>
                      <td>{wo.asset?.asset_code || '—'}</td>
                      <td>
                        <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '0.15rem 0.5rem', borderRadius: 999, background: wst.bg, color: wst.color }}>
                          {wst.label}
                        </span>
                      </td>
                      <td>{wo.assigned_technician_link?.name || 'Unassigned'}</td>
                      <td>{new Date(wo.reported_at).toLocaleDateString()}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'documents' && (
        <div className="card" style={{ padding: '1.25rem' }}>
          <h3 style={{ fontSize: '1rem', marginBottom: '1rem' }}>IEC 62446-1 Commissioning & Handover Checklist</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            {docs.map(doc => (
              <div key={doc.id} style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem',
                padding: '0.85rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--surface-2)',
                background: doc.is_verified ? '#f5f3ff' : 'var(--white)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flex: 1, minWidth: '240px' }}>
                  <button
                    onClick={() => handleToggleVerify(doc)}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex' }}
                    title="Toggle verified"
                  >
                    {doc.is_verified ? <CheckCircle2 size={20} color={OM_PRIMARY} /> : <Circle size={20} color="#9ca3af" />}
                  </button>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.875rem' }}>{doc.title}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      {doc.file_name ? `Attached: ${doc.file_name}` : 'No file uploaded yet'}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  {doc.file_url && (
                    <a href={doc.file_url} target="_blank" rel="noreferrer" className="btn btn-outline" style={{ fontSize: '0.75rem', padding: '0.35rem 0.65rem' }}>
                      View File
                    </a>
                  )}
                  <label className="btn btn-outline" style={{ fontSize: '0.75rem', padding: '0.35rem 0.65rem', cursor: 'pointer', margin: 0 }}>
                    <Upload size={14} /> {uploadingDocId === doc.id ? 'Uploading...' : 'Upload'}
                    <input
                      type="file"
                      style={{ display: 'none' }}
                      onChange={e => handleUploadDocFile(doc, e.target.files?.[0])}
                    />
                  </label>
                  {!doc.checklist_key && (
                    <button className="icon-btn delete" onClick={() => handleDeleteDoc(doc.id)}><Trash2 size={15} /></button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default OmPlantDetail;
