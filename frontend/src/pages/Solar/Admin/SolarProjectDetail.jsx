import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../../../services/api';
import toast from 'react-hot-toast';
import useAuthStore from '../../../store/authStore';
import ConfirmDeleteModal from '../../../components/ui/ConfirmDeleteModal';
import { ChevronDown, ChevronUp, MinusCircle, Edit3, Layers, BarChart2, CheckCircle, Clock, Plus, Trash2 } from 'lucide-react';

const CATEGORY_THEMES = {
  'PV Installation': { color: '#0284c7', bg: 'rgba(2, 132, 199, 0.08)', border: '#38bdf8', icon: '☀️' },
  'Inverter Installation': { color: '#7c3aed', bg: 'rgba(124, 58, 237, 0.08)', border: '#a78bfa', icon: '⚡' },
  'Earthing & Lightning': { color: '#d97706', bg: 'rgba(217, 119, 6, 0.08)', border: '#fbbf24', icon: '🛡️' },
  'AC Electrical Works': { color: '#2563eb', bg: 'rgba(37, 99, 235, 0.08)', border: '#60a5fa', icon: '🔌' },
  'HT Installation': { color: '#dc2626', bg: 'rgba(220, 38, 38, 0.08)', border: '#f87171', icon: '🏭' },
  'Mobilisation & Acceptance': { color: '#059669', bg: 'rgba(5, 150, 105, 0.08)', border: '#34d399', icon: '📋' },
};

const SolarProjectDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedImage, setSelectedImage] = useState(null); // { image, images, currentIndex }
  
  const user = useAuthStore(state => state.user);
  const isSuperAdmin = user?.role === 'super_admin' || user?.roles?.includes('super_admin');
  
  const [deleteModal, setDeleteModal] = useState({ isOpen: false, batchId: null });
  const [editModal, setEditModal] = useState({ isOpen: false, batch: null });
  const [editFormData, setEditFormData] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [uploadingMore, setUploadingMore] = useState(false);
  
  const [expandedSections, setExpandedSections] = useState({});
  const [templates, setTemplates] = useState([]);
  const [dailyUpdates, setDailyUpdates] = useState([]);
  const [dailyUpdateFilter, setDailyUpdateFilter] = useState('');
  const [editDailyUpdateModal, setEditDailyUpdateModal] = useState({ isOpen: false, update: null });
  const [editDailyUpdateData, setEditDailyUpdateData] = useState({});
  const [deleteDailyUpdateModal, setDeleteDailyUpdateModal] = useState({ isOpen: false, updateId: null });
  const [activeTab, setActiveTab] = useState('milestones'); // 'milestones' | 'daily_updates'
  const [addMilestoneModal, setAddMilestoneModal] = useState({ isOpen: false, templateId: '', insertAfterOrder: 0 });
  const [deleteMilestoneModal, setDeleteMilestoneModal] = useState({ isOpen: false, sectionId: null });
  const [flagReasonModal, setFlagReasonModal] = useState({ isOpen: false, imageId: null, reason: '' });
  const [expandedDailyUpdates, setExpandedDailyUpdates] = useState({});
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('All');
  const [collapsedCategories, setCollapsedCategories] = useState({});
  const [editMilestoneModal, setEditMilestoneModal] = useState({
    isOpen: false,
    section: null,
    name: '',
    category: '',
    unit: '',
    target_qty: '',
    expected_images: 10,
    checklist_rules: [],
    notes: ''
  });
  const [newMilestoneRuleText, setNewMilestoneRuleText] = useState('');

  const toggleSection = (sectionId) => {
    setExpandedSections(prev => ({
      ...prev,
      [sectionId]: !prev[sectionId]
    }));
  };

  const toggleCategory = (catName) => {
    setCollapsedCategories(prev => ({
      ...prev,
      [catName]: !prev[catName]
    }));
  };

  const openEditMilestoneModal = (section) => {
    const rules = Array.isArray(section.checklist_rules)
      ? section.checklist_rules
      : (typeof section.checklist_rules === 'string' ? JSON.parse(section.checklist_rules || '[]') : []);

    setEditMilestoneModal({
      isOpen: true,
      section,
      name: section.name || '',
      category: section.category || 'PV Installation',
      unit: section.unit || 'Nos',
      target_qty: section.target_qty !== null && section.target_qty !== undefined ? section.target_qty : '',
      expected_images: section.expected_images || 10,
      checklist_rules: rules,
      notes: section.notes || ''
    });
    setNewMilestoneRuleText('');
  };

  const handleAddMilestoneRule = () => {
    const trimmed = newMilestoneRuleText.trim();
    if (!trimmed) return;
    if (editMilestoneModal.checklist_rules.includes(trimmed)) {
      toast.error('This rule already exists');
      return;
    }
    setEditMilestoneModal(prev => ({
      ...prev,
      checklist_rules: [...prev.checklist_rules, trimmed]
    }));
    setNewMilestoneRuleText('');
  };

  const handleRemoveMilestoneRule = (idx) => {
    setEditMilestoneModal(prev => ({
      ...prev,
      checklist_rules: prev.checklist_rules.filter((_, i) => i !== idx)
    }));
  };

  const handleMoveMilestoneRule = (fromIdx, toIdx) => {
    if (toIdx < 0 || toIdx >= editMilestoneModal.checklist_rules.length) return;
    const updated = [...editMilestoneModal.checklist_rules];
    const item = updated.splice(fromIdx, 1)[0];
    updated.splice(toIdx, 0, item);
    setEditMilestoneModal(prev => ({ ...prev, checklist_rules: updated }));
  };

  const handleUpdateMilestone = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.patch(`/solar/milestones/${editMilestoneModal.section.id}`, {
        name: editMilestoneModal.name,
        category: editMilestoneModal.category,
        unit: editMilestoneModal.unit,
        target_qty: editMilestoneModal.target_qty !== '' ? Number(editMilestoneModal.target_qty) : null,
        expected_images: Number(editMilestoneModal.expected_images),
        checklist_rules: editMilestoneModal.checklist_rules,
        notes: editMilestoneModal.notes,
      });
      toast.success('Milestone settings updated successfully');
      setEditMilestoneModal({ isOpen: false, section: null, name: '', category: '', unit: '', target_qty: '', expected_images: 10, checklist_rules: [], notes: '' });
      fetchProject();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to update milestone settings');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleDailyUpdate = (updateId) => {
    setExpandedDailyUpdates(prev => ({
      ...prev,
      [updateId]: !prev[updateId]
    }));
  };

  const handleNextImage = () => {
    if (selectedImage && selectedImage.currentIndex < selectedImage.images.length - 1) {
      setSelectedImage(prev => ({
        ...prev,
        image: prev.images[prev.currentIndex + 1],
        currentIndex: prev.currentIndex + 1
      }));
    }
  };

  const handlePrevImage = () => {
    if (selectedImage && selectedImage.currentIndex > 0) {
      setSelectedImage(prev => ({
        ...prev,
        image: prev.images[prev.currentIndex - 1],
        currentIndex: prev.currentIndex - 1
      }));
    }
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (!selectedImage) return;
      if (e.key === 'ArrowRight') handleNextImage();
      if (e.key === 'ArrowLeft') handlePrevImage();
      if (e.key === 'Escape') setSelectedImage(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedImage]);

  const handleAddMilestone = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post(`/solar/projects/${id}/milestones`, {
        section_template_id: addMilestoneModal.templateId,
        insert_after_order: addMilestoneModal.insertAfterOrder
      });
      toast.success('Milestone added successfully');
      setAddMilestoneModal({ isOpen: false, templateId: '', insertAfterOrder: 0 });
      fetchProject();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to add milestone');
    } finally {
      setSubmitting(false);
    }
  };

  const fetchProject = async () => {
    try {
      const { data } = await api.get(`/solar/projects/${id}`);
      setProject(data);
      fetchDailyUpdates(data.solar_site_id);
    } catch (error) {
      toast.error('Failed to load project details');
      navigate('/solar/admin/projects');
    } finally {
      setLoading(false);
    }
  };

  const fetchTemplates = async () => {
    if (!isSuperAdmin) return;
    try {
      const { data } = await api.get('/solar/templates');
      setTemplates(data);
    } catch (error) {
      console.error('Failed to load templates');
    }
  };
  const fetchDailyUpdates = async (siteId) => {
    if (!siteId) return;
    try {
      const { data } = await api.get(`/solar/sites/${siteId}/daily-updates`);
      setDailyUpdates(data.data || []);
    } catch (error) {
      console.error('Failed to fetch daily updates', error);
    }
  };

  useEffect(() => {
    fetchProject();
    fetchTemplates();
  }, [id]);

  const openEditModal = (batch) => {
    setEditModal({ isOpen: true, batch });
    setEditFormData({
      work_date: batch.work_date ? batch.work_date.split('T')[0] : '',
      work_time: batch.work_time ? batch.work_time.substring(0, 5) : '',
      participants: batch.participants || '',
      uploaded_by: batch.uploaded_by || '',
      programme: batch.programme || '',
      weather: batch.weather || '',
      has_issue: batch.has_issue || false,
      issue_description: batch.issue_description || '',
      sub_section: batch.sub_section || '',
      phase: batch.phase || 'general',
      table_number: batch.table_number || '',
      quantity_done: batch.quantity_done !== null && batch.quantity_done !== undefined ? batch.quantity_done : '',
    });
  };

  const handleUpdateBatch = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.put(`/solar/upload-batches/${editModal.batch.id}`, editFormData);
      toast.success('Batch updated');
      setEditModal({ isOpen: false, batch: null });
      fetchProject();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to update batch');
    } finally {
      setSubmitting(false);
    }
  };

  const openEditDailyUpdateModal = (update) => {
    setEditDailyUpdateModal({ isOpen: true, update });
    setEditDailyUpdateData({
      report_date: update.report_date ? update.report_date.split('T')[0] : '',
      start_time: update.start_time ? update.start_time.substring(0, 5) : '',
      manpower: update.manpower || '',
      machines: update.machines || '',
      weather: update.weather || '',
      planned_tasks: update.planned_tasks || '',
      notes: update.notes || '',
    });
  };

  const handleUpdateDailyUpdate = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.put(`/solar/daily-updates/${editDailyUpdateModal.update.id}`, editDailyUpdateData);
      toast.success('Daily update modified');
      setEditDailyUpdateModal({ isOpen: false, update: null });
      fetchDailyUpdates();
    } catch (error) {
      toast.error('Failed to update daily update');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFlagImage = async (imageId, currentFlagStatus) => {
    if (!currentFlagStatus) {
      // Open modal to get reason
      setFlagReasonModal({ isOpen: true, imageId, reason: '' });
    } else {
      // Unflag immediately
      try {
        await api.patch(`/solar/images/${imageId}/flag`, { is_flagged: false, flag_reason: null });
        toast.success('Flag removed');
        toast.success('Flag removed');
        fetchProject();
        if (selectedImage && selectedImage.image.id === imageId) {
          setSelectedImage(prev => ({ ...prev, image: { ...prev.image, is_flagged: false, flag_reason: null } }));
        }
      } catch (error) {
        toast.error('Failed to update flag status');
      }
    }
  };

  const submitFlagReason = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.patch(`/solar/images/${flagReasonModal.imageId}/flag`, { 
        is_flagged: true, 
        flag_reason: flagReasonModal.reason || null 
      });
      toast.success('Image flagged');
      fetchProject();
      toast.success('Image flagged');
      fetchProject();
      
      if (selectedImage && selectedImage.image.id === flagReasonModal.imageId) {
        setSelectedImage(prev => ({ ...prev, image: { ...prev.image, is_flagged: true, flag_reason: flagReasonModal.reason || null } }));
      }
      setFlagReasonModal({ isOpen: false, imageId: null, reason: '' });
    } catch (error) {
      toast.error('Failed to flag image');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteImage = async (imageId) => {
    try {
      await api.delete(`/solar/images/${imageId}`);
      toast.success('Image deleted');
      // Update UI
      setEditModal(prev => ({
        ...prev,
        batch: {
          ...prev.batch,
          images: prev.batch.images.filter(img => img.id !== imageId)
        }
      }));
      fetchProject();
    } catch (error) {
      toast.error('Failed to delete image');
    }
  };

  const handleAddMoreImages = async (e) => {
    const files = Array.from(e.target.files);
    if (!files.length) return;
    
    if ((editModal.batch.images?.length || 0) + files.length > 30) {
      toast.error('Maximum 30 images allowed per batch.');
      return;
    }

    setUploadingMore(true);
    const fd = new FormData();
    files.forEach(file => fd.append('images[]', file));

    try {
      const { data } = await api.post(`/solar/upload-batches/${editModal.batch.id}/images`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      toast.success('Images added successfully');
      
      // Update UI with new images
      setEditModal(prev => ({
        ...prev,
        batch: {
          ...prev.batch,
          images: [...(prev.batch.images || []), ...data.images]
        }
      }));
      // Reset input
      e.target.value = null;
      fetchProject();
    } catch (error) {
      toast.error('Failed to upload images');
    } finally {
      setUploadingMore(false);
    }
  };

  if (loading) return <div>Loading project details...</div>;
  if (!project) return <div>Project not found</div>;

  return (
    <div>
      <button onClick={() => navigate('/solar/admin/projects')} className="btn btn-ghost" style={{ marginBottom: '1rem', padding: 0 }}>
        ← Back to Projects
      </button>

      <div className="card" style={{ padding: '2rem', marginBottom: '2rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '0.5rem' }}>
              <h2 style={{ margin: 0, fontSize: '1.5rem' }}>{project.name}</h2>
              <span style={{ 
                padding: '0.25rem 0.75rem', 
                borderRadius: '999px', 
                fontSize: '0.85rem', 
                fontWeight: 600,
                background: project.status === 'active' ? 'rgba(34,197,94,0.1)' : 'rgba(245,158,11,0.1)',
                color: project.status === 'active' ? '#22c55e' : '#f59e0b'
              }}>
                {(project.status || 'active').toUpperCase()}
              </span>
            </div>
            <p style={{ color: 'var(--text-muted)', margin: 0 }}>
              Site: <strong style={{ color: 'var(--text)' }}>{project.site?.name}</strong> • 
              Client: <strong style={{ color: 'var(--text)' }}>{project.client_name || 'N/A'}</strong>
            </p>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '1rem', borderBottom: '1px solid var(--border)', marginBottom: '2rem' }}>
        <button 
          onClick={() => setActiveTab('milestones')}
          style={{ padding: '0.75rem 1.5rem', background: 'transparent', border: 'none', borderBottom: activeTab === 'milestones' ? '3px solid var(--primary)' : '3px solid transparent', fontWeight: activeTab === 'milestones' ? 600 : 500, color: activeTab === 'milestones' ? 'var(--text)' : 'var(--text-muted)', cursor: 'pointer', fontSize: '1rem' }}
        >
          Engineering Milestones
        </button>
        <button 
          onClick={() => setActiveTab('daily_updates')}
          style={{ padding: '0.75rem 1.5rem', background: 'transparent', border: 'none', borderBottom: activeTab === 'daily_updates' ? '3px solid var(--primary)' : '3px solid transparent', fontWeight: activeTab === 'daily_updates' ? 600 : 500, color: activeTab === 'daily_updates' ? 'var(--text)' : 'var(--text-muted)', cursor: 'pointer', fontSize: '1rem' }}
        >
          Daily Updates
        </button>
      </div>

      {activeTab === 'milestones' && (() => {
        const sections = project.sections || [];
        const sectionsWithTarget = sections.filter(s => s.target_qty && Number(s.target_qty) > 0);
        const totalTargetCount = sectionsWithTarget.length;
        const completedMilestonesCount = sectionsWithTarget.filter(s => (s.progress_percentage || 0) >= 100).length;
        const overallBoqPercent = totalTargetCount > 0 
          ? Math.round(sectionsWithTarget.reduce((sum, s) => sum + (s.progress_percentage || 0), 0) / totalTargetCount)
          : 0;

        const pvTableSection = sections.find(s => s.name?.toLowerCase().includes('module installation') || s.unit?.toLowerCase() === 'tables') || sections.find(s => s.category === 'PV Installation');
        const inverterSection = sections.find(s => s.name?.toLowerCase().includes('inverter') || s.unit?.toLowerCase() === 'inverters');
        const earthingMeshSection = sections.find(s => s.name?.toLowerCase().includes('mesh') || s.name?.toLowerCase().includes('conductor'));
        const lvCableSection = sections.find(s => s.name?.toLowerCase().includes('lv cabling') || s.name?.toLowerCase().includes('lv cable'));
        const mvCableSection = sections.find(s => s.name?.toLowerCase().includes('mv cabling') || s.name?.toLowerCase().includes('mv cable'));

        const sectionsByCategory = sections.reduce((acc, section) => {
          const cat = section.category || 'General';
          if (!acc[cat]) acc[cat] = [];
          acc[cat].push(section);
          return acc;
        }, {});

        const availableCategories = ['All', ...Object.keys(sectionsByCategory)];
        const visibleCategories = selectedCategoryFilter === 'All' 
          ? Object.keys(sectionsByCategory) 
          : [selectedCategoryFilter].filter(c => sectionsByCategory[c]);

        return (
          <>
            {/* Top-Level BOQ Site Progress Summary Bar */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
              {/* Overall BOQ Card */}
              <div className="card" style={{ padding: '1.25rem', background: 'linear-gradient(135deg, rgba(37,99,235,0.06), rgba(59,130,246,0.12))', border: '1px solid rgba(59,130,246,0.25)', position: 'relative', overflow: 'hidden' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                  <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)' }}>Overall BOQ Progress</span>
                  <BarChart2 size={18} style={{ color: '#2563eb' }} />
                </div>
                <div style={{ fontSize: '1.75rem', fontWeight: 700, color: '#2563eb', marginBottom: '0.5rem' }}>
                  {overallBoqPercent}%
                </div>
                <div style={{ width: '100%', height: '6px', background: 'rgba(0,0,0,0.08)', borderRadius: '999px', overflow: 'hidden', marginBottom: '0.5rem' }}>
                  <div style={{ width: `${Math.min(100, overallBoqPercent)}%`, height: '100%', background: '#2563eb', borderRadius: '999px', transition: 'width 0.4s ease' }} />
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  {completedMilestonesCount} / {totalTargetCount} milestones completed (100%)
                </div>
              </div>

              {/* PV Tables Card */}
              <div className="card" style={{ padding: '1.25rem', border: '1px solid rgba(2,132,199,0.25)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                  <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)' }}>☀️ PV Tables (384 Tables)</span>
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0284c7' }}>{pvTableSection?.progress_percentage || 0}%</span>
                </div>
                <div style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--text)', marginBottom: '0.5rem' }}>
                  {pvTableSection?.completed_quantity || 0} <span style={{ fontSize: '0.9rem', fontWeight: 500, color: 'var(--text-muted)' }}>/ {pvTableSection?.target_qty || 384} Tables</span>
                </div>
                <div style={{ width: '100%', height: '6px', background: 'var(--surface-2)', borderRadius: '999px', overflow: 'hidden' }}>
                  <div style={{ width: `${Math.min(100, pvTableSection?.progress_percentage || 0)}%`, height: '100%', background: '#0284c7', borderRadius: '999px' }} />
                </div>
              </div>

              {/* Inverters Card */}
              <div className="card" style={{ padding: '1.25rem', border: '1px solid rgba(124,58,237,0.25)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                  <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)' }}>⚡ Inverters (32 Nos)</span>
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#7c3aed' }}>{inverterSection?.progress_percentage || 0}%</span>
                </div>
                <div style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--text)', marginBottom: '0.5rem' }}>
                  {inverterSection?.completed_quantity || 0} <span style={{ fontSize: '0.9rem', fontWeight: 500, color: 'var(--text-muted)' }}>/ {inverterSection?.target_qty || 32} Inverters</span>
                </div>
                <div style={{ width: '100%', height: '6px', background: 'var(--surface-2)', borderRadius: '999px', overflow: 'hidden' }}>
                  <div style={{ width: `${Math.min(100, inverterSection?.progress_percentage || 0)}%`, height: '100%', background: '#7c3aed', borderRadius: '999px' }} />
                </div>
              </div>

              {/* Earthing Mesh Card */}
              <div className="card" style={{ padding: '1.25rem', border: '1px solid rgba(217,119,6,0.25)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                  <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)' }}>🛡️ Earthing Conductor</span>
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#d97706' }}>{earthingMeshSection?.progress_percentage || 0}%</span>
                </div>
                <div style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--text)', marginBottom: '0.5rem' }}>
                  {Number(earthingMeshSection?.completed_quantity || 0).toLocaleString()} <span style={{ fontSize: '0.9rem', fontWeight: 500, color: 'var(--text-muted)' }}>/ {Number(earthingMeshSection?.target_qty || 20000).toLocaleString()} m</span>
                </div>
                <div style={{ width: '100%', height: '6px', background: 'var(--surface-2)', borderRadius: '999px', overflow: 'hidden' }}>
                  <div style={{ width: `${Math.min(100, earthingMeshSection?.progress_percentage || 0)}%`, height: '100%', background: '#d97706', borderRadius: '999px' }} />
                </div>
              </div>

              {/* Cabling Card */}
              <div className="card" style={{ padding: '1.25rem', border: '1px solid rgba(5,150,105,0.25)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                  <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)' }}>🔌 Power Cabling</span>
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#059669' }}>
                    {Math.round(((lvCableSection?.progress_percentage || 0) + (mvCableSection?.progress_percentage || 0)) / 2)}%
                  </span>
                </div>
                <div style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text)', marginBottom: '0.25rem' }}>
                  LV: {lvCableSection?.completed_quantity || 0} / {lvCableSection?.target_qty || 2000} m
                </div>
                <div style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text)', marginBottom: '0.5rem' }}>
                  MV: {mvCableSection?.completed_quantity || 0} / {mvCableSection?.target_qty || 300} m
                </div>
                <div style={{ width: '100%', height: '6px', background: 'var(--surface-2)', borderRadius: '999px', overflow: 'hidden' }}>
                  <div style={{ width: `${Math.min(100, lvCableSection?.progress_percentage || 0)}%`, height: '100%', background: '#059669', borderRadius: '999px' }} />
                </div>
              </div>
            </div>

            {/* Filter Pills and Add Button */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                  <Layers size={16} /> Filter BOQ:
                </span>
                {availableCategories.map(cat => {
                  const isSelected = selectedCategoryFilter === cat;
                  const count = cat === 'All' ? sections.length : (sectionsByCategory[cat]?.length || 0);
                  const theme = CATEGORY_THEMES[cat];

                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategoryFilter(cat)}
                      style={{
                        padding: '0.35rem 0.75rem',
                        borderRadius: '999px',
                        border: isSelected ? `2px solid ${theme?.color || 'var(--primary)'}` : '1px solid var(--border)',
                        background: isSelected ? (theme?.bg || 'rgba(59,130,246,0.1)') : 'var(--surface)',
                        color: isSelected ? (theme?.color || 'var(--primary)') : 'var(--text)',
                        fontWeight: isSelected ? 700 : 500,
                        fontSize: '0.85rem',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        transition: 'all 0.2s ease',
                      }}
                    >
                      {theme?.icon && <span>{theme.icon}</span>}
                      {cat}
                      <span style={{ 
                        background: isSelected ? (theme?.color || 'var(--primary)') : 'var(--surface-2)', 
                        color: isSelected ? '#ffffff' : 'var(--text-muted)',
                        padding: '0.1rem 0.45rem', 
                        borderRadius: '999px', 
                        fontSize: '0.75rem', 
                        fontWeight: 600 
                      }}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {isSuperAdmin && (
                <button 
                  onClick={() => setAddMilestoneModal({ isOpen: true, templateId: '', insertAfterOrder: 0 })}
                  className="btn btn-primary"
                  style={{ padding: '0.5rem 1rem', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                >
                  + Add Milestone
                </button>
              )}
            </div>

            {/* BOQ Grouped Category Sections */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
              {visibleCategories.map(categoryName => {
                const categorySections = sectionsByCategory[categoryName] || [];
                const theme = CATEGORY_THEMES[categoryName] || { color: '#64748b', bg: 'rgba(100,116,139,0.08)', border: '#94a3b8', icon: '📌' };
                const isCategoryCollapsed = collapsedCategories[categoryName];

                // Category progress average
                const targetedCategorySections = categorySections.filter(s => s.target_qty && Number(s.target_qty) > 0);
                const categoryAvgProgress = targetedCategorySections.length > 0
                  ? Math.round(targetedCategorySections.reduce((acc, s) => acc + (s.progress_percentage || 0), 0) / targetedCategorySections.length)
                  : 0;

                return (
                  <div key={categoryName} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {/* Category Accordion Header */}
                    <div 
                      onClick={() => toggleCategory(categoryName)}
                      style={{ 
                        display: 'flex', 
                        justifyContent: 'space-between', 
                        alignItems: 'center', 
                        padding: '0.85rem 1.25rem', 
                        background: theme.bg, 
                        borderLeft: `5px solid ${theme.color}`, 
                        borderRadius: 'var(--radius)',
                        cursor: 'pointer',
                        userSelect: 'none',
                        boxShadow: 'var(--shadow-sm)'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <span style={{ fontSize: '1.25rem' }}>{theme.icon}</span>
                        <div>
                          <h4 style={{ margin: 0, fontSize: '1.1rem', color: theme.color, fontWeight: 700 }}>
                            {categoryName}
                          </h4>
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                            {categorySections.length} {categorySections.length === 1 ? 'milestone' : 'milestones'}
                          </span>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem' }}>
                        {targetedCategorySections.length > 0 && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                            <div style={{ width: '120px', height: '8px', background: 'rgba(0,0,0,0.1)', borderRadius: '999px', overflow: 'hidden' }}>
                              <div style={{ width: `${Math.min(100, categoryAvgProgress)}%`, height: '100%', background: theme.color, borderRadius: '999px' }} />
                            </div>
                            <span style={{ fontSize: '0.85rem', fontWeight: 700, color: theme.color, minWidth: '40px' }}>
                              {categoryAvgProgress}%
                            </span>
                          </div>
                        )}
                        <button type="button" className="btn btn-ghost" style={{ padding: '0.25rem', color: theme.color }}>
                          {isCategoryCollapsed ? <ChevronDown size={20} /> : <ChevronUp size={20} />}
                        </button>
                      </div>
                    </div>

                    {/* Category Milestone Cards */}
                    {!isCategoryCollapsed && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', paddingLeft: '0.5rem' }}>
                        {categorySections.map(section => {
                          const totalImages = section.upload_batches?.reduce((acc, batch) => acc + (batch.images?.length || 0), 0) || 0;
                          const isExpanded = expandedSections[section.id];
                          const hasTarget = section.target_qty !== null && section.target_qty !== undefined && Number(section.target_qty) > 0;
                          const progressPct = section.progress_percentage || 0;
                          const isComplete = progressPct >= 100;

                          return (
                            <div 
                              key={section.id} 
                              className="card" 
                              style={{ 
                                padding: '1.25rem', 
                                borderLeft: isComplete ? '4px solid #22c55e' : (progressPct > 0 ? '4px solid #3b82f6' : '1px solid var(--border)'),
                                transition: 'all 0.2s ease'
                              }}
                            >
                              <div 
                                onClick={() => toggleSection(section.id)}
                                style={{ 
                                  display: 'flex', 
                                  justifyContent: 'space-between', 
                                  alignItems: 'flex-start', 
                                  gap: '1rem',
                                  cursor: 'pointer',
                                  borderBottom: isExpanded ? '1px solid var(--border)' : 'none', 
                                  paddingBottom: isExpanded ? '1rem' : '0'
                                }}
                              >
                                <div style={{ flex: 1 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
                                    <h4 style={{ margin: 0, fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}>
                                      {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                                      {section.name}
                                    </h4>

                                    {/* Category Badge */}
                                    <span style={{ 
                                      padding: '0.15rem 0.5rem', 
                                      borderRadius: '999px', 
                                      fontSize: '0.75rem', 
                                      fontWeight: 600, 
                                      background: theme.bg, 
                                      color: theme.color,
                                      border: `1px solid ${theme.border}`
                                    }}>
                                      {section.category || 'General'}
                                    </span>

                                    {/* Unit & Target Badge */}
                                    {hasTarget ? (
                                      <span style={{ 
                                        padding: '0.15rem 0.5rem', 
                                        borderRadius: '999px', 
                                        fontSize: '0.75rem', 
                                        fontWeight: 600, 
                                        background: isComplete ? 'rgba(34,197,94,0.1)' : 'rgba(59,130,246,0.1)', 
                                        color: isComplete ? '#16a34a' : '#2563eb'
                                      }}>
                                        🎯 Target: {Number(section.target_qty).toLocaleString()} {section.unit || 'units'}
                                      </span>
                                    ) : (
                                      section.unit && (
                                        <span style={{ padding: '0.15rem 0.5rem', borderRadius: '999px', fontSize: '0.75rem', background: 'var(--surface-2)', color: 'var(--text-muted)' }}>
                                          Unit: {section.unit}
                                        </span>
                                      )
                                    )}

                                    {isComplete && (
                                      <span style={{ padding: '0.15rem 0.5rem', borderRadius: '999px', fontSize: '0.75rem', fontWeight: 700, background: '#dcfce7', color: '#15803d', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                                        <CheckCircle size={12} /> Complete
                                      </span>
                                    )}
                                  </div>

                                  {/* Physical Progress Bar */}
                                  <div style={{ marginTop: '0.5rem', maxWidth: '650px' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.85rem', marginBottom: '0.25rem' }}>
                                      <span style={{ color: 'var(--text-muted)' }}>
                                        Progress: <strong style={{ color: 'var(--text)' }}>{Number(section.completed_quantity || 0).toLocaleString()}</strong> / {hasTarget ? `${Number(section.target_qty).toLocaleString()} ${section.unit || 'units'}` : '—'}
                                      </span>
                                      <span style={{ fontWeight: 700, color: isComplete ? '#16a34a' : (progressPct > 0 ? '#2563eb' : 'var(--text-muted)') }}>
                                        {progressPct}%
                                      </span>
                                    </div>
                                    <div style={{ width: '100%', height: '8px', background: 'var(--surface-2)', borderRadius: '999px', overflow: 'hidden' }}>
                                      <div 
                                        style={{ 
                                          width: `${Math.min(100, progressPct)}%`, 
                                          height: '100%', 
                                          background: isComplete ? '#22c55e' : (progressPct > 0 ? 'linear-gradient(90deg, #3b82f6, #0284c7)' : 'transparent'), 
                                          borderRadius: '999px',
                                          transition: 'width 0.4s ease'
                                        }} 
                                      />
                                    </div>
                                  </div>
                                </div>

                                {/* Right Side Actions & Image Count */}
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                  <div style={{ background: 'var(--surface-2)', padding: '0.25rem 0.75rem', borderRadius: '999px', fontSize: '0.85rem', fontWeight: 600, whiteSpace: 'nowrap' }}>
                                    📷 {totalImages} / {section.expected_images}
                                  </div>

                                  {isSuperAdmin && (
                                    <>
                                      <button 
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          openEditMilestoneModal(section);
                                        }}
                                        className="btn btn-ghost" 
                                        style={{ padding: '0.35rem', color: 'var(--primary)' }}
                                        title="Edit Milestone BOQ Settings"
                                      >
                                        <Edit3 size={18} />
                                      </button>
                                      <button 
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setDeleteMilestoneModal({ isOpen: true, sectionId: section.id });
                                        }}
                                        className="btn btn-ghost" 
                                        style={{ padding: '0.35rem', color: '#ef4444' }}
                                        title="Remove Milestone"
                                      >
                                        <MinusCircle size={18} />
                                      </button>
                                    </>
                                  )}
                                </div>
                              </div>

                              {/* Expanded Batches & Checklist Gallery Section */}
                              {isExpanded && (() => {
                                const sectionRules = Array.isArray(section.checklist_rules)
                                  ? section.checklist_rules
                                  : (typeof section.checklist_rules === 'string' ? JSON.parse(section.checklist_rules || '[]') : []);

                                const allImages = (section.upload_batches || []).flatMap(b => b.images || []);

                                return (
                                  <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                                    {/* 1. Checklist Rules & Verification Placeholders */}
                                    {sectionRules.length > 0 && (
                                      <div style={{ 
                                        background: 'var(--surface-2)', 
                                        borderRadius: 'var(--radius)', 
                                        padding: '1.25rem', 
                                        border: '1px solid var(--border)' 
                                      }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                            <span style={{ fontSize: '1.1rem' }}>📋</span>
                                            <div>
                                              <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700, color: 'var(--text)' }}>
                                                Checklist Rules & Image Verification Gallery
                                              </h4>
                                              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                                                Inspection rules and photographic evidence uploaded from the field
                                              </span>
                                            </div>
                                          </div>
                                          <div style={{ display: 'flex', gap: '0.5rem' }}>
                                            <span style={{ 
                                              fontSize: '0.78rem', 
                                              fontWeight: 700, 
                                              background: 'rgba(2, 132, 199, 0.1)', 
                                              color: '#0284c7', 
                                              padding: '0.2rem 0.6rem', 
                                              borderRadius: '999px' 
                                            }}>
                                              {sectionRules.length} Rule Placeholders
                                            </span>
                                          </div>
                                        </div>

                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                                          {sectionRules.map((rule, rIdx) => {
                                            const ruleImages = allImages.filter(img => img.checklist_rule === rule);
                                            const isVerified = ruleImages.length > 0;

                                            return (
                                              <div 
                                                key={rIdx} 
                                                style={{ 
                                                  background: 'var(--surface)', 
                                                  border: isVerified ? '1px solid rgba(34, 197, 94, 0.3)' : '1px dashed var(--border)', 
                                                  borderRadius: 'var(--radius)', 
                                                  padding: '0.85rem 1rem' 
                                                }}
                                              >
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: isVerified ? '0.75rem' : 0, flexWrap: 'wrap', gap: '0.5rem' }}>
                                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                                                    <span style={{ 
                                                      background: isVerified ? '#16a34a' : 'var(--border)', 
                                                      color: isVerified ? 'white' : 'var(--text-muted)', 
                                                      fontWeight: 700, 
                                                      fontSize: '0.75rem', 
                                                      padding: '0.15rem 0.45rem', 
                                                      borderRadius: '4px',
                                                      minWidth: '22px',
                                                      textAlign: 'center'
                                                    }}>
                                                      {rIdx + 1 < 10 ? `0${rIdx + 1}` : rIdx + 1}
                                                    </span>
                                                    <span style={{ fontWeight: 600, fontSize: '0.88rem', color: 'var(--text)' }}>
                                                      {rule}
                                                    </span>
                                                  </div>
                                                  <span style={{ 
                                                    fontSize: '0.78rem', 
                                                    fontWeight: 600, 
                                                    background: isVerified ? 'rgba(34, 197, 94, 0.12)' : 'rgba(156, 163, 175, 0.12)', 
                                                    color: isVerified ? '#15803d' : 'var(--text-muted)', 
                                                    padding: '0.2rem 0.55rem', 
                                                    borderRadius: '999px',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: '0.3rem'
                                                  }}>
                                                    {isVerified ? `✓ ${ruleImages.length} Photo(s)` : '⏳ Awaiting Photos'}
                                                  </span>
                                                </div>

                                                {isVerified ? (
                                                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: '0.6rem' }}>
                                                    {ruleImages.map(img => (
                                                      <div 
                                                        key={img.id} 
                                                        style={{ 
                                                          position: 'relative', 
                                                          aspectRatio: '1', 
                                                          borderRadius: 'var(--radius)', 
                                                          overflow: 'hidden', 
                                                          border: img.is_flagged ? '3px solid #ef4444' : '1px solid var(--border)',
                                                          cursor: 'pointer' 
                                                        }}
                                                        onClick={(e) => {
                                                          e.stopPropagation();
                                                          setSelectedImage({ image: img, images: allImages, currentIndex: allImages.findIndex(i => i.id === img.id) });
                                                        }}
                                                      >
                                                        <img src={img.image_url} alt={rule} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                                        {img.is_flagged && (
                                                          <div 
                                                            title={img.flag_reason || 'Flagged by Admin'}
                                                            style={{ position: 'absolute', top: '4px', left: '4px', background: '#ef4444', color: 'white', padding: '1px 4px', borderRadius: '3px', fontSize: '8px', fontWeight: 'bold' }}
                                                          >
                                                            FLAGGED
                                                          </div>
                                                        )}
                                                      </div>
                                                    ))}
                                                  </div>
                                                ) : (
                                                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontStyle: 'italic', padding: '0.35rem 0', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                                    <span>📷</span> Placeholder awaiting field photo upload for this inspection item
                                                  </div>
                                                )}
                                              </div>
                                            );
                                          })}

                                          {/* Uncategorized / General Milestone Photos */}
                                          {(() => {
                                            const uncategorized = allImages.filter(img => !img.checklist_rule || !sectionRules.includes(img.checklist_rule));
                                            if (uncategorized.length === 0) return null;
                                            return (
                                              <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '0.85rem 1rem', marginTop: '0.5rem' }}>
                                                <div style={{ fontWeight: 600, fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
                                                  📷 Additional / Overview Milestone Photos ({uncategorized.length})
                                                </div>
                                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: '0.6rem' }}>
                                                  {uncategorized.map(img => (
                                                    <div 
                                                      key={img.id} 
                                                      style={{ 
                                                        position: 'relative', 
                                                        aspectRatio: '1', 
                                                        borderRadius: 'var(--radius)', 
                                                        overflow: 'hidden', 
                                                        border: img.is_flagged ? '3px solid #ef4444' : '1px solid var(--border)',
                                                        cursor: 'pointer' 
                                                      }}
                                                      onClick={(e) => {
                                                        e.stopPropagation();
                                                        setSelectedImage({ image: img, images: allImages, currentIndex: allImages.findIndex(i => i.id === img.id) });
                                                      }}
                                                    >
                                                      <img src={img.image_url} alt="Milestone Photo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                                    </div>
                                                  ))}
                                                </div>
                                              </div>
                                            );
                                          })()}
                                        </div>
                                      </div>
                                    )}

                                    {/* 2. Work Batches Reports History */}
                                    {section.upload_batches?.length > 0 ? (
                                      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                        <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                                          Field Submission History ({section.upload_batches.length} Submissions)
                                        </div>
                                        {section.upload_batches.map(batch => (
                                          <div key={batch.id} style={{ background: 'var(--surface-2)', padding: '1.25rem', borderRadius: 'var(--radius)' }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem' }}>
                                              <div>
                                                <div style={{ fontWeight: 600, marginBottom: '0.35rem', display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                                                  <span>{new Date(batch.work_date).toLocaleDateString()} {batch.work_time && `at ${batch.work_time}`}</span>
                                                  {batch.quantity_done !== null && batch.quantity_done !== undefined && (
                                                    <span style={{ 
                                                      background: 'rgba(34, 197, 94, 0.15)', 
                                                      color: '#15803d', 
                                                      padding: '0.2rem 0.6rem', 
                                                      borderRadius: '999px', 
                                                      fontWeight: 700, 
                                                      fontSize: '0.85rem' 
                                                    }}>
                                                      ⚡ Completed: {Number(batch.quantity_done).toLocaleString()} {section.unit || 'units'}
                                                    </span>
                                                  )}
                                                </div>
                                                <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)', display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                                                  {batch.upload_link?.name && (
                                                    <span style={{ background: 'rgba(2,132,199,0.1)', color: '#0284c7', padding: '0.1rem 0.5rem', borderRadius: '999px', fontWeight: 700, fontSize: '0.78rem' }}>
                                                      🏗️ Sub-Contractor: {batch.upload_link.name}
                                                    </span>
                                                  )}
                                                  {batch.participants && <span>👷 {batch.participants}</span>}
                                                  {batch.uploaded_by && <span>👤 Uploaded By: {batch.uploaded_by}</span>}
                                                  {batch.weather && <span>🌤️ {batch.weather}</span>}
                                                  {batch.phase !== 'general' && <span>⏱️ Phase: {batch.phase}</span>}
                                                  {batch.table_number && <span>🏗️ Table: {batch.table_number}</span>}
                                                  {batch.sub_section && <span>📂 {batch.sub_section}</span>}
                                                </div>
                                                {batch.programme && (
                                                  <div style={{ marginTop: '0.5rem', fontSize: '0.95rem' }}>
                                                    <strong>Programme:</strong> {batch.programme}
                                                  </div>
                                                )}
                                                {batch.has_issue && (
                                                  <div style={{ marginTop: '0.5rem', background: '#fef2f2', color: '#ef4444', padding: '0.5rem 0.75rem', borderRadius: '4px', fontSize: '0.9rem' }}>
                                                    <strong>⚠️ Issue Reported:</strong> {batch.issue_description}
                                                  </div>
                                                )}
                                              </div>
                                              {isSuperAdmin && (
                                                <div style={{ display: 'flex', gap: '0.5rem', height: 'fit-content' }}>
                                                  <button onClick={(e) => { e.stopPropagation(); openEditModal(batch); }} className="btn btn-ghost" style={{ color: '#3b82f6', padding: '0.4rem 0.6rem', fontSize: '0.85rem' }}>
                                                    Edit Batch
                                                  </button>
                                                  <button onClick={(e) => { e.stopPropagation(); setDeleteModal({ isOpen: true, batchId: batch.id }); }} className="btn btn-ghost" style={{ color: '#ef4444', padding: '0.4rem 0.6rem', fontSize: '0.85rem' }}>
                                                    Delete Batch
                                                  </button>
                                                </div>
                                              )}
                                            </div>

                                            {/* Batch photos if no checklist rules (or fallback) */}
                                            {(!sectionRules || sectionRules.length === 0) && (
                                              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: '0.75rem' }}>
                                                {batch.images?.map(img => (
                                                  <div key={img.id} style={{ position: 'relative', aspectRatio: '1', borderRadius: 'var(--radius)', overflow: 'hidden', border: img.is_flagged ? '3px solid #ef4444' : '1px solid var(--border)' }}>
                                                    <img 
                                                      src={img.image_url} 
                                                      alt="Upload" 
                                                      style={{ width: '100%', height: '100%', objectFit: 'cover', cursor: 'pointer' }} 
                                                      onClick={(e) => { e.stopPropagation(); setSelectedImage({ image: img, images: batch.images, currentIndex: batch.images.findIndex(i => i.id === img.id) }); }}
                                                    />
                                                    {img.is_flagged && (
                                                      <div 
                                                        title={img.flag_reason || 'Flagged by Admin'}
                                                        style={{ position: 'absolute', top: '6px', left: '6px', background: '#ef4444', color: 'white', padding: '2px 5px', borderRadius: '4px', fontSize: '9px', fontWeight: 'bold', cursor: 'help' }}
                                                      >
                                                        FLAGGED
                                                      </div>
                                                    )}
                                                  </div>
                                                ))}
                                              </div>
                                            )}
                                          </div>
                                        ))}
                                      </div>
                                    ) : (
                                      <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem', fontStyle: 'italic', padding: '0.5rem 0' }}>
                                        No field reports uploaded for this milestone yet.
                                      </div>
                                    )}
                                  </div>
                                );
                              })()}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        );
      })()}

      {activeTab === 'daily_updates' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <label style={{ fontSize: '0.9rem', fontWeight: 600 }}>Filter by Date:</label>
              <input 
                type="date" 
                className="form-control" 
                value={dailyUpdateFilter} 
                onChange={e => setDailyUpdateFilter(e.target.value)} 
                style={{ width: '150px' }}
              />
              {dailyUpdateFilter && (
                <button onClick={() => setDailyUpdateFilter('')} className="btn btn-ghost" style={{ padding: '0.25rem 0.5rem' }}>Clear</button>
              )}
            </div>
          </div>
          {dailyUpdates.length > 0 ? (
            dailyUpdates
              .filter(u => !dailyUpdateFilter || u.report_date.startsWith(dailyUpdateFilter))
              .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
              .map(update => (
              <div key={update.id} className="card" style={{ padding: '1.5rem' }}>
                <div 
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: expandedDailyUpdates[update.id] ? '1px solid var(--border)' : 'none', paddingBottom: expandedDailyUpdates[update.id] ? '1rem' : 0, marginBottom: expandedDailyUpdates[update.id] ? '1rem' : 0, cursor: 'pointer' }}
                  onClick={() => toggleDailyUpdate(update.id)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '32px', height: '32px', borderRadius: '50%', background: 'var(--surface-2)', color: 'var(--text-muted)' }}>
                      {expandedDailyUpdates[update.id] ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                    </div>
                    <div>
                      <h4 style={{ margin: '0 0 0.25rem 0', fontSize: '1.2rem', color: 'var(--primary)' }}>{new Date(update.report_date).toLocaleDateString()}</h4>
                      <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>Start Time: {update.start_time ? update.start_time.substring(0, 5) : 'N/A'}</span>
                    </div>
                  </div>
                  {isSuperAdmin && (
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button onClick={(e) => { e.stopPropagation(); openEditDailyUpdateModal(update); }} className="btn btn-ghost" style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem' }}>Edit</button>
                      <button onClick={(e) => { e.stopPropagation(); setDeleteDailyUpdateModal({ isOpen: true, updateId: update.id }); }} className="btn btn-ghost" style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem', color: '#ef4444' }}>Delete</button>
                    </div>
                  )}
                </div>

                {expandedDailyUpdates[update.id] && (
                  <div style={{ animation: 'slideDown 0.2s ease-out' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', marginBottom: '1.5rem' }}>
                      <div>
                        <h5 style={{ margin: '0 0 0.5rem 0', color: 'var(--text)' }}>👷 Man Power</h5>
                        <p style={{ margin: 0, fontSize: '0.95rem', color: 'var(--text-muted)' }}>{update.manpower || 'N/A'}</p>
                      </div>
                      <div>
                        <h5 style={{ margin: '0 0 0.5rem 0', color: 'var(--text)' }}>🚜 Machines / Vehicles</h5>
                        <p style={{ margin: 0, fontSize: '0.95rem', color: 'var(--text-muted)' }}>{update.machines || 'N/A'}</p>
                      </div>
                      <div>
                        <h5 style={{ margin: '0 0 0.5rem 0', color: 'var(--text)' }}>🌤️ Weather</h5>
                        <p style={{ margin: 0, fontSize: '0.95rem', color: 'var(--text-muted)' }}>{update.weather || 'N/A'}</p>
                      </div>
                      <div>
                        <h5 style={{ margin: '0 0 0.5rem 0', color: 'var(--text)' }}>📋 Planned Task</h5>
                        <p style={{ margin: 0, fontSize: '0.95rem', color: 'var(--text-muted)', whiteSpace: 'pre-wrap' }}>{update.planned_tasks || 'N/A'}</p>
                      </div>
                    </div>

                    {update.notes && (
                      <div style={{ marginBottom: '1.5rem', background: 'var(--surface-2)', padding: '1rem', borderRadius: 'var(--radius)' }}>
                        <h5 style={{ margin: '0 0 0.5rem 0', color: 'var(--text)' }}>📝 Notes</h5>
                        <p style={{ margin: 0, fontSize: '0.95rem', color: 'var(--text-muted)', whiteSpace: 'pre-wrap' }}>{update.notes}</p>
                      </div>
                    )}

                    {update.images && update.images.length > 0 && (
                      <div>
                        <h5 style={{ margin: '0 0 0.75rem 0', color: 'var(--text)' }}>📸 Photos</h5>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))', gap: '0.5rem' }}>
                          {update.images.map((img, idx) => (
                            <div key={img.id} style={{ aspectRatio: '1', borderRadius: 'var(--radius)', overflow: 'hidden', border: '1px solid var(--border)' }}>
                              <img 
                                src={img.image_url} 
                                alt="Daily Update" 
                                style={{ width: '100%', height: '100%', objectFit: 'cover', cursor: 'pointer' }}
                                onClick={(e) => { e.stopPropagation(); setSelectedImage({ image: img, images: update.images, currentIndex: idx }); }}
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))
          ) : (
            <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)', background: 'var(--surface)', borderRadius: 'var(--radius)' }}>
              No daily updates found for this project.
            </div>
          )}
        </div>
      )}

      {/* Fullscreen Image Modal */}
      {selectedImage && (
        <div 
          onClick={() => setSelectedImage(null)}
          style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(0,0,0,0.9)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            zIndex: 9999, padding: '2rem'
          }}
        >
          {selectedImage.currentIndex > 0 && (
            <button 
              onClick={(e) => { e.stopPropagation(); handlePrevImage(); }} 
              style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', background: 'rgba(255,255,255,0.2)', border: 'none', color: 'white', borderRadius: '50%', width: '40px', height: '40px', cursor: 'pointer', fontSize: '1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              ←
            </button>
          )}

          {selectedImage.currentIndex < selectedImage.images.length - 1 && (
            <button 
              onClick={(e) => { e.stopPropagation(); handleNextImage(); }} 
              style={{ position: 'absolute', right: '1rem', top: '50%', transform: 'translateY(-50%)', background: 'rgba(255,255,255,0.2)', border: 'none', color: 'white', borderRadius: '50%', width: '40px', height: '40px', cursor: 'pointer', fontSize: '1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              →
            </button>
          )}

          <img 
            src={selectedImage.image.image_url} 
            alt="Fullscreen" 
            style={{ maxHeight: '85vh', maxWidth: '100%', objectFit: 'contain', borderRadius: '8px' }} 
            onClick={e => e.stopPropagation()} // Prevent closing when clicking the image itself
          />
          {selectedImage.image.is_flagged && selectedImage.image.flag_reason && (
            <div style={{ marginTop: '1rem', color: '#ef4444', fontWeight: 'bold', background: 'rgba(0,0,0,0.7)', padding: '0.5rem 1rem', borderRadius: '4px' }}>
              FLAGGED: {selectedImage.image.flag_reason}
            </div>
          )}
          <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }} onClick={e => e.stopPropagation()}>
            <div style={{ color: 'white', display: 'flex', alignItems: 'center', marginRight: '1rem' }}>
              {selectedImage.currentIndex + 1} / {selectedImage.images.length}
            </div>
            <a 
              href={selectedImage.image.image_url} 
              download 
              target="_blank"
              rel="noreferrer"
              className="btn btn-primary"
            >
              Download
            </a>
            <button 
              onClick={() => handleFlagImage(selectedImage.image.id, selectedImage.image.is_flagged)} 
              className="btn" 
              style={{ background: selectedImage.image.is_flagged ? 'var(--surface)' : '#ef4444', color: selectedImage.image.is_flagged ? 'var(--text)' : 'white' }}
            >
              {selectedImage.image.is_flagged ? 'Unflag Image' : 'Flag Issue'}
            </button>
            <button onClick={() => setSelectedImage(null)} className="btn btn-ghost" style={{ color: 'white' }}>
              Close
            </button>
          </div>
        </div>
      )}

      {/* Edit Batch Modal */}
      {editModal.isOpen && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 1050, padding: '1rem'
        }}>
          <div className="card" style={{
            width: '100%', maxWidth: '600px', maxHeight: '90vh', overflowY: 'auto',
            animation: 'slideUp 0.3s ease-out'
          }}>
            <div style={{  borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: '1.25rem' }}>Edit Upload Batch</h2>
              <button onClick={() => setEditModal({ isOpen: false, batch: null })} className="btn btn-ghost" style={{ padding: '0.5rem' }}>✕</button>
            </div>
            
            <form onSubmit={handleUpdateBatch} style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              
              {/* Images Section */}
              <div>
                <h3 style={{ marginTop: 0, fontSize: '1.1rem', marginBottom: '1rem' }}>Manage Images</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
                  {editModal.batch.images?.map(img => (
                    <div key={img.id} style={{ position: 'relative', aspectRatio: '1', borderRadius: 'var(--radius)', overflow: 'hidden', border: '1px solid var(--border)' }}>
                      <img src={img.image_url} alt="Upload" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      <button 
                        type="button"
                        onClick={() => handleDeleteImage(img.id)}
                        style={{ position: 'absolute', top: '4px', right: '4px', background: 'rgba(239, 68, 68, 0.9)', color: 'white', border: 'none', borderRadius: '50%', width: '24px', height: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
                
                <div className="form-group">
                  <label className="btn btn-outline" style={{ display: 'flex', justifyContent: 'center', cursor: 'pointer', opacity: uploadingMore ? 0.7 : 1 }}>
                    {uploadingMore ? 'Uploading...' : '📸 Add More Images'}
                    <input 
                      type="file" 
                      multiple 
                      accept="image/jpeg,image/png,image/heic" 
                      style={{ display: 'none' }}
                      onChange={handleAddMoreImages}
                      disabled={uploadingMore}
                    />
                  </label>
                </div>
              </div>

              {/* <div className="card" style={{ padding: '1.25rem', borderLeft: '4px solid #3b82f6' }}>
                <h3 style={{ marginTop: 0, fontSize: '1.1rem', marginBottom: '0.5rem' }}>Editing Batch Metadata</h3>
              </div> */}

              <div style={{ display: 'flex', gap: '1rem' }}>
                <div className="form-group" style={{ flex: 1 }}>
                  <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, fontSize: '0.9rem' }}>Date *</label>
                  <input type="date" className="form-control" value={editFormData.work_date} onChange={e => setEditFormData({...editFormData, work_date: e.target.value})} required style={{ width: '100%' }} />
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, fontSize: '0.9rem' }}>Time</label>
                  <input type="time" className="form-control" value={editFormData.work_time} onChange={e => setEditFormData({...editFormData, work_time: e.target.value})} style={{ width: '100%' }} />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '1rem' }}>
                <div className="form-group" style={{ flex: 1 }}>
                  <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, fontSize: '0.9rem' }}>Uploaded By</label>
                  <input type="text" className="form-control" value={editFormData.uploaded_by} onChange={e => setEditFormData({...editFormData, uploaded_by: e.target.value})} style={{ width: '100%' }} />
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, fontSize: '0.9rem' }}>Participants</label>
                  <input type="text" className="form-control" value={editFormData.participants} onChange={e => setEditFormData({...editFormData, participants: e.target.value})} style={{ width: '100%' }} />
                </div>
              </div>
              
              <div style={{ display: 'flex', gap: '1rem' }}>
                <div className="form-group" style={{ flex: 1 }}>
                  <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, fontSize: '0.9rem' }}>Phase</label>
                  <select className="form-control" value={editFormData.phase} onChange={e => setEditFormData({...editFormData, phase: e.target.value})} style={{ width: '100%' }}>
                    <option value="general">General</option>
                    <option value="before">Before</option>
                    <option value="after">After</option>
                  </select>
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, fontSize: '0.9rem' }}>Table Number</label>
                  <input type="number" className="form-control" value={editFormData.table_number} onChange={e => setEditFormData({...editFormData, table_number: e.target.value})} style={{ width: '100%' }} />
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, fontSize: '0.9rem' }}>⚡ Quantity Done</label>
                  <input 
                    type="number" 
                    step="any" 
                    placeholder="e.g. 5" 
                    className="form-control" 
                    value={editFormData.quantity_done || ''} 
                    onChange={e => setEditFormData({...editFormData, quantity_done: e.target.value})} 
                    style={{ width: '100%' }} 
                  />
                </div>
              </div>

              <div className="form-group">
                <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, fontSize: '0.9rem' }}>Sub Section</label>
                <input type="text" className="form-control" value={editFormData.sub_section} onChange={e => setEditFormData({...editFormData, sub_section: e.target.value})} style={{ width: '100%' }} />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '1rem' }}>
                <button type="button" onClick={() => setEditModal({ isOpen: false, batch: null })} className="btn btn-ghost">Cancel</button>
                <button type="submit" disabled={submitting} className="btn btn-primary">{submitting ? 'Saving...' : 'Save Changes'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmDeleteModal 
        isOpen={deleteModal.isOpen}
        onClose={() => setDeleteModal({ isOpen: false, batchId: null })}
        onDeleted={() => {
          setDeleteModal({ isOpen: false, batchId: null });
          fetchProject();
        }}
        endpoint={deleteModal.batchId ? `/solar/upload-batches/${deleteModal.batchId}` : null}
        itemName="Upload Batch"
      />
      
      <ConfirmDeleteModal 
        isOpen={deleteMilestoneModal.isOpen}
        onClose={() => setDeleteMilestoneModal({ isOpen: false, sectionId: null })}
        onDeleted={() => {
          setDeleteMilestoneModal({ isOpen: false, sectionId: null });
          fetchProject();
        }}
        endpoint={deleteMilestoneModal.sectionId ? `/solar/milestones/${deleteMilestoneModal.sectionId}` : null}
        itemName="Project Milestone"
      />

      <ConfirmDeleteModal 
        isOpen={deleteDailyUpdateModal.isOpen}
        onClose={() => setDeleteDailyUpdateModal({ isOpen: false, updateId: null })}
        onDeleted={() => {
          setDeleteDailyUpdateModal({ isOpen: false, updateId: null });
          fetchDailyUpdates();
        }}
        endpoint={deleteDailyUpdateModal.updateId ? `/solar/daily-updates/${deleteDailyUpdateModal.updateId}` : null}
        itemName="Daily Update"
      />

      {/* Edit Daily Update Modal */}
      {editDailyUpdateModal.isOpen && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: '1rem' }}>
          <div className="card" style={{ padding: '2rem', width: '100%', maxWidth: '600px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.2rem' }}>Edit Daily Update</h3>
              <button onClick={() => setEditDailyUpdateModal({ isOpen: false, update: null })} style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontSize: '1.2rem' }}>✕</button>
            </div>

            <form onSubmit={handleUpdateDailyUpdate} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'flex', gap: '1rem' }}>
                <div className="form-group" style={{ flex: 1 }}>
                  <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, fontSize: '0.9rem' }}>Date *</label>
                  <input type="date" className="form-control" value={editDailyUpdateData.report_date} onChange={e => setEditDailyUpdateData({...editDailyUpdateData, report_date: e.target.value})} required style={{ width: '100%' }} />
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, fontSize: '0.9rem' }}>Start Time</label>
                  <input type="time" className="form-control" value={editDailyUpdateData.start_time} onChange={e => setEditDailyUpdateData({...editDailyUpdateData, start_time: e.target.value})} style={{ width: '100%' }} />
                </div>
              </div>

              <div className="form-group">
                <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, fontSize: '0.9rem' }}>Man Power</label>
                <input type="text" className="form-control" value={editDailyUpdateData.manpower} onChange={e => setEditDailyUpdateData({...editDailyUpdateData, manpower: e.target.value})} style={{ width: '100%' }} />
              </div>

              <div className="form-group">
                <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, fontSize: '0.9rem' }}>Machines / Vehicles</label>
                <input type="text" className="form-control" value={editDailyUpdateData.machines} onChange={e => setEditDailyUpdateData({...editDailyUpdateData, machines: e.target.value})} style={{ width: '100%' }} />
              </div>

              <div className="form-group">
                <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, fontSize: '0.9rem' }}>Weather</label>
                <input type="text" className="form-control" value={editDailyUpdateData.weather} onChange={e => setEditDailyUpdateData({...editDailyUpdateData, weather: e.target.value})} style={{ width: '100%' }} />
              </div>

              <div className="form-group">
                <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, fontSize: '0.9rem' }}>Planned Task</label>
                <textarea className="form-control" value={editDailyUpdateData.planned_tasks} onChange={e => setEditDailyUpdateData({...editDailyUpdateData, planned_tasks: e.target.value})} style={{ width: '100%', minHeight: '60px' }} />
              </div>

              <div className="form-group">
                <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, fontSize: '0.9rem' }}>Notes</label>
                <textarea className="form-control" value={editDailyUpdateData.notes} onChange={e => setEditDailyUpdateData({...editDailyUpdateData, notes: e.target.value})} style={{ width: '100%', minHeight: '60px' }} />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '1rem' }}>
                <button type="button" onClick={() => setEditDailyUpdateModal({ isOpen: false, update: null })} className="btn btn-ghost">Cancel</button>
                <button type="submit" disabled={submitting} className="btn btn-primary">{submitting ? 'Saving...' : 'Save Changes'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Milestone Modal */}
      {addMilestoneModal.isOpen && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }}>
          <div className="card" style={{ padding: '2rem', width: '100%', maxWidth: '500px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
              <h2 style={{ margin: 0, fontSize: '1.25rem' }}>Add Missing Milestone</h2>
              <button onClick={() => setAddMilestoneModal({ isOpen: false, templateId: '', insertAfterOrder: 0 })} className="btn btn-ghost" style={{ padding: '0.5rem' }}>✕</button>
            </div>
            
            <form onSubmit={handleAddMilestone} style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              <div className="form-group">
                <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 600 }}>Select Milestone Template *</label>
                <select 
                  className="form-control" 
                  value={addMilestoneModal.templateId}
                  onChange={e => setAddMilestoneModal(prev => ({ ...prev, templateId: e.target.value }))}
                  required
                  style={{ width: '100%' }}
                >
                  <option value="">-- Select Template --</option>
                  {Object.entries(
                    templates.reduce((acc, t) => {
                      const cat = t.category || 'General';
                      if (!acc[cat]) acc[cat] = [];
                      acc[cat].push(t);
                      return acc;
                    }, {})
                  ).map(([cat, list]) => (
                    <optgroup key={cat} label={`📂 ${cat}`}>
                      {list.map(t => (
                        <option key={t.id} value={t.id}>
                          {t.name} {t.target_qty ? `(${Number(t.target_qty).toLocaleString()} ${t.unit || ''})` : (t.unit ? `(${t.unit})` : '')}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 600 }}>Insert Position *</label>
                <select 
                  className="form-control" 
                  value={addMilestoneModal.insertAfterOrder}
                  onChange={e => setAddMilestoneModal(prev => ({ ...prev, insertAfterOrder: Number(e.target.value) }))}
                  required
                  style={{ width: '100%' }}
                >
                  <option value={0}>At the Beginning</option>
                  {project.sections?.map(s => (
                    <option key={s.id} value={s.sort_order}>After: {s.name}</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '1rem' }}>
                <button type="button" onClick={() => setAddMilestoneModal({ isOpen: false, templateId: '', insertAfterOrder: 0 })} className="btn btn-ghost">Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? 'Adding...' : 'Add Milestone'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Flag Reason Modal */}
      {flagReasonModal.isOpen && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000 }}>
          <div className="card" style={{ padding: '2rem', width: '100%', maxWidth: '500px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
              <h2 style={{ margin: 0, fontSize: '1.25rem' }}>Flag Image</h2>
              <button onClick={() => setFlagReasonModal({ isOpen: false, imageId: null, reason: '' })} className="btn btn-ghost" style={{ padding: '0.5rem' }}>✕</button>
            </div>
            
            <form onSubmit={submitFlagReason} style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              <div className="form-group">
                <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 600 }}>Reason for flagging (optional)</label>
                <textarea 
                  className="form-control" 
                  placeholder="e.g. Blurry image, wrong angle..."
                  value={flagReasonModal.reason}
                  onChange={e => setFlagReasonModal(prev => ({ ...prev, reason: e.target.value }))}
                  style={{ width: '100%', minHeight: '80px', resize: 'vertical' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '1rem' }}>
                <button type="button" onClick={() => setFlagReasonModal({ isOpen: false, imageId: null, reason: '' })} className="btn btn-ghost">Cancel</button>
                <button type="submit" className="btn btn-primary" style={{ background: '#ef4444', color: 'white' }} disabled={submitting}>
                  {submitting ? 'Flagging...' : 'Flag Image'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Milestone BOQ Settings Modal */}
      {editMilestoneModal.isOpen && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000, padding: '1rem' }}>
          <div className="card" style={{ padding: '2rem', width: '100%', maxWidth: '550px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.75rem' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.25rem' }}>Edit Milestone BOQ Settings</h2>
                <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Configure targets, category, and engineering units</span>
              </div>
              <button 
                onClick={() => setEditMilestoneModal({ isOpen: false, section: null, name: '', category: '', unit: '', target_qty: '', expected_images: 10, notes: '' })} 
                className="btn btn-ghost" 
                style={{ padding: '0.5rem' }}
              >
                ✕
              </button>
            </div>
            
            <form onSubmit={handleUpdateMilestone} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div className="form-group">
                <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 600, fontSize: '0.9rem' }}>Milestone Name *</label>
                <input 
                  type="text" 
                  className="form-control" 
                  value={editMilestoneModal.name} 
                  onChange={e => setEditMilestoneModal(prev => ({ ...prev, name: e.target.value }))} 
                  required 
                  style={{ width: '100%' }} 
                />
              </div>

              <div style={{ display: 'flex', gap: '1rem' }}>
                <div className="form-group" style={{ flex: 1 }}>
                  <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 600, fontSize: '0.9rem' }}>BOQ Category *</label>
                  <select 
                    className="form-control" 
                    value={editMilestoneModal.category} 
                    onChange={e => setEditMilestoneModal(prev => ({ ...prev, category: e.target.value }))}
                    style={{ width: '100%' }}
                  >
                    <option value="PV Installation">☀️ PV Installation</option>
                    <option value="Inverter Installation">⚡ Inverter Installation</option>
                    <option value="Earthing & Lightning">🛡️ Earthing & Lightning</option>
                    <option value="AC Electrical Works">🔌 AC Electrical Works</option>
                    <option value="HT Installation">🏭 HT Installation</option>
                    <option value="Mobilisation & Acceptance">📋 Mobilisation & Acceptance</option>
                    <option value="General">General</option>
                  </select>
                </div>

                <div className="form-group" style={{ flex: 1 }}>
                  <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 600, fontSize: '0.9rem' }}>Unit of Measure</label>
                  <select 
                    className="form-control" 
                    value={editMilestoneModal.unit} 
                    onChange={e => setEditMilestoneModal(prev => ({ ...prev, unit: e.target.value }))}
                    style={{ width: '100%' }}
                  >
                    <option value="Tables">Tables</option>
                    <option value="Inverters">Inverters</option>
                    <option value="Meters (m)">Meters (m)</option>
                    <option value="Pits">Pits</option>
                    <option value="Poles">Poles</option>
                    <option value="Stations">Stations</option>
                    <option value="Rooms">Rooms</option>
                    <option value="Nos">Nos</option>
                    <option value="Sets">Sets</option>
                    <option value="Site">Site</option>
                    <option value="Lot">Lot</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '1rem' }}>
                <div className="form-group" style={{ flex: 1 }}>
                  <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 600, fontSize: '0.9rem' }}>Target Quantity</label>
                  <input 
                    type="number" 
                    step="any"
                    placeholder="e.g. 384"
                    className="form-control" 
                    value={editMilestoneModal.target_qty} 
                    onChange={e => setEditMilestoneModal(prev => ({ ...prev, target_qty: e.target.value }))} 
                    style={{ width: '100%' }} 
                  />
                </div>

                <div className="form-group" style={{ flex: 1 }}>
                  <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 600, fontSize: '0.9rem' }}>Expected Photos</label>
                  <input 
                    type="number" 
                    min="1"
                    className="form-control" 
                    value={editMilestoneModal.expected_images} 
                    onChange={e => setEditMilestoneModal(prev => ({ ...prev, expected_images: e.target.value }))} 
                    style={{ width: '100%' }} 
                  />
                </div>
              </div>

              {/* Checklist & Image Rules Builder */}
              <div style={{ 
                background: 'var(--surface-2)', 
                border: '1px solid var(--border)', 
                borderRadius: 'var(--radius)', 
                padding: '1rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.65rem'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <h4 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      📸 Inspection Rules & Photo Placeholders
                    </h4>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      Placeholders will show up for field supervisors to submit photos against.
                    </span>
                  </div>
                  <span style={{ 
                    fontSize: '0.72rem', 
                    fontWeight: 700, 
                    background: 'var(--primary)', 
                    color: 'white', 
                    padding: '0.15rem 0.45rem', 
                    borderRadius: '999px' 
                  }}>
                    {editMilestoneModal.checklist_rules?.length || 0} Rules
                  </span>
                </div>

                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <input 
                    type="text" 
                    className="form-control" 
                    placeholder="Add inspection or evidence rule..."
                    value={newMilestoneRuleText}
                    onChange={e => setNewMilestoneRuleText(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddMilestoneRule();
                      }
                    }}
                    style={{ flex: 1, fontSize: '0.85rem' }}
                  />
                  <button 
                    type="button" 
                    onClick={handleAddMilestoneRule} 
                    className="btn btn-primary"
                    style={{ whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.8rem', padding: '0.4rem 0.75rem' }}
                  >
                    <Plus size={15} /> Add
                  </button>
                </div>

                {editMilestoneModal.checklist_rules?.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', maxHeight: '180px', overflowY: 'auto', marginTop: '0.35rem' }}>
                    {editMilestoneModal.checklist_rules.map((rule, idx) => (
                      <div 
                        key={idx} 
                        style={{ 
                          display: 'flex', 
                          alignItems: 'center', 
                          justifyContent: 'space-between', 
                          background: 'var(--surface)', 
                          padding: '0.4rem 0.65rem', 
                          borderRadius: 'var(--radius)', 
                          border: '1px solid var(--border)',
                          fontSize: '0.82rem'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: 1, marginRight: '0.5rem' }}>
                          <span style={{ 
                            background: 'rgba(59,130,246,0.1)', 
                            color: '#3b82f6', 
                            fontWeight: 700, 
                            fontSize: '0.72rem', 
                            padding: '0.1rem 0.35rem', 
                            borderRadius: '3px',
                            minWidth: '20px',
                            textAlign: 'center'
                          }}>
                            {idx + 1}
                          </span>
                          <span style={{ color: 'var(--text)', wordBreak: 'break-word' }}>{rule}</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                          <button 
                            type="button" 
                            onClick={() => handleMoveMilestoneRule(idx, idx - 1)} 
                            disabled={idx === 0}
                            className="btn btn-ghost" 
                            style={{ padding: '0.15rem 0.35rem', fontSize: '0.75rem', opacity: idx === 0 ? 0.3 : 1 }}
                            title="Move Up"
                          >
                            ▲
                          </button>
                          <button 
                            type="button" 
                            onClick={() => handleMoveMilestoneRule(idx, idx + 1)} 
                            disabled={idx === editMilestoneModal.checklist_rules.length - 1}
                            className="btn btn-ghost" 
                            style={{ padding: '0.15rem 0.35rem', fontSize: '0.75rem', opacity: idx === editMilestoneModal.checklist_rules.length - 1 ? 0.3 : 1 }}
                            title="Move Down"
                          >
                            ▼
                          </button>
                          <button 
                            type="button" 
                            onClick={() => handleRemoveMilestoneRule(idx)} 
                            className="btn btn-ghost" 
                            style={{ padding: '0.15rem 0.35rem', color: '#ef4444' }}
                            title="Delete Rule"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontStyle: 'italic', padding: '0.35rem', textAlign: 'center' }}>
                    No specific checklist rules configured.
                  </div>
                )}
              </div>

              <div className="form-group">
                <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 600, fontSize: '0.9rem' }}>Notes / BOQ Specs (optional)</label>
                <textarea 
                  className="form-control" 
                  placeholder="e.g. 360 normal soil + 24 weathered rock tables..."
                  value={editMilestoneModal.notes} 
                  onChange={e => setEditMilestoneModal(prev => ({ ...prev, notes: e.target.value }))} 
                  style={{ width: '100%', minHeight: '70px', resize: 'vertical' }} 
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', marginTop: '0.5rem' }}>
                <button 
                  type="button" 
                  onClick={() => setEditMilestoneModal({ isOpen: false, section: null, name: '', category: '', unit: '', target_qty: '', expected_images: 10, notes: '' })} 
                  className="btn btn-ghost"
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? 'Saving...' : 'Save Settings'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};

export default SolarProjectDetail;
