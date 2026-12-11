import { useState, useEffect, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import {
  Wrench, MapPin, Camera, ShieldCheck, AlertTriangle, Plus, CheckCircle2, RefreshCw, X, Sun, ClipboardCheck
} from 'lucide-react';
import api from '../../../services/api';
import toast from 'react-hot-toast';
import { OM_PRIMARY, SEVERITY_META, WO_STATUS_META, FAULT_CATEGORIES } from './omConstants';

const OmTechnicianPortal = () => {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeWo, setActiveWo] = useState(null);
  const [busy, setBusy] = useState(false);

  // Action fields
  const [note, setNote] = useState('');
  const [rootCause, setRootCause] = useState('');
  const [resolutionSummary, setResolutionSummary] = useState('');
  const [lotoConfirmed, setLotoConfirmed] = useState(false);
  const [ppeConfirmed, setPpeConfirmed] = useState(false);
  const [photoStage, setPhotoStage] = useState('before');

  // Report Fault modal
  const [showReport, setShowReport] = useState(false);
  const [faultForm, setFaultForm] = useState({
    om_plant_id: '',
    om_asset_id: '',
    severity: 'P2',
    fault_category: 'inverter_trip',
    title: '',
    description: '',
    affected_capacity_kwp: '',
  });

  // Daily Generation modal
  const [showGen, setShowGen] = useState(false);
  const [genForm, setGenForm] = useState({
    om_plant_id: '',
    log_date: new Date().toISOString().slice(0, 10),
    exported_kwh: '',
    poa_irradiance_kwh_m2: '',
    grid_outage_hours: 0,
    plant_downtime_hours: 0,
    notes: '',
  });

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/solar/om-tech/${token}`);
      setData(res.data);
      if (res.data?.plants?.length > 0 && !faultForm.om_plant_id) {
        const firstPid = String(res.data.plants[0].id);
        setFaultForm(f => ({ ...f, om_plant_id: firstPid }));
        setGenForm(g => ({ ...g, om_plant_id: firstPid }));
      }
      if (activeWo) {
        const refreshed = (res.data.work_orders || []).find(w => w.id === activeWo.id);
        if (refreshed) setActiveWo(refreshed);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid or disabled technician link.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { loadOverview(); }, [loadOverview]);

  const getGpsCoords = () => new Promise((resolve) => {
    if (!navigator.geolocation) return resolve({});
    navigator.geolocation.getCurrentPosition(
      pos => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
      () => resolve({}),
      { timeout: 5000 }
    );
  });

  const openWo = (wo) => {
    setActiveWo(wo);
    setNote('');
    setRootCause(wo.root_cause || '');
    setResolutionSummary(wo.resolution_summary || '');
    setLotoConfirmed(Boolean(wo.loto_confirmed));
    setPpeConfirmed(Boolean(wo.ppe_confirmed));
  };

  const handleAction = async (action) => {
    if (!activeWo) return;
    setBusy(true);
    try {
      const gps = ['check_in', 'resolve'].includes(action) ? await getGpsCoords() : {};
      const res = await api.post(`/solar/om-tech/${token}/work-orders/${activeWo.id}/update`, {
        action,
        note: note || undefined,
        root_cause: rootCause || undefined,
        resolution_summary: resolutionSummary || undefined,
        loto_confirmed: lotoConfirmed,
        ppe_confirmed: ppeConfirmed,
        ...gps,
      });
      toast.success('Work order updated!');
      setActiveWo(res.data);
      setNote('');
      loadOverview();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Update failed');
    } finally {
      setBusy(false);
    }
  };

  const handleUploadPhotos = async (files) => {
    if (!activeWo || !files?.length) return;
    const fd = new FormData();
    fd.append('stage', photoStage);
    Array.from(files).forEach(f => fd.append('photos[]', f));
    setBusy(true);
    try {
      await api.post(`/solar/om-tech/${token}/work-orders/${activeWo.id}/photos`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('Photo(s) uploaded');
      loadOverview();
    } catch {
      toast.error('Upload failed');
    } finally {
      setBusy(false);
    }
  };

  const handleReportFault = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post(`/solar/om-tech/${token}/report-fault`, {
        ...faultForm,
        om_asset_id: faultForm.om_asset_id || null,
        affected_capacity_kwp: faultForm.affected_capacity_kwp ? Number(faultForm.affected_capacity_kwp) : 0,
      });
      toast.success('Fault reported and assigned!');
      setShowReport(false);
      setFaultForm(f => ({ ...f, title: '', description: '', affected_capacity_kwp: '' }));
      loadOverview();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to report fault');
    } finally {
      setBusy(false);
    }
  };

  const handleFieldChecklist = async (item, updates) => {
    try {
      await api.post(`/solar/om-tech/${token}/checklist/${item.id}`, {
        result: updates.result ?? item.result,
        measured_value: updates.measured_value !== undefined ? updates.measured_value : item.measured_value,
      });
      toast.success('Checklist updated');
      loadOverview();
    } catch {
      toast.error('Checklist update failed');
    }
  };

  const handleSubmitGeneration = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post(`/solar/om-tech/${token}/generation`, {
        ...genForm,
        exported_kwh: Number(genForm.exported_kwh),
        poa_irradiance_kwh_m2: genForm.poa_irradiance_kwh_m2 === '' ? null : Number(genForm.poa_irradiance_kwh_m2),
      });
      toast.success('Daily generation submitted!');
      setShowGen(false);
      setGenForm(g => ({ ...g, exported_kwh: '', poa_irradiance_kwh_m2: '', notes: '' }));
    } catch (err) {
      toast.error(err.response?.data?.message || 'Generation entry failed');
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data) {
    return <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Loading Field Portal...</div>;
  }

  if (error) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.5rem', background: 'var(--surface)' }}>
        <div className="card" style={{ maxWidth: 420, textAlign: 'center', padding: '2rem' }}>
          <AlertTriangle size={40} color="#dc2626" style={{ margin: '0 auto 0.75rem' }} />
          <h3>Access Unavailable</h3>
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>{error}</p>
        </div>
      </div>
    );
  }

  const tech = data.technician;
  const plants = data.plants || [];
  const assets = (data.assets || []).filter(a => String(a.om_plant_id) === String(faultForm.om_plant_id));
  const workOrders = data.work_orders || [];

  return (
    <div style={{
      minHeight: '100vh',
      background: 'var(--surface)',
      paddingBottom: '3rem',
      '--primary': OM_PRIMARY,
      '--primary-dark': '#5b21b6',
      '--primary-alpha': 'rgba(124, 58, 237, 0.1)',
    }}>
      {/* Top Mobile Header */}
      <header style={{
        background: '#1e1e1e', color: '#fff', padding: '1rem 1.25rem',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        position: 'sticky', top: 0, zIndex: 100, borderBottom: `3px solid ${OM_PRIMARY}`,
      }}>
        <div>
          <div style={{ fontSize: '0.7rem', color: '#a78bfa', fontWeight: 700, textTransform: 'uppercase' }}>
            Solar O&M Field Portal
          </div>
          <div style={{ fontWeight: 700, fontSize: '1.05rem' }}>{tech.name}</div>
        </div>
        <div style={{ display: 'flex', gap: '0.45rem' }}>
          <button className="btn btn-outline" style={{ padding: '0.4rem 0.65rem', fontSize: '0.76rem', color: '#fff', borderColor: '#a78bfa' }} onClick={() => setShowGen(true)}>
            <Sun size={14} /> Gen Log
          </button>
          <button className="btn btn-primary" style={{ padding: '0.4rem 0.65rem', fontSize: '0.76rem' }} onClick={() => setShowReport(true)}>
            <Plus size={14} /> Fault
          </button>
          <button className="icon-btn" style={{ color: '#fff' }} onClick={loadOverview}>
            <RefreshCw size={17} />
          </button>
        </div>
      </header>

      <div style={{ maxWidth: '720px', margin: '0 auto', padding: '1rem' }}>
        {/* Assigned Plants Pills */}
        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
          {plants.map(p => (
            <span key={p.id} style={{
              fontSize: '0.75rem', fontWeight: 600, padding: '0.25rem 0.65rem',
              borderRadius: 999, background: '#ede9fe', color: '#5b21b6',
            }}>
              {p.plant_code} · {p.name}
            </span>
          ))}
        </div>

        {/* Work Orders List */}
        <h3 style={{ fontSize: '1rem', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <Wrench size={17} color={OM_PRIMARY} /> My Assigned Work Orders ({workOrders.length})
        </h3>

        {workOrders.length === 0 ? (
          <div className="card" style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
            <CheckCircle2 size={32} color="#10b981" style={{ margin: '0 auto 0.5rem' }} />
            <div>No work orders assigned to you right now.</div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {workOrders.map(wo => {
              const sev = SEVERITY_META[wo.severity] || SEVERITY_META.P3;
              const st = WO_STATUS_META[wo.status] || WO_STATUS_META.open;
              return (
                <div
                  key={wo.id}
                  className="card"
                  onClick={() => openWo(wo)}
                  style={{ padding: '1rem', cursor: 'pointer', borderLeft: `4px solid ${sev.color}` }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                    <span style={{ fontWeight: 700, fontSize: '0.82rem', color: OM_PRIMARY }}>{wo.wo_number}</span>
                    <div style={{ display: 'flex', gap: '0.35rem' }}>
                      <span style={{ fontSize: '0.68rem', fontWeight: 700, padding: '0.12rem 0.45rem', borderRadius: 999, background: sev.bg, color: sev.color }}>{wo.severity}</span>
                      <span style={{ fontSize: '0.68rem', fontWeight: 700, padding: '0.12rem 0.45rem', borderRadius: 999, background: st.bg, color: st.color }}>{st.label}</span>
                    </div>
                  </div>
                  <div style={{ fontWeight: 600, fontSize: '0.95rem', marginBottom: '0.25rem' }}>{wo.title}</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    {wo.plant?.name} {wo.asset ? `· ${wo.asset.asset_code}` : ''}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Work Order Detail Sheet Modal */}
      {activeWo && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', zIndex: 1100, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
          <div className="card" style={{ width: '100%', maxWidth: '680px', maxHeight: '92vh', overflowY: 'auto', borderRadius: '16px 16px 0 0', padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <div style={{ fontWeight: 700, color: OM_PRIMARY, fontSize: '0.82rem' }}>{activeWo.wo_number} · {activeWo.severity}</div>
                <h3 style={{ margin: '0.15rem 0 0', fontSize: '1.15rem' }}>{activeWo.title}</h3>
              </div>
              <button className="icon-btn" onClick={() => setActiveWo(null)}><X size={20} /></button>
            </div>

            {activeWo.description && (
              <div style={{ padding: '0.7rem', background: 'var(--surface)', borderRadius: 8, fontSize: '0.84rem' }}>{activeWo.description}</div>
            )}

            {/* Safety Checkboxes */}
            <div style={{ padding: '0.75rem', background: '#f5f3ff', borderRadius: 8, border: '1px solid #ddd6fe', fontSize: '0.84rem', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <ShieldCheck size={16} color={OM_PRIMARY} /> Safety Check
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <input type="checkbox" checked={lotoConfirmed} onChange={e => setLotoConfirmed(e.target.checked)} />
                LOTO Isolation Verified {activeWo.requires_loto ? '(Required)' : ''}
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <input type="checkbox" checked={ppeConfirmed} onChange={e => setPpeConfirmed(e.target.checked)} />
                PPE Worn &amp; Verified
              </label>
            </div>

            {/* Field PM Checklist */}
            {activeWo.checklist?.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <div style={{ fontWeight: 700, fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <ClipboardCheck size={16} color={OM_PRIMARY} /> PM Checklist
                </div>
                {activeWo.checklist.map(item => (
                  <div key={item.id} style={{ padding: '0.6rem', background: 'var(--surface)', borderRadius: 8, border: '1px solid var(--surface-2)', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    <div style={{ fontSize: '0.8rem', fontWeight: 600 }}>{item.sort_order}. {item.title}</div>
                    <div style={{ display: 'flex', gap: '0.3rem', alignItems: 'center', flexWrap: 'wrap' }}>
                      {['pass', 'fail', 'na'].map(rv => (
                        <button key={rv} type="button" onClick={() => handleFieldChecklist(item, { result: rv })} style={{
                          padding: '0.2rem 0.55rem', fontSize: '0.7rem', fontWeight: 700, borderRadius: 5, border: '1px solid var(--surface-2)',
                          textTransform: 'uppercase', cursor: 'pointer',
                          background: item.result === rv ? (rv === 'pass' ? '#059669' : rv === 'fail' ? '#dc2626' : '#64748b') : '#fff',
                          color: item.result === rv ? '#fff' : 'var(--text-secondary)',
                        }}>{rv}</button>
                      ))}
                      {item.input_type === 'numeric' && (
                        <input
                          type="number" step="0.01" className="form-control" style={{ maxWidth: 120, padding: '0.25rem 0.45rem', fontSize: '0.78rem' }}
                          placeholder={item.unit || 'Val'}
                          defaultValue={item.measured_value ?? ''}
                          onBlur={e => e.target.value !== '' && handleFieldChecklist(item, { measured_value: Number(e.target.value) })}
                        />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Quick Action Buttons */}
            {!['resolved', 'closed'].includes(activeWo.status) && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                {['open', 'assigned'].includes(activeWo.status) && (
                  <button className="btn btn-primary" disabled={busy} onClick={() => handleAction('check_in')}>
                    <MapPin size={15} /> GPS Check-In On Site
                  </button>
                )}
                <button className="btn btn-outline" disabled={busy} onClick={() => handleAction('on_hold')}>
                  Put On Hold
                </button>
              </div>
            )}

            {/* Resolution Form */}
            {!['resolved', 'closed'].includes(activeWo.status) && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                <input type="text" className="form-control" placeholder="Root cause..." value={rootCause} onChange={e => setRootCause(e.target.value)} />
                <textarea className="form-control" rows={2} placeholder="Resolution & verification test notes..." value={resolutionSummary} onChange={e => setResolutionSummary(e.target.value)} />
                <button className="btn btn-success" disabled={busy} onClick={() => handleAction('resolve')}>
                  <CheckCircle2 size={16} /> Mark Fault Resolved
                </button>
              </div>
            )}

            {/* Photo Upload */}
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <select className="form-control" style={{ width: 'auto' }} value={photoStage} onChange={e => setPhotoStage(e.target.value)}>
                <option value="before">Before</option>
                <option value="during">During</option>
                <option value="after">After</option>
                <option value="safety">LOTO / Safety</option>
              </select>
              <label className="btn btn-outline" style={{ cursor: 'pointer', margin: 0, flex: 1 }}>
                <Camera size={15} /> Capture / Upload Photos
                <input type="file" accept="image/*" capture="environment" multiple style={{ display: 'none' }} onChange={e => handleUploadPhotos(e.target.files)} />
              </label>
            </div>

            {activeWo.photos?.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
                {activeWo.photos.map(ph => (
                  <a key={ph.id} href={ph.url} target="_blank" rel="noreferrer">
                    <img src={ph.url} alt={ph.stage} style={{ width: '100%', height: 80, objectFit: 'cover', borderRadius: 6 }} />
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Report Fault Modal */}
      {showReport && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card" style={{ width: '100%', maxWidth: '480px', padding: '1.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <h3 style={{ margin: 0 }}>Report Field Fault</h3>
              <button className="icon-btn" onClick={() => setShowReport(false)}><X size={20} /></button>
            </div>
            <form onSubmit={handleReportFault} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <select className="form-control" required value={faultForm.om_plant_id} onChange={e => setFaultForm({ ...faultForm, om_plant_id: e.target.value, om_asset_id: '' })}>
                <option value="">-- Select Plant --</option>
                {plants.map(p => <option key={p.id} value={p.id}>{p.plant_code} – {p.name}</option>)}
              </select>
              <select className="form-control" value={faultForm.om_asset_id} onChange={e => setFaultForm({ ...faultForm, om_asset_id: e.target.value })}>
                <option value="">Whole Plant / Select Asset</option>
                {assets.map(a => <option key={a.id} value={a.id}>{a.asset_code} – {a.name}</option>)}
              </select>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                <select className="form-control" value={faultForm.severity} onChange={e => setFaultForm({ ...faultForm, severity: e.target.value })}>
                  {Object.entries(SEVERITY_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
                <select className="form-control" value={faultForm.fault_category} onChange={e => setFaultForm({ ...faultForm, fault_category: e.target.value })}>
                  {FAULT_CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </div>
              <input type="text" className="form-control" required placeholder="Fault title (e.g. Inverter 02 Trip)"
                value={faultForm.title} onChange={e => setFaultForm({ ...faultForm, title: e.target.value })} />
              <textarea className="form-control" rows={2} placeholder="Details / alarm code..."
                value={faultForm.description} onChange={e => setFaultForm({ ...faultForm, description: e.target.value })} />
              <input type="number" step="0.01" className="form-control" placeholder="Affected capacity (kWp)"
                value={faultForm.affected_capacity_kwp} onChange={e => setFaultForm({ ...faultForm, affected_capacity_kwp: e.target.value })} />
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? 'Submitting...' : 'Submit Fault Report'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Daily Generation Entry Modal */}
      {showGen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card" style={{ width: '100%', maxWidth: '460px', padding: '1.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <h3 style={{ margin: 0 }}>Log Daily Generation</h3>
              <button className="icon-btn" onClick={() => setShowGen(false)}><X size={20} /></button>
            </div>
            <form onSubmit={handleSubmitGeneration} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <select className="form-control" required value={genForm.om_plant_id} onChange={e => setGenForm({ ...genForm, om_plant_id: e.target.value })}>
                <option value="">-- Select Plant --</option>
                {plants.map(p => <option key={p.id} value={p.id}>{p.plant_code} – {p.name}</option>)}
              </select>
              <input type="date" className="form-control" required value={genForm.log_date} onChange={e => setGenForm({ ...genForm, log_date: e.target.value })} />
              <input type="number" step="0.01" className="form-control" required placeholder="Exported AC Energy (kWh)" value={genForm.exported_kwh} onChange={e => setGenForm({ ...genForm, exported_kwh: e.target.value })} />
              <input type="number" step="0.001" className="form-control" placeholder="Pyranometer POA Irradiance (kWh/m², optional)" value={genForm.poa_irradiance_kwh_m2} onChange={e => setGenForm({ ...genForm, poa_irradiance_kwh_m2: e.target.value })} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                <input type="number" step="0.1" className="form-control" placeholder="Grid outage hrs" value={genForm.grid_outage_hours} onChange={e => setGenForm({ ...genForm, grid_outage_hours: Number(e.target.value) })} />
                <input type="number" step="0.1" className="form-control" placeholder="Plant downtime hrs" value={genForm.plant_downtime_hours} onChange={e => setGenForm({ ...genForm, plant_downtime_hours: Number(e.target.value) })} />
              </div>
              <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Submitting...' : 'Save Generation Log'}</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default OmTechnicianPortal;
