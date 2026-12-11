import { useState, useEffect, useCallback } from 'react';
import {
  Smartphone, Plus, Copy, RefreshCw, Trash2, Edit2, ExternalLink, X, Check
} from 'lucide-react';
import api from '../../../services/api';
import toast from 'react-hot-toast';
import { OM_PRIMARY } from './omConstants';

const EMPTY_LINK = {
  name: '',
  assignee_type: 'in_house',
  company_name: '',
  contact_name: '',
  contact_phone: '',
  contact_email: '',
  specialization: '',
  is_active: true,
  notes: '',
  plant_ids: [],
};

const OmTechnicianLinks = () => {
  const [links, setLinks] = useState([]);
  const [plants, setPlants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState('');
  const [copiedId, setCopiedId] = useState(null);

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_LINK);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [lRes, pRes] = await Promise.all([
        api.get('/solar/om/technician-links', { params: typeFilter ? { assignee_type: typeFilter } : {} }),
        api.get('/solar/om/plants'),
      ]);
      setLinks(lRes.data || []);
      setPlants(pRes.data || []);
    } catch {
      toast.error('Failed to load technician links');
    } finally {
      setLoading(false);
    }
  }, [typeFilter]);

  useEffect(() => { loadData(); }, [loadData]);

  const getPortalUrl = (token) => `${window.location.origin}/solar/om/tech/${token}`;

  const handleCopy = (link) => {
    navigator.clipboard.writeText(getPortalUrl(link.token));
    setCopiedId(link.id);
    toast.success('Technician portal link copied!');
    setTimeout(() => setCopiedId(null), 2000);
  };

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_LINK);
    setShowModal(true);
  };

  const openEdit = (link) => {
    setEditingId(link.id);
    setForm({
      name: link.name || '',
      assignee_type: link.assignee_type || 'in_house',
      company_name: link.company_name || '',
      contact_name: link.contact_name || '',
      contact_phone: link.contact_phone || '',
      contact_email: link.contact_email || '',
      specialization: link.specialization || '',
      is_active: Boolean(link.is_active),
      notes: link.notes || '',
      plant_ids: (link.plants || []).map(p => p.id),
    });
    setShowModal(true);
  };

  const togglePlant = (pid) => {
    setForm(prev => ({
      ...prev,
      plant_ids: prev.plant_ids.includes(pid)
        ? prev.plant_ids.filter(id => id !== pid)
        : [...prev.plant_ids, pid],
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingId) {
        await api.put(`/solar/om/technician-links/${editingId}`, form);
        toast.success('Technician link updated');
      } else {
        await api.post('/solar/om/technician-links', form);
        toast.success('Technician portal link created');
      }
      setShowModal(false);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerate = async (link) => {
    if (!window.confirm(`Regenerate token for "${link.name}"? The old link will immediately stop working.`)) return;
    try {
      await api.post(`/solar/om/technician-links/${link.id}/regenerate-token`);
      toast.success('New token generated');
      loadData();
    } catch {
      toast.error('Failed to regenerate token');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this technician portal link?')) return;
    try {
      await api.delete(`/solar/om/technician-links/${id}`);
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
          <h1 style={{ fontSize: '1.6rem', marginBottom: '0.2rem' }}>Field Technician &amp; Sub-Contractor Links</h1>
          <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.875rem' }}>
            Isolated no-login mobile portals for in-house O&M technicians and O&M sub-contractors
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <select className="form-control" style={{ width: 'auto' }} value={typeFilter} onChange={e => setTypeFilter(e.target.value)}>
            <option value="">All Assignees</option>
            <option value="in_house">In-House Technicians</option>
            <option value="sub_contractor">O&M Sub-Contractors</option>
          </select>
          <button className="btn btn-primary" onClick={openCreate}>
            <Plus size={16} /> Create Mobile Link
          </button>
        </div>
      </div>

      {loading ? (
        <div className="card" style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>Loading links...</div>
      ) : links.length === 0 ? (
        <div className="card" style={{ padding: '3rem', textAlign: 'center' }}>
          <Smartphone size={36} color={OM_PRIMARY} style={{ margin: '0 auto 0.75rem' }} />
          <h3>No Technician Links Created Yet</h3>
          <p style={{ color: 'var(--text-muted)', maxWidth: '460px', margin: '0.5rem auto 1.25rem' }}>
            Create isolated tokenized mobile links for your in-house field technicians or O&M sub-contractors. They can check in with GPS, upload before/after photos, and report faults without needing an admin login.
          </p>
          <button className="btn btn-primary" onClick={openCreate}><Plus size={16} /> Create First Link</button>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(350px, 1fr))', gap: '1.25rem' }}>
          {links.map(link => (
            <div key={link.id} className="card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem', opacity: link.is_active ? 1 : 0.65 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.2rem' }}>
                    <span style={{
                      fontSize: '0.68rem', fontWeight: 700, padding: '0.12rem 0.5rem', borderRadius: 999,
                      background: link.assignee_type === 'sub_contractor' ? '#fef3c7' : '#ede9fe',
                      color: link.assignee_type === 'sub_contractor' ? '#b45309' : '#6d28d9',
                    }}>
                      {link.assignee_type === 'sub_contractor' ? 'O&M Sub-Contractor' : 'In-House Technician'}
                    </span>
                    <span style={{
                      fontSize: '0.68rem', fontWeight: 700, padding: '0.12rem 0.5rem', borderRadius: 999,
                      background: link.is_active ? '#ecfdf5' : '#f3f4f6',
                      color: link.is_active ? '#059669' : '#6b7280',
                    }}>
                      {link.is_active ? 'Active' : 'Disabled'}
                    </span>
                  </div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem' }}>{link.name}</h3>
                  {link.company_name && <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{link.company_name}</div>}
                </div>
                <div style={{ display: 'flex', gap: '0.2rem' }}>
                  <button className="icon-btn edit" onClick={() => openEdit(link)}><Edit2 size={15} /></button>
                  <button className="icon-btn delete" onClick={() => handleDelete(link.id)}><Trash2 size={15} /></button>
                </div>
              </div>

              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                {link.contact_name && <div>Contact: {link.contact_name} {link.contact_phone ? `(${link.contact_phone})` : ''}</div>}
                <div>Assigned Plants: <strong>{(link.plants || []).map(p => p.plant_code).join(', ') || 'None'}</strong></div>
                <div>Open WOs: <strong>{link.open_work_orders_count || 0}</strong> · Total: {link.total_work_orders_count || 0}</div>
              </div>

              <div style={{
                display: 'flex', gap: '0.4rem', flexWrap: 'wrap',
                paddingTop: '0.75rem', borderTop: '1px solid var(--surface-2)',
              }}>
                <button className="btn btn-primary" style={{ flex: 1, fontSize: '0.78rem', padding: '0.45rem 0.65rem' }} onClick={() => handleCopy(link)}>
                  {copiedId === link.id ? <><Check size={14} /> Copied</> : <><Copy size={14} /> Copy Mobile Link</>}
                </button>
                <a href={getPortalUrl(link.token)} target="_blank" rel="noreferrer" className="btn btn-outline" style={{ fontSize: '0.78rem', padding: '0.45rem 0.65rem' }}>
                  <ExternalLink size={14} /> Open
                </a>
                <button className="btn btn-ghost" title="Regenerate Token" style={{ padding: '0.45rem 0.55rem' }} onClick={() => handleRegenerate(link)}>
                  <RefreshCw size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal */}
      {showModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card" style={{ width: '100%', maxWidth: '580px', maxHeight: '90vh', overflowY: 'auto', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0 }}>{editingId ? 'Edit Technician Link' : 'Create Technician / Sub-Contractor Link'}</h3>
              <button className="icon-btn" onClick={() => setShowModal(false)}><X size={20} /></button>
            </div>
            <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">Display Name / Team *</label>
                  <input type="text" className="form-control" required placeholder="e.g. Kamal Perera / Hambantota Crew A"
                    value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">Assignee Type *</label>
                  <select className="form-control" value={form.assignee_type} onChange={e => setForm({ ...form, assignee_type: e.target.value })}>
                    <option value="in_house">In-House Technician</option>
                    <option value="sub_contractor">O&M Sub-Contractor</option>
                  </select>
                </div>
                <div>
                  <label className="form-label">Company Name (for Sub-Contractors)</label>
                  <input type="text" className="form-control" value={form.company_name} onChange={e => setForm({ ...form, company_name: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">Specialization</label>
                  <input type="text" className="form-control" placeholder="e.g. Electrical / Sungrow / Civil"
                    value={form.specialization} onChange={e => setForm({ ...form, specialization: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">Contact Person</label>
                  <input type="text" className="form-control" value={form.contact_name} onChange={e => setForm({ ...form, contact_name: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">Phone</label>
                  <input type="text" className="form-control" value={form.contact_phone} onChange={e => setForm({ ...form, contact_phone: e.target.value })} />
                </div>
              </div>

              <div>
                <label className="form-label">Assigned Plants (Isolated Access)</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', padding: '0.65rem', background: 'var(--surface)', borderRadius: 'var(--radius-md)' }}>
                  {plants.length === 0 ? (
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No plants registered yet.</span>
                  ) : plants.map(p => {
                    const checked = form.plant_ids.includes(p.id);
                    return (
                      <label key={p.id} style={{
                        display: 'inline-flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer',
                        padding: '0.35rem 0.65rem', borderRadius: 999, fontSize: '0.8rem',
                        background: checked ? OM_PRIMARY : 'var(--white)',
                        color: checked ? '#fff' : 'var(--text-primary)',
                        border: `1px solid ${checked ? OM_PRIMARY : 'var(--surface-2)'}`,
                      }}>
                        <input type="checkbox" style={{ display: 'none' }} checked={checked} onChange={() => togglePlant(p.id)} />
                        {p.plant_code} – {p.name}
                      </label>
                    );
                  })}
                </div>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.85rem', cursor: 'pointer' }}>
                <input type="checkbox" checked={form.is_active} onChange={e => setForm({ ...form, is_active: e.target.checked })} />
                Link Active
              </label>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save Link'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default OmTechnicianLinks;
