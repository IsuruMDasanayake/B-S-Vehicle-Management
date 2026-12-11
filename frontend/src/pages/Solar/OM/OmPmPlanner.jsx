import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Calendar, Plus, Play, Trash2, CheckCircle2, AlertTriangle, X, ChevronLeft, ChevronRight
} from 'lucide-react';
import api from '../../../services/api';
import toast from 'react-hot-toast';
import { OM_PRIMARY, WO_STATUS_META } from './omConstants';

const OmPmPlanner = () => {
  const navigate = useNavigate();
  const [schedules, setSchedules] = useState([]);
  const [calendarData, setCalendarData] = useState(null);
  const [plants, setPlants] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [techLinks, setTechLinks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('calendar'); // calendar | schedules

  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [plantFilter, setPlantFilter] = useState('');

  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    om_plant_id: '',
    om_pm_template_id: '',
    title: '',
    frequency: 'quarterly',
    next_due_date: new Date().toISOString().slice(0, 10),
    lead_days: 7,
    assigned_technician_link_id: '',
    notes: '',
  });

  const loadRefs = useCallback(async () => {
    try {
      const [pRes, tRes, lRes] = await Promise.all([
        api.get('/solar/om/plants'),
        api.get('/solar/om/pm-templates'),
        api.get('/solar/om/technician-links'),
      ]);
      setPlants(pRes.data || []);
      setTemplates(tRes.data || []);
      setTechLinks(lRes.data || []);
    } catch {
      // silent
    }
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (plantFilter) params.om_plant_id = plantFilter;
      const [sRes, cRes] = await Promise.all([
        api.get('/solar/om/pm-schedules', { params }),
        api.get('/solar/om/pm-schedules/calendar', { params: { ...params, month } }),
      ]);
      setSchedules(sRes.data || []);
      setCalendarData(cRes.data);
    } catch {
      toast.error('Failed to load PM planner data');
    } finally {
      setLoading(false);
    }
  }, [plantFilter, month]);

  useEffect(() => { loadRefs(); }, [loadRefs]);
  useEffect(() => { loadData(); }, [loadData]);

  const shiftMonth = (delta) => {
    const [y, m] = month.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/solar/om/pm-schedules', {
        ...form,
        assigned_technician_link_id: form.assigned_technician_link_id || null,
      });
      toast.success('Recurring PM schedule created');
      setShowCreate(false);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create schedule');
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateNow = async (sched) => {
    try {
      const res = await api.post(`/solar/om/pm-schedules/${sched.id}/generate`);
      toast.success(`PM Work Order ${res.data.wo_number} generated!`);
      loadData();
      navigate(`/solar/om/admin/work-orders/${res.data.id}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to generate PM WO');
    }
  };

  const handleRunScheduler = async () => {
    try {
      const res = await api.post('/solar/om/pm-schedules/run-scheduler');
      toast.success(res.data?.message || 'Scheduler executed');
      loadData();
    } catch {
      toast.error('Failed to run PM scheduler');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this PM schedule?')) return;
    try {
      await api.delete(`/solar/om/pm-schedules/${id}`);
      toast.success('Schedule deleted');
      loadData();
    } catch {
      toast.error('Delete failed');
    }
  };

  // Build Month Grid
  const [yr, mo] = month.split('-').map(Number);
  const firstDayOfWeek = new Date(yr, mo - 1, 1).getDay();
  const daysInMonth = new Date(yr, mo, 0).getDate();
  const cells = [];
  for (let i = 0; i < firstDayOfWeek; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(`${month}-${String(d).padStart(2, '0')}`);

  const wosByDate = {};
  (calendarData?.work_orders || []).forEach(w => {
    const key = w.due_date || w.reported_at?.slice(0, 10);
    if (key) {
      wosByDate[key] = wosByDate[key] || [];
      wosByDate[key].push(w);
    }
  });
  const schedByDate = {};
  (calendarData?.upcoming_schedules || []).forEach(s => {
    if (s.next_due_date) {
      schedByDate[s.next_due_date] = schedByDate[s.next_due_date] || [];
      schedByDate[s.next_due_date].push(s);
    }
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Header */}
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.6rem', marginBottom: '0.2rem' }}>Preventive Maintenance Planner</h1>
          <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.875rem' }}>
            Recurring PM schedules, compliance tracking, overdue alerts &amp; monthly calendar
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <button className="btn btn-outline" onClick={handleRunScheduler}>
            <Play size={15} /> Auto-Generate Due PMs
          </button>
          <button className="btn btn-primary" onClick={() => setShowCreate(true)}>
            <Plus size={16} /> Add PM Schedule
          </button>
        </div>
      </div>

      {/* Compliance KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1rem' }}>
        <div className="card" style={{ padding: '1.15rem', borderTop: `3px solid ${OM_PRIMARY}` }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>PM Compliance (90d)</div>
          <div style={{ fontSize: '1.65rem', fontWeight: 700, color: (calendarData?.pm_compliance_pct ?? 100) >= 90 ? '#059669' : '#d97706' }}>
            {calendarData?.pm_compliance_pct ?? 100}%
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            {calendarData?.completed_on_time || 0} / {calendarData?.total_due_90d || 0} completed on time
          </div>
        </div>

        <div className="card" style={{ padding: '1.15rem', borderTop: '3px solid #ef4444' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Overdue PMs</div>
          <div style={{ fontSize: '1.65rem', fontWeight: 700, color: (calendarData?.overdue_pms?.length || 0) > 0 ? '#dc2626' : '#059669' }}>
            {calendarData?.overdue_pms?.length || 0}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Past due date &amp; still open</div>
        </div>

        <div className="card" style={{ padding: '1.15rem', borderTop: '3px solid #10b981' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Active Recurring Plans</div>
          <div style={{ fontSize: '1.65rem', fontWeight: 700 }}>{schedules.filter(s => s.is_active).length}</div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Across {plants.length} plant(s)</div>
        </div>
      </div>

      {/* Tabs + Plant Filter */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button className={`btn ${tab === 'calendar' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setTab('calendar')}>
            <Calendar size={15} /> PM Calendar
          </button>
          <button className={`btn ${tab === 'schedules' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setTab('schedules')}>
            Recurring Schedules ({schedules.length})
          </button>
        </div>

        <select className="form-control" style={{ width: 'auto', minWidth: '180px' }} value={plantFilter} onChange={e => setPlantFilter(e.target.value)}>
          <option value="">All Plants</option>
          {plants.map(p => <option key={p.id} value={p.id}>{p.plant_code} – {p.name}</option>)}
        </select>
      </div>

      {tab === 'calendar' ? (
        <div className="card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <button className="btn btn-ghost" onClick={() => shiftMonth(-1)}><ChevronLeft size={18} /></button>
            <h3 style={{ margin: 0 }}>
              {new Date(yr, mo - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}
            </h3>
            <button className="btn btn-ghost" onClick={() => shiftMonth(1)}><ChevronRight size={18} /></button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '0.4rem' }}>
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
              <div key={d} style={{ textAlign: 'center', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', padding: '0.35rem 0' }}>{d}</div>
            ))}
            {cells.map((dateStr, idx) => {
              const dayWos = dateStr ? (wosByDate[dateStr] || []) : [];
              const dayScheds = dateStr ? (schedByDate[dateStr] || []) : [];
              const isToday = dateStr === new Date().toISOString().slice(0, 10);
              return (
                <div key={idx} style={{
                  minHeight: '90px',
                  padding: '0.4rem',
                  borderRadius: '6px',
                  background: dateStr ? (isToday ? '#f5f3ff' : 'var(--surface)') : 'transparent',
                  border: dateStr ? `1px solid ${isToday ? OM_PRIMARY : 'var(--surface-2)'}` : 'none',
                  display: 'flex', flexDirection: 'column', gap: '0.25rem',
                }}>
                  {dateStr && (
                    <div style={{ fontSize: '0.74rem', fontWeight: isToday ? 700 : 500, color: isToday ? OM_PRIMARY : 'var(--text-secondary)' }}>
                      {Number(dateStr.slice(-2))}
                    </div>
                  )}
                  {dayWos.map(w => {
                    const st = WO_STATUS_META[w.status] || WO_STATUS_META.open;
                    return (
                      <div
                        key={`wo-${w.id}`}
                        onClick={() => navigate(`/solar/om/admin/work-orders/${w.id}`)}
                        style={{
                          fontSize: '0.68rem', padding: '0.18rem 0.35rem', borderRadius: 4,
                          background: st.bg, color: st.color, fontWeight: 600, cursor: 'pointer',
                          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                        }}
                        title={`${w.wo_number}: ${w.title} (${w.plant?.plant_code})`}
                      >
                        {w.plant?.plant_code}: {w.title}
                      </div>
                    );
                  })}
                  {dayScheds.map(s => (
                    <div
                      key={`sc-${s.id}`}
                      style={{
                        fontSize: '0.68rem', padding: '0.18rem 0.35rem', borderRadius: 4,
                        background: '#ede9fe', color: '#5b21b6', fontWeight: 600,
                        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                      }}
                      title={`Scheduled: ${s.title} (${s.plant?.plant_code})`}
                    >
                      ⏱ {s.plant?.plant_code}: {s.title}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="card" style={{ padding: '1rem' }}>
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>Plant</th>
                  <th>Schedule &amp; Template</th>
                  <th>Frequency</th>
                  <th>Next Due</th>
                  <th>Assigned To</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={6} style={{ textAlign: 'center', padding: '2rem' }}>Loading...</td></tr>
                ) : schedules.length === 0 ? (
                  <tr><td colSpan={6} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>No PM schedules configured yet.</td></tr>
                ) : schedules.map(s => (
                  <tr key={s.id}>
                    <td style={{ fontWeight: 600 }}>{s.plant?.plant_code} – {s.plant?.name}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{s.title}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{s.template?.code}</div>
                    </td>
                    <td style={{ textTransform: 'capitalize' }}>{s.frequency.replace('_', '-')}</td>
                    <td style={{ fontWeight: 600, color: s.next_due_date < new Date().toISOString().slice(0, 10) ? '#dc2626' : OM_PRIMARY }}>
                      {s.next_due_date}
                    </td>
                    <td>{s.assigned_technician_link?.name || 'Unassigned'}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        <button className="btn btn-outline" style={{ fontSize: '0.72rem', padding: '0.28rem 0.55rem' }} onClick={() => handleGenerateNow(s)}>
                          <Play size={13} /> Generate WO
                        </button>
                        <button className="icon-btn delete" onClick={() => handleDelete(s.id)}><Trash2 size={15} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Schedule Modal */}
      {showCreate && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card" style={{ width: '100%', maxWidth: '560px', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0 }}>Create Recurring PM Schedule</h3>
              <button className="icon-btn" onClick={() => setShowCreate(false)}><X size={20} /></button>
            </div>
            <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div>
                <label className="form-label">Plant *</label>
                <select className="form-control" required value={form.om_plant_id} onChange={e => setForm({ ...form, om_plant_id: e.target.value })}>
                  <option value="">-- Select Plant --</option>
                  {plants.map(p => <option key={p.id} value={p.id}>{p.plant_code} – {p.name}</option>)}
                </select>
              </div>
              <div>
                <label className="form-label">PM Checklist Template *</label>
                <select className="form-control" required value={form.om_pm_template_id} onChange={e => {
                  const tpl = templates.find(t => String(t.id) === e.target.value);
                  setForm({
                    ...form,
                    om_pm_template_id: e.target.value,
                    title: tpl ? tpl.name : form.title,
                    frequency: tpl ? tpl.default_frequency : form.frequency,
                  });
                }}>
                  <option value="">-- Select Template --</option>
                  {templates.map(t => <option key={t.id} value={t.id}>{t.code} – {t.name}</option>)}
                </select>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">Frequency</label>
                  <select className="form-control" value={form.frequency} onChange={e => setForm({ ...form, frequency: e.target.value })}>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                    <option value="quarterly">Quarterly</option>
                    <option value="semi_annual">Semi-Annual</option>
                    <option value="annual">Annual</option>
                  </select>
                </div>
                <div>
                  <label className="form-label">Next Due Date *</label>
                  <input type="date" className="form-control" required value={form.next_due_date} onChange={e => setForm({ ...form, next_due_date: e.target.value })} />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">Lead Days</label>
                  <input type="number" min={0} max={60} className="form-control" value={form.lead_days} onChange={e => setForm({ ...form, lead_days: Number(e.target.value) })} />
                </div>
                <div>
                  <label className="form-label">Default Technician / Crew</label>
                  <select className="form-control" value={form.assigned_technician_link_id} onChange={e => setForm({ ...form, assigned_technician_link_id: e.target.value })}>
                    <option value="">Unassigned</option>
                    {techLinks.filter(t => t.is_active).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.5rem' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowCreate(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Create Schedule'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default OmPmPlanner;
