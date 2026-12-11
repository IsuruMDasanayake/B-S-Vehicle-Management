import { useState, useEffect, useCallback } from 'react';
import { ClipboardList, Plus, Edit2, Trash2, X, Camera, CheckSquare } from 'lucide-react';
import api from '../../../services/api';
import toast from 'react-hot-toast';
import { OM_PRIMARY } from './omConstants';

const FREQUENCIES = [
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'semi_annual', label: 'Semi-Annual' },
  { value: 'annual', label: 'Annual' },
];

const COMPONENT_TYPES = [
  { value: 'pv_modules', label: 'PV Modules' },
  { value: 'cleaning', label: 'Module Cleaning' },
  { value: 'mounting', label: 'Mounting Structures' },
  { value: 'combiner_box', label: 'DC Combiner / String Boxes' },
  { value: 'inverter', label: 'Inverters' },
  { value: 'transformer', label: 'Transformers & MV Switchgear' },
  { value: 'earthing', label: 'Earthing & Lightning' },
  { value: 'weather_station', label: 'Weather Station & Pyranometer' },
  { value: 'thermography', label: 'IR Thermography' },
  { value: 'civil_security', label: 'Security & Civil' },
];

const EMPTY_FORM = {
  code: '',
  name: '',
  component_type: 'inverter',
  default_frequency: 'quarterly',
  estimated_duration_hours: 2,
  description: '',
  is_active: true,
  items: [
    { title: '', input_type: 'pass_fail_na', unit: '', min_value: '', max_value: '', is_photo_required: false },
  ],
};

