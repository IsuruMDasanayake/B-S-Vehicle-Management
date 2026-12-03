import { useState, useEffect, useCallback } from 'react';
import {
  Plus, Copy, RefreshCw, Edit2, Trash2, Check, X, Building2, HardHat,
  FolderKanban, ExternalLink, ShieldCheck, ClipboardList
} from 'lucide-react';
import api from '../../../services/api';
import toast from 'react-hot-toast';
import ConfirmDeleteModal from '../../../components/ui/ConfirmDeleteModal';

const SolarSupervisors = () => {
  const [activeTab, setActiveTab] = useState('subcontractors'); // 'subcontractors' | 'site_supervisors'
  const [sites, setSites] = useState([]);
  const [projects, setProjects] = useState([]);
  const [uploadLinks, setUploadLinks] = useState([]);
  const [siteFilter, setSiteFilter] = useState('');
  const [loading, setLoading] = useState(true);

  // Modal state for Create / Edit Sub-Contractor Link
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingLink, setEditingLink] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [linkToDelete, setLinkToDelete] = useState(null);

  const [formData, setFormData] = useState({
    solar_site_id: '',
    name: '',
    contact_name: '',
    contact_phone: '',
    project_ids: [],
    is_active: true,
    notes: '',
  });

  const fetchAll = useCallback(async () => {
    try {
      const [sitesRes, projectsRes, linksRes] = await Promise.all([
        api.get('/solar/sites'),
        api.get('/solar/projects'),
        api.get('/solar/upload-links'),
      ]);
      setSites(sitesRes.data || []);
      setProjects(projectsRes.data || []);
      setUploadLinks(linksRes.data || []);
    } catch {
      toast.error('Failed to load upload links data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const copyToClipboard = (token) => {
    const url = `${window.location.origin}/upload/${token}`;
    navigator.clipboard.writeText(url);
    toast.success('Upload link copied to clipboard!');
  };

  const regenerateSiteToken = async (siteId) => {
    if (!window.confirm('Are you sure? The previous site supervisor link will immediately stop working!')) return;
    try {
      await api.post(`/solar/sites/${siteId}/regenerate-token`);
      toast.success('Site supervisor upload link regenerated!');
      fetchAll();
    } catch {
      toast.error('Failed to regenerate site token');
    }
  };

  const regenerateSubcontractorToken = async (linkId) => {
    if (!window.confirm('Are you sure? This sub-contractor’s previous upload link will immediately stop working!')) return;
    try {
      await api.post(`/solar/upload-links/${linkId}/regenerate-token`);
      toast.success('Sub-contractor upload link regenerated!');
      fetchAll();
    } catch {
      toast.error('Failed to regenerate sub-contractor link');
    }
  };

  const toggleSubcontractorActive = async (link) => {
    try {
      await api.put(`/solar/upload-links/${link.id}`, { is_active: !link.is_active });
      toast.success(link.is_active ? 'Link paused / deactivated' : 'Link activated');
      fetchAll();
    } catch {
      toast.error('Failed to update link status');
    }
  };

  const openModal = (link = null) => {
    if (link) {
      setEditingLink(link);
      setFormData({
        solar_site_id: String(link.solar_site_id),
        name: link.name || '',
        contact_name: link.contact_name || '',
        contact_phone: link.contact_phone || '',
        project_ids: (link.projects || []).map(p => p.id),
        is_active: link.is_active === true || link.is_active === 1,
        notes: link.notes || '',
      });
    } else {
      setEditingLink(null);
      const defaultSiteId = siteFilter || (sites[0]?.id ? String(sites[0].id) : '');
      setFormData({
        solar_site_id: defaultSiteId,
        name: '',
        contact_name: '',
        contact_phone: '',
        project_ids: [],
        is_active: true,
        notes: '',
      });
    }
    setIsModalOpen(true);
  };

  const siteProjectsForModal = projects.filter(
    p => String(p.solar_site_id) === String(formData.solar_site_id)
  );

  const handleSiteChangeInModal = (newSiteId) => {
    setFormData(prev => ({
      ...prev,
      solar_site_id: newSiteId,
      project_ids: [],
    }));
  };

  const toggleProjectSelection = (projectId) => {
    setFormData(prev => {
      const exists = prev.project_ids.includes(projectId);
      return {
        ...prev,
        project_ids: exists
          ? prev.project_ids.filter(id => id !== projectId)
          : [...prev.project_ids, projectId],
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.solar_site_id) {
      return toast.error('Please select a site.');
    }
    if (!formData.name.trim()) {
      return toast.error('Please enter the sub-contractor name.');
    }
    if (formData.project_ids.length === 0) {
      return toast.error('Please assign at least one project to this sub-contractor.');
    }

    setIsSubmitting(true);
    try {
      const payload = {
        solar_site_id: Number(formData.solar_site_id),
        name: formData.name.trim(),
        contact_name: formData.contact_name.trim() || null,
        contact_phone: formData.contact_phone.trim() || null,
        project_ids: formData.project_ids,
        is_active: formData.is_active,
        notes: formData.notes.trim() || null,
      };

      if (editingLink) {
        await api.put(`/solar/upload-links/${editingLink.id}`, payload);
        toast.success('Sub-contractor link updated!');
      } else {
        await api.post('/solar/upload-links', payload);
        toast.success('Sub-contractor link created!');
      }
      setIsModalOpen(false);
      fetchAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save sub-contractor link');
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredLinks = siteFilter
    ? uploadLinks.filter(l => String(l.solar_site_id) === String(siteFilter))
    : uploadLinks;

  const filteredSites = siteFilter
    ? sites.filter(s => String(s.id) === String(siteFilter))
    : sites;

  if (loading) {
    return <div style={{ padding: '2rem', color: 'var(--text-muted)' }}>Loading upload links...</div>;
  }

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
        <div>
          <h2 style={{ margin: '0 0 0.4rem 0' }}>Supervisor &amp; Sub-Contractor Upload Links</h2>
          <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.9rem', maxWidth: '720px' }}>
            Manage all public field portal links centrally. <strong>Sub-Contractor links</strong> are strictly isolated to assigned project(s) for <strong>Milestones only</strong>, while <strong>Site Supervisor links</strong> are dedicated to site-wide <strong>Daily Updates only</strong>.
          </p>
        </div>

        <button
          className="btn btn-primary"
          onClick={() => openModal()}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}
        >
          <Plus size={17} /> Create Sub-Contractor Link
        </button>
      </div>

      {/* Tabs + Site Filter Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.75rem' }}>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setActiveTab('subcontractors')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.55rem 1rem',
              borderRadius: 'var(--radius)',
              border: 'none',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: '0.88rem',
              background: activeTab === 'subcontractors' ? 'var(--primary)' : 'var(--surface-2)',
              color: activeTab === 'subcontractors' ? '#fff' : 'var(--text-muted)',
            }}
          >
            <HardHat size={16} />
            Sub-Contractor Links (Milestones)
            <span style={{
              fontSize: '0.72rem',
              padding: '0.1rem 0.45rem',
              borderRadius: '999px',
              background: activeTab === 'subcontractors' ? 'rgba(255,255,255,0.22)' : 'var(--border)',
              color: activeTab === 'subcontractors' ? '#fff' : 'var(--text)',
            }}>
              {filteredLinks.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('site_supervisors')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.55rem 1rem',
              borderRadius: 'var(--radius)',
              border: 'none',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: '0.88rem',
              background: activeTab === 'site_supervisors' ? '#059669' : 'var(--surface-2)',
              color: activeTab === 'site_supervisors' ? '#fff' : 'var(--text-muted)',
            }}
          >
            <ClipboardList size={16} />
            Site Supervisor Links (Daily Updates)
            <span style={{
              fontSize: '0.72rem',
              padding: '0.1rem 0.45rem',
              borderRadius: '999px',
              background: activeTab === 'site_supervisors' ? 'rgba(255,255,255,0.22)' : 'var(--border)',
              color: activeTab === 'site_supervisors' ? '#fff' : 'var(--text)',
            }}>
              {filteredSites.length}
            </span>
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 500 }}>Filter Site:</span>
          <select
            className="form-control"
            value={siteFilter}
            onChange={(e) => setSiteFilter(e.target.value)}
            style={{ minWidth: '200px', padding: '0.4rem 0.75rem', fontSize: '0.85rem' }}
          >
            <option value="">All Sites ({sites.length})</option>
            {sites.map(s => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════
          TAB 1: SUB-CONTRACTOR LINKS (Milestones Only, Isolated per Link)
      ═══════════════════════════════════════════════════════════════════ */}
      {activeTab === 'subcontractors' && (
        <div>
          {filteredLinks.length === 0 ? (
            <div className="card" style={{ padding: '3rem 1.5rem', textAlign: 'center', border: '1px dashed var(--border)' }}>
              <HardHat size={38} style={{ color: 'var(--text-muted)', opacity: 0.45, marginBottom: '0.75rem' }} />
              <h3 style={{ margin: '0 0 0.35rem 0', fontSize: '1.05rem' }}>No Sub-Contractor Links Yet</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', maxWidth: '480px', margin: '0 auto 1.25rem' }}>
                Create unique upload links for each sub-contractor and assign one or more projects under a site. Each contractor will only see their assigned projects and their own uploads.
              </p>
              <button className="btn btn-primary" onClick={() => openModal()} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                <Plus size={16} /> Create First Sub-Contractor Link
              </button>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: '1.25rem', gridTemplateColumns: 'repeat(auto-fill, minmax(400px, 1fr))' }}>
              {filteredLinks.map(link => {
                const uploadUrl = `${window.location.origin}/upload/${link.token}`;
                const isActive = link.is_active === true || link.is_active === 1;
                return (
                  <div
                    key={link.id}
                    className="card"
                    style={{
                      padding: '1.4rem',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '1rem',
                      opacity: isActive ? 1 : 0.72,
                      borderTop: `3px solid ${isActive ? 'var(--primary)' : '#94a3b8'}`,
                    }}
                  >
                    {/* Top Row */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.3rem' }}>
                          <h3 style={{ margin: 0, fontSize: '1.05rem' }}>{link.name}</h3>
                          <span style={{
                            padding: '0.15rem 0.55rem',
                            borderRadius: '999px',
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            background: isActive ? 'rgba(34,197,94,0.12)' : 'rgba(100,116,139,0.12)',
                            color: isActive ? '#16a34a' : '#64748b',
                          }}>
                            {isActive ? 'Active' : 'Paused'}
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontWeight: 600, color: 'var(--text)' }}>
                            <Building2 size={13} /> {link.site?.name || 'Site'}
                          </span>
                          {link.contact_name && <span>· {link.contact_name}</span>}
                          {link.contact_phone && <span>({link.contact_phone})</span>}
                        </div>
                      </div>

                      <span style={{
                        padding: '0.2rem 0.55rem',
                        borderRadius: '6px',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        background: 'rgba(2,132,199,0.1)',
                        color: '#0284c7',
                        whiteSpace: 'nowrap',
                      }}>
                        Milestones Only
                      </span>
                    </div>

                    {/* Assigned Projects */}
                    <div>
                      <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '0.4rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                          <FolderKanban size={13} /> Assigned Projects ({link.projects?.length || 0})
                        </span>
                        <span style={{ fontSize: '0.72rem' }}>
                          {link.batches_count || 0} batch upload{link.batches_count === 1 ? '' : 's'}
                        </span>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                        {(link.projects || []).map(proj => (
                          <span
                            key={proj.id}
                            style={{
                              padding: '0.25rem 0.6rem',
                              borderRadius: '6px',
                              fontSize: '0.78rem',
                              fontWeight: 600,
                              background: 'var(--surface-2)',
                              border: '1px solid var(--border)',
                              color: 'var(--text)',
                            }}
                          >
                            {proj.name}
                          </span>
                        ))}
                        {(!link.projects || link.projects.length === 0) && (
                          <span style={{ fontSize: '0.78rem', color: '#ef4444', fontStyle: 'italic' }}>No projects assigned</span>
                        )}
                      </div>
                    </div>

                    {link.notes && (
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', background: 'var(--surface-2)', padding: '0.5rem 0.7rem', borderRadius: '6px' }}>
                        {link.notes}
                      </div>
                    )}

                    {/* Public Upload Link */}
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '0.35rem' }}>
                        Unique Sub-Contractor Portal Link
                      </label>
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        background: 'var(--surface-2)',
                        padding: '0.45rem 0.65rem',
                        borderRadius: 'var(--radius)',
                        border: '1px solid var(--border)',
                      }}>
                        <input
                          type="text"
                          readOnly
                          value={uploadUrl}
                          style={{
                            flex: 1,
                            background: 'transparent',
                            border: 'none',
                            outline: 'none',
                            color: 'var(--text)',
                            fontSize: '0.82rem',
                            minWidth: 0,
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => copyToClipboard(link.token)}
                          className="btn btn-ghost"
                          style={{ padding: '0.25rem 0.5rem', minHeight: 'unset', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                          title="Copy Link"
                        >
                          <Copy size={13} /> Copy
                        </button>
                        <a
                          href={uploadUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-ghost"
                          style={{ padding: '0.25rem 0.4rem', minHeight: 'unset', color: 'var(--primary)' }}
                          title="Open Portal"
                        >
                          <ExternalLink size={14} />
                        </a>
                      </div>
                    </div>

                    {/* Footer Actions */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', borderTop: '1px solid var(--border)', paddingTop: '0.85rem' }}>
                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        <button
                          type="button"
                          onClick={() => openModal(link)}
                          className="btn btn-ghost"
                          style={{ fontSize: '0.8rem', padding: '0.35rem 0.6rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: 'var(--primary)' }}
                        >
                          <Edit2 size={14} /> Edit / Projects
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleSubcontractorActive(link)}
                          className="btn btn-ghost"
                          style={{ fontSize: '0.8rem', padding: '0.35rem 0.6rem', color: isActive ? '#d97706' : '#16a34a' }}
                        >
                          {isActive ? 'Pause' : 'Activate'}
                        </button>
                      </div>

                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        <button
                          type="button"
                          onClick={() => regenerateSubcontractorToken(link.id)}
                          className="btn btn-ghost"
                          style={{ fontSize: '0.78rem', padding: '0.35rem 0.55rem', color: '#f59e0b', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                          title="Revoke old link & generate a new token"
                        >
                          <RefreshCw size={13} /> Regenerate
                        </button>
                        <button
                          type="button"
                          onClick={() => setLinkToDelete(link)}
                          className="btn btn-ghost"
                          style={{ fontSize: '0.78rem', padding: '0.35rem 0.55rem', color: '#ef4444' }}
                          title="Delete Link"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════
          TAB 2: SITE SUPERVISOR LINKS (Daily Updates Only, 1 per Site)
      ═══════════════════════════════════════════════════════════════════ */}
      {activeTab === 'site_supervisors' && (
        <div style={{ display: 'grid', gap: '1.5rem', gridTemplateColumns: 'repeat(auto-fill, minmax(400px, 1fr))' }}>
          {filteredSites.map(site => {
            const uploadUrl = `${window.location.origin}/upload/${site.supervisor_token}`;
            return (
              <div key={site.id} className="card" style={{ padding: '1.5rem', borderTop: '3px solid #059669' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem', gap: '0.75rem' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.3rem', flexWrap: 'wrap' }}>
                      <h3 style={{ margin: 0 }}>{site.name}</h3>
                      <span style={{
                        padding: '0.15rem 0.55rem',
                        borderRadius: '999px',
                        fontSize: '0.72rem',
                        fontWeight: 600,
                        background: site.is_active ? 'rgba(34,197,94,0.1)' : 'rgba(100,116,139,0.1)',
                        color: site.is_active ? '#22c55e' : '#64748b',
                      }}>
                        {site.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    {site.location && (
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>📍 {site.location}</div>
                    )}
                  </div>
                  <span style={{
                    padding: '0.2rem 0.55rem',
                    borderRadius: '6px',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    background: 'rgba(5,150,105,0.1)',
                    color: '#059669',
                    whiteSpace: 'nowrap',
                  }}>
                    Daily Updates Only
                  </span>
                </div>

                <div style={{ marginBottom: '1rem' }}>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '0.4rem' }}>
                    Site Supervisor Public Link
                  </label>
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    background: 'var(--surface-2)',
                    padding: '0.45rem 0.65rem',
                    borderRadius: 'var(--radius)',
                    border: '1px solid var(--border)',
                  }}>
                    <input
                      type="text"
                      readOnly
                      value={uploadUrl}
                      style={{
                        flex: 1,
                        background: 'transparent',
                        border: 'none',
                        outline: 'none',
                        color: 'var(--text)',
                        fontSize: '0.84rem',
                        minWidth: 0,
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => copyToClipboard(site.supervisor_token)}
                      className="btn btn-ghost"
                      style={{ padding: '0.25rem 0.5rem', minHeight: 'unset', fontSize: '0.82rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                    >
                      <Copy size={13} /> Copy
                    </button>
                    <a
                      href={uploadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-ghost"
                      style={{ padding: '0.25rem 0.4rem', minHeight: 'unset', color: '#059669' }}
                      title="Open Portal"
                    >
                      <ExternalLink size={14} />
                    </a>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border)', paddingTop: '0.9rem' }}>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    Milestones hidden · Daily site reports enabled
                  </span>
                  <button
                    type="button"
                    onClick={() => regenerateSiteToken(site.id)}
                    className="btn btn-ghost"
                    style={{ color: '#ef4444', fontSize: '0.82rem', padding: '0.4rem 0.6rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
                  >
                    <RefreshCw size={13} /> Revoke &amp; Regenerate
                  </button>
                </div>
              </div>
            );
          })}

          {filteredSites.length === 0 && (
            <div style={{ gridColumn: '1 / -1', padding: '3rem', textAlign: 'center', color: 'var(--text-muted)', background: 'var(--surface)', borderRadius: 'var(--radius)', border: '1px dashed var(--border)' }}>
              No sites available. Please create a site first.
            </div>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════
          MODAL: CREATE / EDIT SUB-CONTRACTOR LINK
      ═══════════════════════════════════════════════════════════════════ */}
      {isModalOpen && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 1050, padding: '1rem', backdropFilter: 'blur(2px)',
        }}>
          <div className="card" style={{ width: '100%', maxWidth: '580px', maxHeight: '90vh', overflowY: 'auto', padding: '1.75rem', position: 'relative' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.75rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.2rem' }}>
                  {editingLink ? 'Edit Sub-Contractor Link' : 'Create Sub-Contractor Upload Link'}
                </h3>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Assign one or more projects under a site — contractor only sees assigned projects &amp; their own uploads.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="btn btn-ghost"
                style={{ padding: '0.35rem' }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
              <div className="form-group">
                <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 600, fontSize: '0.88rem' }}>
                  Site *
                </label>
                <select
                  className="form-control"
                  value={formData.solar_site_id}
                  onChange={(e) => handleSiteChangeInModal(e.target.value)}
                  required
                  style={{ width: '100%' }}
                >
                  <option value="">-- Select Site --</option>
                  {sites.map(s => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 600, fontSize: '0.88rem' }}>
                  Sub-Contractor / Team Name *
                </label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="e.g. ABC Civil Engineering (Lot 1 & 2)"
                  value={formData.name}
                  onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                  required
                  style={{ width: '100%' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
                <div className="form-group">
                  <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 600, fontSize: '0.85rem' }}>
                    Contact Person (Optional)
                  </label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. Mr. Nimal"
                    value={formData.contact_name}
                    onChange={(e) => setFormData(prev => ({ ...prev, contact_name: e.target.value }))}
                    style={{ width: '100%' }}
                  />
                </div>
                <div className="form-group">
                  <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 600, fontSize: '0.85rem' }}>
                    Phone (Optional)
                  </label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. 077-1234567"
                    value={formData.contact_phone}
                    onChange={(e) => setFormData(prev => ({ ...prev, contact_phone: e.target.value }))}
                    style={{ width: '100%' }}
                  />
                </div>
              </div>

              {/* Project Multi-Select Checkboxes */}
              <div style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
                  <label style={{ fontWeight: 700, fontSize: '0.88rem', margin: 0 }}>
                    Assign Projects * ({formData.project_ids.length} selected)
                  </label>
                  {siteProjectsForModal.length > 0 && (
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button
                        type="button"
                        onClick={() => setFormData(prev => ({ ...prev, project_ids: siteProjectsForModal.map(p => p.id) }))}
                        style={{ background: 'none', border: 'none', color: 'var(--primary)', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', padding: 0 }}
                      >
                        Select All
                      </button>
                      <span style={{ color: 'var(--text-muted)' }}>·</span>
                      <button
                        type="button"
                        onClick={() => setFormData(prev => ({ ...prev, project_ids: [] }))}
                        style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', padding: 0 }}
                      >
                        Clear
                      </button>
                    </div>
                  )}
                </div>

                {!formData.solar_site_id ? (
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                    Choose a site above to view its projects.
                  </div>
                ) : siteProjectsForModal.length === 0 ? (
                  <div style={{ fontSize: '0.82rem', color: '#ef4444', fontStyle: 'italic' }}>
                    No projects exist under this site yet. Create projects first in Solar Projects.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', maxHeight: '200px', overflowY: 'auto' }}>
                    {siteProjectsForModal.map(proj => {
                      const checked = formData.project_ids.includes(proj.id);
                      return (
                        <label
                          key={proj.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '0.6rem',
                            padding: '0.55rem 0.75rem',
                            borderRadius: '6px',
                            cursor: 'pointer',
                            background: checked ? 'rgba(2,132,199,0.08)' : 'var(--surface)',
                            border: checked ? '1px solid rgba(2,132,199,0.4)' : '1px solid var(--border)',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleProjectSelection(proj.id)}
                              style={{ width: '16px', height: '16px', accentColor: 'var(--primary)' }}
                            />
                            <div>
                              <div style={{ fontWeight: 600, fontSize: '0.86rem' }}>{proj.name}</div>
                              {proj.client_name && (
                                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{proj.client_name}</div>
                              )}
                            </div>
                          </div>
                          <span style={{
                            fontSize: '0.7rem',
                            fontWeight: 600,
                            padding: '0.12rem 0.45rem',
                            borderRadius: '999px',
                            background: proj.status === 'active' ? 'rgba(34,197,94,0.12)' : 'rgba(148,163,184,0.15)',
                            color: proj.status === 'active' ? '#16a34a' : '#64748b',
                            textTransform: 'capitalize',
                          }}>
                            {proj.status}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="form-group">
                <label style={{ display: 'block', marginBottom: '0.4rem', fontWeight: 600, fontSize: '0.85rem' }}>
                  Notes (Optional)
                </label>
                <textarea
                  className="form-control"
                  rows={2}
                  placeholder="e.g. Responsible for PV installation milestones on Lots 1 & 2"
                  value={formData.notes}
                  onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
                  style={{ width: '100%', resize: 'vertical' }}
                />
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.88rem', fontWeight: 500 }}>
                <input
                  type="checkbox"
                  checked={formData.is_active}
                  onChange={(e) => setFormData(prev => ({ ...prev, is_active: e.target.checked }))}
                  style={{ width: '17px', height: '17px', accentColor: 'var(--primary)' }}
                />
                <span>Link is Active</span>
              </label>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', borderTop: '1px solid var(--border)', paddingTop: '1rem' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setIsModalOpen(false)} disabled={isSubmitting}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={isSubmitting} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Check size={16} />
                  {isSubmitting ? 'Saving...' : (editingLink ? 'Save Changes' : 'Generate Link')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={!!linkToDelete}
        onClose={() => setLinkToDelete(null)}
        onDeleted={() => {
          setLinkToDelete(null);
          fetchAll();
        }}
        endpoint={`/solar/upload-links/${linkToDelete?.id}`}
        itemName={`Sub-Contractor Link "${linkToDelete?.name}"`}
      />
    </div>
  );
};

export default SolarSupervisors;
