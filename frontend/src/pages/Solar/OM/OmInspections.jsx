import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ScanEye, Plus, Trash2, Wrench, FileText, X } from 'lucide-react';
import api from '../../../services/api';
import toast from 'react-hot-toast';
import { OM_PRIMARY } from './omConstants';

const INSPECTION_TYPES = [
  { value: 'ir_thermography', label: 'IR Thermography (IEC TS 62446-3)' },
  { value: 'iv_curve', label: 'I-V Curve Tracing' },
  { value: 'earth_resistance', label: 'Earth Pit Resistance Test' },
  { value: 'insulation_resistance', label: 'Insulation Resistance (Megger)' },
  { value: 'transformer_oil', label: 'Transformer Oil / DGA Test' },
];

const OmInspections = () => {
  const navigate = useNavigate();
  const [inspections, setInspections] = useState([]);
  const [plants, setPlants] = useState([]);
  const [typeFilter, setTypeFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reportFile, setReportFile] = useState(null);
  const [form, setForm] = useState({
    om_plant_id: '', inspection_type: 'ir_thermography', inspection_date: new Date().toISOString().slice(0, 10),
    inspector_name: '', irradiance_w_m2: '', summary_metric: '', summary_unit: 'Ω', overall_result: 'pass', notes: '',
  });

  // Add Finding Modal
  const [findingParent, setFindingParent] = useState(null);
  const [fForm, setFForm] = useState({
    finding_type: 'hotspot', severity: 'class_2_major', location_ref: '', delta_temp_c: '', description: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [iRes, pRes] = await Promise.all([
        api.get('/solar/om/inspections', { params: typeFilter ? { inspection_type: typeFilter } : {} }),
        api.get('/solar/om/plants'),
      ]);
      setInspections(iRes.data?.inspections || []);
      setPlants(pRes.data || []);
    } catch {
      toast.error('Failed to load inspections');
    } finally {
      setLoading(false);
    }
  }, [typeFilter]);

  useEffect(() => { loadData(); }, [loadData]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => { if (v !== '' && v !== null) fd.append(k, v); });
      if (reportFile) fd.append('report_file', reportFile);
      await api.post('/solar/om/inspections', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      toast.success('Inspection logged');
      setShowCreate(false);
      setReportFile(null);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save inspection');
    } finally {
      setSaving(false);
    }
  };

  const handleAddFinding = async (e) => {
    e.preventDefault();
    if (!findingParent) return;
    setSaving(true);
    try {
      await api.post(`/solar/om/inspections/${findingParent.id}/findings`, {
        ...fForm,
        delta_temp_c: fForm.delta_temp_c === '' ? null : Number(fForm.delta_temp_c),
      });
      toast.success('Anomaly finding logged');
      setFindingParent(null);
      setFForm({ finding_type: 'hotspot', severity: 'class_2_major', location_ref: '', delta_temp_c: '', description: '' });
      loadData();
    } catch {
      toast.error('Failed to log finding');
    } finally {
      setSaving(false);
    }
  };

  const handleConvertFinding = async (findingId) => {
    try {
      const res = await api.post(`/solar/om/inspection-findings/${findingId}/convert-wo`);
      toast.success(`Corrective WO ${res.data.wo_number} created!`);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Conversion failed');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this inspection record?')) return;
    try {
      await api.delete(`/solar/om/inspections/${id}`);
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
          <h1 style={{ fontSize: '1.6rem', marginBottom: '0.2rem' }}>Predictive Inspections &amp; Testing</h1>
          <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.875rem' }}>
            IR thermography, I-V curve tracing, earth pit resistance, insulation &amp; transformer oil DGA tests
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <select className="form-control" style={{ width: 'auto' }} value={typeFilter} onChange={e => setTypeFilter(e.target.value)}>
            <option value="">All Test Types</option>
            {INSPECTION_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
          <button className="btn btn-primary" onClick={() => setShowCreate(true)}>
            <Plus size={16} /> Log Inspection
          </button>
        </div>
      </div>

      {loading ? (
        <div className="card" style={{ padding: '2.5rem', textAlign: 'center' }}>Loading inspections...</div>
      ) : inspections.length === 0 ? (
        <div className="card" style={{ padding: '3rem', textAlign: 'center' }}>
          <ScanEye size={36} color={OM_PRIMARY} style={{ margin: '0 auto 0.75rem' }} />
          <h3>No Predictive Inspections Logged Yet</h3>
          <p style={{ color: 'var(--text-muted)' }}>Upload drone IR thermography reports, I-V curve results, or annual earth/insulation test logs and convert anomalies directly to work orders.</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {inspections.map(ins => (
            <div key={ins.id} className="card" style={{ padding: '1.25rem', borderLeft: `4px solid ${ins.overall_result === 'fail' ? '#dc2626' : ins.overall_result === 'warning' ? '#f59e0b' : '#10b981'}` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{ fontWeight: 700, color: OM_PRIMARY, fontSize: '0.85rem' }}>{ins.inspection_number}</span>
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '0.12rem 0.5rem', borderRadius: 999, background: '#ede9fe', color: '#5b21b6', textTransform: 'uppercase' }}>
                      {ins.inspection_type.replace('_', ' ')}
                    </span>
                    <span style={{
                      fontSize: '0.7rem', fontWeight: 700, padding: '0.12rem 0.5rem', borderRadius: 999, textTransform: 'uppercase',
                      background: ins.overall_result === 'pass' ? '#ecfdf5' : ins.overall_result === 'warning' ? '#fffbeb' : '#fef2f2',
                      color: ins.overall_result === 'pass' ? '#059669' : ins.overall_result === 'warning' ? '#d97706' : '#dc2626',
                    }}>{ins.overall_result}</span>
                  </div>
                  <h3 style={{ margin: '0.25rem 0 0', fontSize: '1.05rem' }}>{ins.plant?.plant_code} – {ins.plant?.name}</h3>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    Date: {ins.inspection_date} · Inspector: {ins.inspector_name || '—'}
                    {ins.irradiance_w_m2 ? ` · Irradiance: ${ins.irradiance_w_m2} W/m²` : ''}
                    {ins.summary_metric !== null ? ` · Metric: ${ins.summary_metric} ${ins.summary_unit || ''}` : ''}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                  {ins.report_file_url && (
                    <a href={ins.report_file_url} target="_blank" rel="noreferrer" className="btn btn-outline" style={{ fontSize: '0.75rem', padding: '0.3rem 0.6rem' }}>
                      <FileText size={14} /> Report
                    </a>
                  )}
                  <button className="btn btn-outline" style={{ fontSize: '0.75rem', padding: '0.3rem 0.6rem' }} onClick={() => setFindingParent(ins)}>
                    <Plus size={14} /> Add Anomaly
                  </button>
                  <button className="icon-btn delete" onClick={() => handleDelete(ins.id)}><Trash2 size={15} /></button>
                </div>
              </div>

              {ins.findings && ins.findings.length > 0 && (
                <div style={{ marginTop: '0.85rem', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  {ins.findings.map(f => (
                    <div key={f.id} style={{
                      padding: '0.6rem 0.75rem', background: 'var(--surface)', borderRadius: 6,
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', fontSize: '0.82rem',
                    }}>
                      <div>
                        <strong style={{ textTransform: 'capitalize' }}>{f.finding_type.replace('_', ' ')}</strong>
                        {f.location_ref && <span> @ {f.location_ref}</span>}
                        {f.delta_temp_c !== null && <span style={{ color: '#dc2626', fontWeight: 700 }}> (ΔT {f.delta_temp_c}°C)</span>}
                        <span style={{ marginLeft: 8, fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>{f.severity.replace(/_/g, ' ')}</span>
                        {f.description && <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>{f.description}</div>}
                      </div>
                      {f.linked_work_order ? (
                        <button className="btn btn-outline" style={{ fontSize: '0.72rem', padding: '0.25rem 0.55rem' }} onClick={() => navigate(`/solar/om/admin/work-orders/${f.linked_work_order.id}`)}>
                          <Wrench size={12} /> {f.linked_work_order.wo_number}
                        </button>
                      ) : (
                        <button className="btn btn-danger" style={{ fontSize: '0.72rem', padding: '0.25rem 0.55rem' }} onClick={() => handleConvertFinding(f.id)}>
                          <Wrench size={12} /> Convert to WO
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Create Inspection Modal */}
      {showCreate && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card" style={{ width: '100%', maxWidth: '580px', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0 }}>Log Predictive Inspection / Test</h3>
              <button className="icon-btn" onClick={() => setShowCreate(false)}><X size={20} /></button>
            </div>
            <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">Plant *</label>
                  <select className="form-control" required value={form.om_plant_id} onChange={e => setForm({ ...form, om_plant_id: e.target.value })}>
                    <option value="">-- Select Plant --</option>
                    {plants.map(p => <option key={p.id} value={p.id}>{p.plant_code} – {p.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label">Inspection Type *</label>
                  <select className="form-control" value={form.inspection_type} onChange={e => setForm({ ...form, inspection_type: e.target.value })}>
                    {INSPECTION_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </div>
                <div><label className="form-label">Date *</label><input type="date" className="form-control" required value={form.inspection_date} onChange={e => setForm({ ...form, inspection_date: e.target.value })} /></div>
                <div><label className="form-label">Inspector / Lab</label><input className="form-control" value={form.inspector_name} onChange={e => setForm({ ...form, inspector_name: e.target.value })} /></div>
                <div><label className="form-label">Irradiance (W/m²)</label><input type="number" className="form-control" placeholder="≥ 600 for IR" value={form.irradiance_w_m2} onChange={e => setForm({ ...form, irradiance_w_m2: e.target.value })} /></div>
                <div>
                  <label className="form-label">Overall Result</label>
                  <select className="form-control" value={form.overall_result} onChange={e => setForm({ ...form, overall_result: e.target.value })}>
                    <option value="pass">Pass</option>
                    <option value="warning">Warning / Minor Findings</option>
                    <option value="fail">Fail / Action Required</option>
                  </select>
                </div>
                <div><label className="form-label">Summary Metric</label><input type="number" step="0.01" className="form-control" placeholder="e.g. 2.1" value={form.summary_metric} onChange={e => setForm({ ...form, summary_metric: e.target.value })} /></div>
                <div><label className="form-label">Metric Unit</label><input className="form-control" placeholder="Ω / MΩ / % FF" value={form.summary_unit} onChange={e => setForm({ ...form, summary_unit: e.target.value })} /></div>
              </div>
              <div>
                <label className="form-label">Upload Report (PDF / Thermal Images)</label>
                <input type="file" className="form-control" onChange={e => setReportFile(e.target.files?.[0] || null)} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowCreate(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save Inspection'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Anomaly Finding Modal */}
      {findingParent && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card" style={{ width: '100%', maxWidth: '480px', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0 }}>Log Anomaly ({findingParent.inspection_number})</h3>
              <button className="icon-btn" onClick={() => setFindingParent(null)}><X size={20} /></button>
            </div>
            <form onSubmit={handleAddFinding} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <select className="form-control" value={fForm.finding_type} onChange={e => setFForm({ ...fForm, finding_type: e.target.value })}>
                  <option value="hotspot">Cell Hotspot</option>
                  <option value="bypass_diode">Bypass Diode Fault</option>
                  <option value="connector">MC4 / Connector Overheat</option>
                  <option value="string_degradation">I-V String Degradation</option>
                  <option value="earth_high">High Earth Resistance</option>
                  <option value="insulation_low">Low Insulation Resistance</option>
                  <option value="oil_moisture">Transformer Oil / DGA Anomaly</option>
                </select>
                <select className="form-control" value={fForm.severity} onChange={e => setFForm({ ...fForm, severity: e.target.value })}>
                  <option value="class_1_minor">Class 1 – Minor</option>
                  <option value="class_2_major">Class 2 – Major</option>
                  <option value="class_3_critical">Class 3 – Critical</option>
                </select>
              </div>
              <input className="form-control" required placeholder="Location / String Ref (e.g. Block B / String 14)" value={fForm.location_ref} onChange={e => setFForm({ ...fForm, location_ref: e.target.value })} />
              <input type="number" step="0.1" className="form-control" placeholder="Thermal ΔT (°C, optional)" value={fForm.delta_temp_c} onChange={e => setFForm({ ...fForm, delta_temp_c: e.target.value })} />
              <textarea className="form-control" rows={2} placeholder="Anomaly details..." value={fForm.description} onChange={e => setFForm({ ...fForm, description: e.target.value })} />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setFindingParent(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Add Anomaly'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default OmInspections;