const OmPmTemplates = () => {
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/solar/om/pm-templates');
      setTemplates(res.data || []);
    } catch {
      toast.error('Failed to load PM templates');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadTemplates(); }, [loadTemplates]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowModal(true);
  };

  const openEdit = (tpl) => {
    setEditingId(tpl.id);
    setForm({
      code: tpl.code,
      name: tpl.name,
      component_type: tpl.component_type,
      default_frequency: tpl.default_frequency,
      estimated_duration_hours: tpl.estimated_duration_hours || 2,
      description: tpl.description || '',
      is_active: Boolean(tpl.is_active),
      items: (tpl.items || []).map(i => ({
        title: i.title,
        input_type: i.input_type || 'pass_fail_na',
        unit: i.unit || '',
        min_value: i.min_value ?? '',
        max_value: i.max_value ?? '',
        is_photo_required: Boolean(i.is_photo_required),
      })),
    });
    setShowModal(true);
  };

  const addItem = () => {
    setForm(f => ({
      ...f,
      items: [...f.items, { title: '', input_type: 'pass_fail_na', unit: '', min_value: '', max_value: '', is_photo_required: false }],
    }));
  };

  const updateItem = (idx, field, value) => {
    setForm(f => ({
      ...f,
      items: f.items.map((it, i) => (i === idx ? { ...it, [field]: value } : it)),
    }));
  };

  const removeItem = (idx) => {
    setForm(f => ({ ...f, items: f.items.filter((_, i) => i !== idx) }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        items: form.items.filter(i => i.title.trim()).map(i => ({
          ...i,
          min_value: i.min_value === '' ? null : Number(i.min_value),
          max_value: i.max_value === '' ? null : Number(i.max_value),
        })),
      };
      if (editingId) {
        await api.put(`/solar/om/pm-templates/${editingId}`, payload);
        toast.success('PM template updated');
      } else {
        await api.post('/solar/om/pm-templates', payload);
        toast.success('PM template created');
      }
      setShowModal(false);
      loadTemplates();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save template');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this PM template?')) return;
    try {
      await api.delete(`/solar/om/pm-templates/${id}`);
      toast.success('Template deleted');
      loadTemplates();
    } catch {
      toast.error('Delete failed');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.6rem', marginBottom: '0.2rem' }}>PM Template Library</h1>
          <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.875rem' }}>
            IEC 62446-2 preventive maintenance checklists with Pass/Fail/N/A and acceptable numeric ranges
          </p>
        </div>
        <button className="btn btn-primary" onClick={openCreate}>
          <Plus size={16} /> New PM Template
        </button>
      </div>

      {loading ? (
        <div className="card" style={{ padding: '2.5rem', textAlign: 'center' }}>Loading PM templates...</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: '1.25rem' }}>
          {templates.map(tpl => (
            <div key={tpl.id} className="card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem', borderTop: `3px solid ${OM_PRIMARY}` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.2rem' }}>
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, color: OM_PRIMARY }}>{tpl.code}</span>
                    <span style={{ fontSize: '0.68rem', fontWeight: 700, padding: '0.12rem 0.5rem', borderRadius: 999, background: '#ede9fe', color: '#6d28d9', textTransform: 'capitalize' }}>
                      {tpl.default_frequency.replace('_', '-')}
                    </span>
                  </div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem' }}>{tpl.name}</h3>
                </div>
                <div style={{ display: 'flex', gap: '0.2rem' }}>
                  <button className="icon-btn edit" onClick={() => openEdit(tpl)}><Edit2 size={15} /></button>
                  <button className="icon-btn delete" onClick={() => handleDelete(tpl.id)}><Trash2 size={15} /></button>
                </div>
              </div>

              {tpl.description && (
                <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }}>{tpl.description}</p>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', background: 'var(--surface)', padding: '0.75rem', borderRadius: 'var(--radius-md)' }}>
                {(tpl.items || []).map(item => (
                  <div key={item.id} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.45rem', fontSize: '0.79rem' }}>
                    <CheckSquare size={14} color={OM_PRIMARY} style={{ marginTop: 2, flexShrink: 0 }} />
                    <div style={{ flex: 1 }}>
                      <span>{item.title}</span>
                      {item.input_type === 'numeric' && (
                        <span style={{ marginLeft: '0.4rem', fontSize: '0.7rem', fontWeight: 700, color: '#0284c7' }}>
                          [{item.min_value ?? '—'}–{item.max_value ?? '—'} {item.unit || ''}]
                        </span>
                      )}
                      {item.is_photo_required && (
                        <Camera size={12} color="#f59e0b" style={{ marginLeft: '0.35rem', verticalAlign: 'middle' }} />
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-muted)', paddingTop: '0.5rem', borderTop: '1px solid var(--surface-2)' }}>
                <span>Est. {tpl.estimated_duration_hours}h</span>
                <span>{tpl.items?.length || 0} checklist items · {tpl.schedules_count || 0} active schedules</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal */}
      {showModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card" style={{ width: '100%', maxWidth: '760px', maxHeight: '90vh', overflowY: 'auto', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0 }}>{editingId ? 'Edit PM Template' : 'New PM Checklist Template'}</h3>
              <button className="icon-btn" onClick={() => setShowModal(false)}><X size={20} /></button>
            </div>
            <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">Code *</label>
                  <input type="text" className="form-control" required placeholder="PM-INV-Q" value={form.code} onChange={e => setForm({ ...form, code: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">Template Name *</label>
                  <input type="text" className="form-control" required placeholder="Inverter Quarterly Service" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">Component</label>
                  <select className="form-control" value={form.component_type} onChange={e => setForm({ ...form, component_type: e.target.value })}>
                    {COMPONENT_TYPES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label">Default Frequency</label>
                  <select className="form-control" value={form.default_frequency} onChange={e => setForm({ ...form, default_frequency: e.target.value })}>
                    {FREQUENCIES.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label">Est. Hours</label>
                  <input type="number" step="0.5" className="form-control" value={form.estimated_duration_hours} onChange={e => setForm({ ...form, estimated_duration_hours: e.target.value })} />
                </div>
              </div>

              <div>
                <label className="form-label">Description</label>
                <textarea className="form-control" rows={2} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                  <label className="form-label" style={{ margin: 0 }}>Checklist Items</label>
                  <button type="button" className="btn btn-outline" style={{ fontSize: '0.75rem', padding: '0.25rem 0.6rem' }} onClick={addItem}>
                    <Plus size={14} /> Add Step
                  </button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  {form.items.map((it, idx) => (
                    <div key={idx} style={{ padding: '0.7rem', background: 'var(--surface)', borderRadius: 8, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <input type="text" className="form-control" placeholder={`Step ${idx + 1} instruction...`} required
                          value={it.title} onChange={e => updateItem(idx, 'title', e.target.value)} />
                        <select className="form-control" style={{ width: '150px' }} value={it.input_type} onChange={e => updateItem(idx, 'input_type', e.target.value)}>
                          <option value="pass_fail_na">Pass / Fail / NA</option>
                          <option value="numeric">Measured Value</option>
                          <option value="text">Text Note</option>
                        </select>
                        <button type="button" className="icon-btn delete" onClick={() => removeItem(idx)}><Trash2 size={15} /></button>
                      </div>
                      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                        {it.input_type === 'numeric' && (
                          <>
                            <input type="text" className="form-control" style={{ width: '90px' }} placeholder="Unit (Ω)" value={it.unit} onChange={e => updateItem(idx, 'unit', e.target.value)} />
                            <input type="number" step="0.01" className="form-control" style={{ width: '110px' }} placeholder="Min" value={it.min_value} onChange={e => updateItem(idx, 'min_value', e.target.value)} />
                            <input type="number" step="0.01" className="form-control" style={{ width: '110px' }} placeholder="Max" value={it.max_value} onChange={e => updateItem(idx, 'max_value', e.target.value)} />
                          </>
                        )}
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.78rem', cursor: 'pointer' }}>
                          <input type="checkbox" checked={it.is_photo_required} onChange={e => updateItem(idx, 'is_photo_required', e.target.checked)} />
                          Photo required
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save Template'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default OmPmTemplates;
