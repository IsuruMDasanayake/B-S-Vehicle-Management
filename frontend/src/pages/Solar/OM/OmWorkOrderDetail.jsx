import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Clock, ShieldCheck, AlertTriangle, Camera, Send,
  Trash2, CheckCircle2, MapPin, UserCheck, ClipboardCheck, Wrench
} from 'lucide-react';
import api from '../../../services/api';
import toast from 'react-hot-toast';
import {
  OM_PRIMARY, SEVERITY_META, WO_STATUS_META,
  formatCurrencyLkr, formatDurationMinutes
} from './omConstants';

const NEXT_ACTIONS = {
  open:         [{ to: 'acknowledged', label: 'Acknowledge', variant: 'primary' }, { to: 'assigned', label: 'Assign & Dispatch', variant: 'outline' }],
  acknowledged: [{ to: 'assigned', label: 'Assign Technician', variant: 'primary' }, { to: 'on_site', label: 'Mark On Site', variant: 'outline' }],
  assigned:     [{ to: 'on_site', label: 'Check In On Site', variant: 'primary' }, { to: 'on_hold', label: 'Put On Hold', variant: 'ghost' }],
  on_site:      [{ to: 'resolved', label: 'Mark Resolved', variant: 'success' }, { to: 'on_hold', label: 'Put On Hold (Spares/RMA)', variant: 'outline' }],
  on_hold:      [{ to: 'on_site', label: 'Resume On Site', variant: 'primary' }, { to: 'resolved', label: 'Mark Resolved', variant: 'success' }],
  resolved:     [{ to: 'closed', label: 'Verify & Close WO', variant: 'success' }, { to: 'on_site', label: 'Re-Open', variant: 'danger' }],
  closed:       [],
};

const OmWorkOrderDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [wo, setWo] = useState(null);
  const [techLinks, setTechLinks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [selectedTechId, setSelectedTechId] = useState('');
  const [rootCause, setRootCause] = useState('');
  const [resolutionSummary, setResolutionSummary] = useState('');
  const [clientSignoff, setClientSignoff] = useState('');
  const [lotoConfirmed, setLotoConfirmed] = useState(false);
  const [ppeConfirmed, setPpeConfirmed] = useState(false);

  const [comment, setComment] = useState('');
  const [photoStage, setPhotoStage] = useState('before');
  const [photoCaption, setPhotoCaption] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [wRes, tRes] = await Promise.all([
        api.get(`/solar/om/work-orders/${id}`),
        api.get('/solar/om/technician-links'),
      ]);
      const data = wRes.data;
      setWo(data);
      setTechLinks(tRes.data || []);
      setSelectedTechId(data.assigned_technician_link_id ? String(data.assigned_technician_link_id) : '');
      setRootCause(data.root_cause || '');
      setResolutionSummary(data.resolution_summary || '');
      setClientSignoff(data.client_signoff_name || '');
      setLotoConfirmed(Boolean(data.loto_confirmed));
      setPpeConfirmed(Boolean(data.ppe_confirmed));
    } catch {
      toast.error('Failed to load work order');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { loadData(); }, [loadData]);

  const handleTransition = async (toStatus) => {
    setBusy(true);
    try {
      await api.post(`/solar/om/work-orders/${id}/transition`, {
        status: toStatus,
        assigned_technician_link_id: selectedTechId || null,
        root_cause: rootCause,
        resolution_summary: resolutionSummary,
        loto_confirmed: lotoConfirmed,
        ppe_confirmed: ppeConfirmed,
        client_signoff_name: clientSignoff || null,
      });
      toast.success(`Work Order moved to ${WO_STATUS_META[toStatus]?.label || toStatus}`);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Status transition failed');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveDetails = async () => {
    setBusy(true);
    try {
      await api.put(`/solar/om/work-orders/${id}`, {
        assigned_technician_link_id: selectedTechId || null,
        root_cause: rootCause,
        resolution_summary: resolutionSummary,
        loto_confirmed: lotoConfirmed,
        ppe_confirmed: ppeConfirmed,
        client_signoff_name: clientSignoff || null,
      });
      toast.success('Work order details saved');
      loadData();
    } catch {
      toast.error('Failed to save details');
    } finally {
      setBusy(false);
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!comment.trim()) return;
    try {
      await api.post(`/solar/om/work-orders/${id}/activities`, { note: comment.trim() });
      setComment('');
      loadData();
    } catch {
      toast.error('Failed to add note');
    }
  };

  const handleUploadPhotos = async (files) => {
    if (!files || files.length === 0) return;
    const fd = new FormData();
    fd.append('stage', photoStage);
    if (photoCaption) fd.append('caption', photoCaption);
    Array.from(files).forEach(f => fd.append('photos[]', f));
    setBusy(true);
    try {
      await api.post(`/solar/om/work-orders/${id}/photos`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('Photo(s) uploaded');
      setPhotoCaption('');
      loadData();
    } catch {
      toast.error('Photo upload failed');
    } finally {
      setBusy(false);
    }
  };

  const handleDeletePhoto = async (photoId) => {
    if (!window.confirm('Delete this photo?')) return;
    try {
      await api.delete(`/solar/om/work-order-photos/${photoId}`);
      toast.success('Photo deleted');
      loadData();
    } catch {
      toast.error('Delete failed');
    }
  };

  const handleUpdateChecklist = async (item, updates) => {
    try {
      await api.post(`/solar/om/work-order-checklist/${item.id}`, {
        result: updates.result ?? item.result,
        measured_value: updates.measured_value !== undefined ? updates.measured_value : item.measured_value,
        remarks: updates.remarks !== undefined ? updates.remarks : item.remarks,
      });
      toast.success('Checklist item updated');
      loadData();
    } catch {
      toast.error('Failed to update checklist item');
    }
  };

  const handleCreateCorrectiveFromItem = async (item) => {
    try {
      const res = await api.post(`/solar/om/work-order-checklist/${item.id}/create-corrective`);
      toast.success(`Linked Corrective WO ${res.data.wo_number} created!`);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create corrective WO');
    }
  };

  if (loading) return <div className="card" style={{ padding: '3rem', textAlign: 'center' }}>Loading work order...</div>;
  if (!wo) return <div className="card" style={{ padding: '3rem', textAlign: 'center' }}>Work order not found.</div>;

  const sev = SEVERITY_META[wo.severity] || SEVERITY_META.P3;
  const st = WO_STATUS_META[wo.status] || WO_STATUS_META.open;
  const actions = NEXT_ACTIONS[wo.status] || [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <button className="btn btn-ghost" onClick={() => navigate('/solar/om/admin/work-orders')}>
            <ArrowLeft size={18} />
          </button>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 700, color: OM_PRIMARY, fontSize: '0.9rem' }}>{wo.wo_number}</span>
              <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '0.15rem 0.55rem', borderRadius: 999, background: sev.bg, color: sev.color }}>
                {sev.label}
              </span>
              <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '0.15rem 0.55rem', borderRadius: 999, background: st.bg, color: st.color }}>
                {st.label}
              </span>
            </div>
            <h1 style={{ fontSize: '1.45rem', margin: '0.25rem 0 0' }}>{wo.title}</h1>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Plant: <strong>{wo.plant?.name}</strong> {wo.asset ? `· Asset: ${wo.asset.asset_code} (${wo.asset.name})` : ''}
            </div>
          </div>
        </div>

        {/* Lifecycle Action Buttons */}
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          {actions.map(act => (
            <button
              key={act.to}
              disabled={busy}
              className={`btn btn-${act.variant}`}
              onClick={() => handleTransition(act.to)}
            >
              {act.label}
            </button>
          ))}
        </div>
      </div>

      {/* SLA & Impact Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1rem' }}>
        <div className="card" style={{ padding: '1rem', borderLeft: `4px solid ${wo.is_sla_response_overdue ? '#dc2626' : '#059669'}` }}>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 600 }}>RESPONSE SLA ({wo.sla_response_hours}h)</div>
          <div style={{ fontSize: '1rem', fontWeight: 700, marginTop: '0.25rem', color: wo.is_sla_response_overdue ? '#dc2626' : '#059669' }}>
            {wo.is_excluded_from_sla ? 'Excluded' : wo.is_sla_response_overdue ? 'Breached' : 'On Track'}
          </div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
            {wo.acknowledged_at ? `Ack in ${formatDurationMinutes(wo.response_time_minutes)}` : `Due: ${wo.sla_response_due_at ? new Date(wo.sla_response_due_at).toLocaleString() : '—'}`}
          </div>
        </div>

        <div className="card" style={{ padding: '1rem', borderLeft: `4px solid ${wo.is_sla_resolution_overdue ? '#dc2626' : '#0284c7'}` }}>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 600 }}>RESOLUTION SLA ({wo.sla_resolution_hours}h)</div>
          <div style={{ fontSize: '1rem', fontWeight: 700, marginTop: '0.25rem', color: wo.is_sla_resolution_overdue ? '#dc2626' : '#0284c7' }}>
            {wo.is_excluded_from_sla ? 'Excluded' : wo.is_sla_resolution_overdue ? 'Breached' : 'On Track'}
          </div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
            {wo.resolved_at ? `Resolved in ${formatDurationMinutes(wo.resolution_time_minutes)}` : `Due: ${wo.sla_resolution_due_at ? new Date(wo.sla_resolution_due_at).toLocaleString() : '—'}`}
          </div>
        </div>

        <div className="card" style={{ padding: '1rem', borderLeft: `4px solid ${OM_PRIMARY}` }}>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 600 }}>DOWNTIME &amp; CAPACITY</div>
          <div style={{ fontSize: '1rem', fontWeight: 700, marginTop: '0.25rem' }}>
            {formatDurationMinutes(wo.downtime_minutes)}
          </div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
            Affected: {wo.affected_capacity_kwp || 0} kWp
          </div>
        </div>

        <div className="card" style={{ padding: '1rem', borderLeft: '4px solid #ec4899' }}>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 600 }}>EST. LOST ENERGY / REVENUE</div>
          <div style={{ fontSize: '1rem', fontWeight: 700, marginTop: '0.25rem' }}>
            {formatCurrencyLkr(wo.estimated_lost_lkr)}
          </div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
            {Number(wo.estimated_lost_kwh || 0).toLocaleString()} kWh lost
          </div>
        </div>
      </div>

      {/* Main Two-Column Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.25rem' }}>
        {/* Left: Dispatch, Safety, Resolution & Photos */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
            <h3 style={{ fontSize: '1rem', margin: 0, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <UserCheck size={17} color={OM_PRIMARY} /> Dispatch, Safety &amp; Resolution
            </h3>

            {wo.description && (
              <div style={{ padding: '0.75rem', background: 'var(--surface)', borderRadius: 'var(--radius-md)', fontSize: '0.85rem' }}>
                <strong>Fault Description:</strong><br />{wo.description}
              </div>
            )}

            <div>
              <label className="form-label">Assigned Technician / O&M Sub-Contractor</label>
              <select className="form-control" value={selectedTechId} onChange={e => setSelectedTechId(e.target.value)}>
                <option value="">Unassigned</option>
                {techLinks.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.assignee_type === 'sub_contractor' ? 'Sub-Contractor' : 'In-House'})
                  </option>
                ))}
              </select>
            </div>

            {/* Safety LOTO & PPE */}
            <div style={{
              padding: '0.85rem', borderRadius: 'var(--radius-md)',
              background: wo.requires_loto && !lotoConfirmed ? '#fef2f2' : '#f5f3ff',
              border: `1px solid ${wo.requires_loto && !lotoConfirmed ? '#fecaca' : '#ddd6fe'}`,
              display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.84rem',
            }}>
              <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <ShieldCheck size={16} color={OM_PRIMARY} /> HSE Safety Confirmation
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer' }}>
                <input type="checkbox" checked={lotoConfirmed} onChange={e => setLotoConfirmed(e.target.checked)} />
                LOTO (Lockout / Tagout) Electrical Isolation Verified {wo.requires_loto ? '(Mandatory)' : ''}
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', cursor: 'pointer' }}>
                <input type="checkbox" checked={ppeConfirmed} onChange={e => setPpeConfirmed(e.target.checked)} />
                PPE Checklist Confirmed (Insulated Gloves, Arc-Flash / Boots / Helmet)
              </label>
            </div>

            <div>
              <label className="form-label">Root Cause</label>
              <textarea className="form-control" rows={2} placeholder="e.g. Blown DC fuse on String 4 due to surge..."
                value={rootCause} onChange={e => setRootCause(e.target.value)} />
            </div>

            <div>
              <label className="form-label">Resolution Summary &amp; Verification Test</label>
              <textarea className="form-control" rows={2} placeholder="e.g. Replaced 15A gPV fuse, verified Voc/Isc & inverter reconnect."
                value={resolutionSummary} onChange={e => setResolutionSummary(e.target.value)} />
            </div>

            <div>
              <label className="form-label">Client / Site Engineer Sign-Off Name</label>
              <input type="text" className="form-control" placeholder="Name of verifying engineer or client rep"
                value={clientSignoff} onChange={e => setClientSignoff(e.target.value)} />
            </div>

            {wo.checkin_lat && wo.checkin_lng && (
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <MapPin size={14} color="#059669" /> Field GPS Check-in: {wo.checkin_lat}, {wo.checkin_lng}
              </div>
            )}

            <button className="btn btn-primary" disabled={busy} onClick={handleSaveDetails}>
              Save Work Order Details
            </button>
          </div>

          {/* PM Checklist Execution (if PM Work Order) */}
          {wo.checklist && wo.checklist.length > 0 && (
            <div className="card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <h3 style={{ fontSize: '1rem', margin: 0, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <ClipboardCheck size={17} color={OM_PRIMARY} /> PM Inspection Checklist ({wo.checklist.filter(i => i.result !== 'pending').length}/{wo.checklist.length})
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                {wo.checklist.map(item => (
                  <div key={item.id} style={{
                    padding: '0.75rem', borderRadius: 8,
                    border: `1px solid ${item.result === 'fail' || item.is_out_of_range ? '#fecaca' : 'var(--surface-2)'}`,
                    background: item.result === 'fail' || item.is_out_of_range ? '#fef2f2' : 'var(--surface)',
                    display: 'flex', flexDirection: 'column', gap: '0.5rem',
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                        {item.sort_order}. {item.title}
                        {item.input_type === 'numeric' && (
                          <span style={{ marginLeft: '0.4rem', fontSize: '0.72rem', color: '#0284c7' }}>
                            (Target: {item.min_value ?? '—'} – {item.max_value ?? '—'} {item.unit || ''})
                          </span>
                        )}
                      </div>
                      <div style={{ display: 'flex', gap: '0.25rem' }}>
                        {['pass', 'fail', 'na'].map(resVal => (
                          <button
                            key={resVal}
                            type="button"
                            onClick={() => handleUpdateChecklist(item, { result: resVal })}
                            style={{
                              padding: '0.2rem 0.55rem', fontSize: '0.72rem', fontWeight: 700, borderRadius: 6,
                              border: '1px solid var(--surface-2)', cursor: 'pointer', textTransform: 'uppercase',
                              background: item.result === resVal
                                ? (resVal === 'pass' ? '#059669' : resVal === 'fail' ? '#dc2626' : '#64748b')
                                : '#fff',
                              color: item.result === resVal ? '#fff' : 'var(--text-secondary)',
                            }}
                          >
                            {resVal}
                          </button>
                        ))}
                      </div>
                    </div>

                    {item.input_type === 'numeric' && (
                      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                        <input
                          type="number"
                          step="0.01"
                          className="form-control"
                          style={{ maxWidth: '160px' }}
                          placeholder={`Value (${item.unit || ''})`}
                          defaultValue={item.measured_value ?? ''}
                          onBlur={e => {
                            if (e.target.value !== '' && String(e.target.value) !== String(item.measured_value ?? '')) {
                              handleUpdateChecklist(item, { measured_value: Number(e.target.value) });
                            }
                          }}
                        />
                        {item.is_out_of_range && (
                          <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#dc2626' }}>Out of Range!</span>
                        )}
                      </div>
                    )}

                    {item.result === 'fail' && (
                      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                        {item.linked_corrective_work_order ? (
                          <button
                            type="button"
                            className="btn btn-outline"
                            style={{ fontSize: '0.72rem', padding: '0.25rem 0.6rem' }}
                            onClick={() => navigate(`/solar/om/admin/work-orders/${item.linked_corrective_work_order.id}`)}
                          >
                            <Wrench size={12} /> Linked: {item.linked_corrective_work_order.wo_number}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-danger"
                            style={{ fontSize: '0.72rem', padding: '0.25rem 0.6rem' }}
                            onClick={() => handleCreateCorrectiveFromItem(item)}
                          >
                            <Wrench size={12} /> Create Corrective WO
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Before / During / After Photos */}
          <div className="card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <h3 style={{ fontSize: '1rem', margin: 0, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Camera size={17} color={OM_PRIMARY} /> Before / After &amp; Safety Photos ({wo.photos?.length || 0})
            </h3>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <select className="form-control" style={{ width: 'auto' }} value={photoStage} onChange={e => setPhotoStage(e.target.value)}>
                <option value="before">Before Repair</option>
                <option value="during">During Work</option>
                <option value="after">After Repair</option>
                <option value="safety">LOTO / Safety</option>
              </select>
              <input type="text" className="form-control" style={{ flex: 1, minWidth: '140px' }} placeholder="Optional caption..."
                value={photoCaption} onChange={e => setPhotoCaption(e.target.value)} />
              <label className="btn btn-outline" style={{ cursor: 'pointer', margin: 0 }}>
                Upload Photos
                <input type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={e => handleUploadPhotos(e.target.files)} />
              </label>
            </div>

            {wo.photos && wo.photos.length > 0 ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: '0.65rem' }}>
                {wo.photos.map(ph => (
                  <div key={ph.id} style={{ position: 'relative', borderRadius: 8, overflow: 'hidden', border: '1px solid var(--surface-2)' }}>
                    <a href={ph.url} target="_blank" rel="noreferrer">
                      <img src={ph.url} alt={ph.caption || ph.stage} style={{ width: '100%', height: 100, objectFit: 'cover', display: 'block' }} />
                    </a>
                    <div style={{ padding: '0.3rem 0.45rem', fontSize: '0.7rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--white)' }}>
                      <span style={{ textTransform: 'uppercase', fontWeight: 700, color: OM_PRIMARY }}>{ph.stage}</span>
                      <button className="icon-btn delete" style={{ padding: 2 }} onClick={() => handleDeletePhoto(ph.id)}>
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>No photos uploaded yet.</div>
            )}
          </div>
        </div>

        {/* Right: Timeline & Activity Log */}
        <div className="card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <h3 style={{ fontSize: '1rem', margin: 0, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Clock size={17} color={OM_PRIMARY} /> Lifecycle Timeline &amp; Notes
          </h3>

          <form onSubmit={handleAddComment} style={{ display: 'flex', gap: '0.5rem' }}>
            <input
              type="text"
              className="form-control"
              placeholder="Add engineer note or update..."
              value={comment}
              onChange={e => setComment(e.target.value)}
            />
            <button type="submit" className="btn btn-primary"><Send size={15} /></button>
          </form>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: '560px', overflowY: 'auto' }}>
            {(wo.activities || []).map(act => (
              <div key={act.id} style={{
                padding: '0.75rem', borderRadius: 'var(--radius-md)',
                background: 'var(--surface)',
                borderLeft: `3px solid ${act.actor_type === 'technician' ? '#0284c7' : OM_PRIMARY}`,
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem' }}>
                  <strong>{act.actor_name}</strong>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{new Date(act.created_at).toLocaleString()}</span>
                </div>
                <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>{act.note}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default OmWorkOrderDetail;
