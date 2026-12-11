import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Factory, Plus, ArrowRightLeft, Search, MapPin, Zap, Wrench, Cpu,
  FileCheck2, X, Sun
} from 'lucide-react';
import api from '../../../services/api';
import toast from 'react-hot-toast';
import { OM_PRIMARY, PLANT_STATUS_META, formatCapacity } from './omConstants';

const EMPTY_FORM = {
  name: '',
  ownership_type: 'in_house',
  client_name: '',
  client_contact_name: '',
  client_contact_phone: '',
  client_contact_email: '',
  location_address: '',
  district: '',
  latitude: '',
  longitude: '',
  dc_capacity_kwp: '',
  ac_capacity_kw: '',
  grid_utility: 'CEB',
  grid_connection_type: '33kV',
  tariff_lkr_per_kwh: '',
  cod_date: '',
  handover_date: '',
  design_pr: 80,
  expected_annual_yield_mwh: '',
  inverter_brand: 'Sungrow',
  monitoring_portal_type: 'iSolarCloud',
  monitoring_portal_url: '',
  monitoring_station_id: '',
  has_weather_station: true,
  has_pyranometer: true,
  irradiance_source: 'pyranometer',
  contract_type: 'none',
  guaranteed_availability_pct: 98,
  annual_om_fee_lkr: '',
  status: 'in_om',
  notes: '',
};

const OmPlants = () => {
  const navigate = useNavigate();
  const [plants, setPlants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [ownershipFilter, setOwnershipFilter] = useState('');

  // Create Plant Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  // Handover Modal
  const [showHandoverModal, setShowHandoverModal] = useState(false);
  const [candidates, setCandidates] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [handoverForm, setHandoverForm] = useState({
    dc_capacity_kwp: '',
    ac_capacity_kw: '',
    district: '',
    latitude: '',
    longitude: '',
    grid_utility: 'CEB',
    grid_connection_type: '33kV',
    tariff_lkr_per_kwh: '',
    cod_date: new Date().toISOString().slice(0, 10),
    inverter_brand: 'Sungrow',
    monitoring_portal_type: 'iSolarCloud',
    has_weather_station: true,
    has_pyranometer: true,
    irradiance_source: 'pyranometer',
  });

  const fetchPlants = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (search) params.search = search;
      if (ownershipFilter) params.ownership_type = ownershipFilter;
      const res = await api.get('/solar/om/plants', { params });
      setPlants(res.data || []);
    } catch {
      toast.error('Failed to load O&M plants');
    } finally {
      setLoading(false);
    }
  }, [search, ownershipFilter]);

  useEffect(() => {
    fetchPlants();
  }, [fetchPlants]);

  const openHandoverModal = async () => {
    setShowHandoverModal(true);
    try {
      const res = await api.get('/solar/om/plants/handover-candidates');
      setCandidates(res.data || []);
    } catch {
      toast.error('Failed to load construction projects');
    }
  };

  const handleCreatePlant = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { ...form };
      ['latitude', 'longitude', 'ac_capacity_kw', 'tariff_lkr_per_kwh', 'expected_annual_yield_mwh', 'annual_om_fee_lkr'].forEach(k => {
        if (payload[k] === '') payload[k] = null;
      });
      await api.post('/solar/om/plants', payload);
      toast.success('O&M Plant registered with IEC 62446-1 handover checklist');
      setShowCreateModal(false);
      setForm(EMPTY_FORM);
      fetchPlants();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to register plant');
    } finally {
      setSaving(false);
    }
  };

  const handleHandoverSubmit = async (e) => {
    e.preventDefault();
    if (!selectedProjectId) {
      toast.error('Please select a construction project to hand over');
      return;
    }
    setSaving(true);
    try {
      const payload = { ...handoverForm };
      ['latitude', 'longitude', 'ac_capacity_kw', 'tariff_lkr_per_kwh'].forEach(k => {
        if (payload[k] === '') payload[k] = null;
      });
      const res = await api.post(`/solar/om/plants/handover/${selectedProjectId}`, payload);
      toast.success('Project successfully handed over to O&M!');
      setShowHandoverModal(false);
      setSelectedProjectId('');
      fetchPlants();
      if (res.data?.id) {
        navigate(`/solar/om/admin/plants/${res.data.id}`);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Handover failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Header */}
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.6rem', marginBottom: '0.2rem' }}>Solar Plants Register</h1>
          <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.875rem' }}>
            Utility-scale ground-mount plants under O&M (in-house handovers & third-party contracts)
          </p>
        </div>

        <div className="header-controls" style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
          <button className="btn btn-outline" onClick={openHandoverModal}>
            <ArrowRightLeft size={16} /> Hand Over from Project
          </button>
          <button className="btn btn-primary" onClick={() => setShowCreateModal(true)}>
            <Plus size={16} /> Add Plant
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="card" style={{ padding: '1rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ flex: 1, minWidth: '220px', position: 'relative' }}>
          <Search size={16} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            type="text"
            className="form-control"
            style={{ paddingLeft: '2.2rem' }}
            placeholder="Search by plant name, code, client, district, inverter brand..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <select
          className="form-control"
          style={{ width: 'auto', minWidth: '170px' }}
          value={ownershipFilter}
          onChange={e => setOwnershipFilter(e.target.value)}
        >
          <option value="">All Ownership Types</option>
          <option value="in_house">Built by Us (In-House)</option>
          <option value="third_party">Third-Party O&M</option>
        </select>
      </div>

      {/* Plant Cards Grid */}
      {loading ? (
        <div className="card" style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>Loading plants...</div>
      ) : plants.length === 0 ? (
        <div className="card" style={{ padding: '3rem', textAlign: 'center' }}>
          <Factory size={40} color={OM_PRIMARY} style={{ margin: '0 auto 0.75rem' }} />
          <h3>No O&M Plants Registered Yet</h3>
          <p style={{ color: 'var(--text-muted)', maxWidth: '460px', margin: '0.5rem auto 1.25rem' }}>
            Start by handing over a commissioned construction project from Solar Projects, or register a utility-scale plant directly (including future third-party O&M plants).
          </p>
          <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button className="btn btn-outline" onClick={openHandoverModal}>
              <ArrowRightLeft size={16} /> Hand Over from Construction
            </button>
            <button className="btn btn-primary" onClick={() => setShowCreateModal(true)}>
              <Plus size={16} /> Register New Plant
            </button>
          </div>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '1.25rem' }}>
          {plants.map(p => {
            const st = PLANT_STATUS_META[p.status] || PLANT_STATUS_META.in_om;
            return (
              <div
                key={p.id}
                className="card"
                onClick={() => navigate(`/solar/om/admin/plants/${p.id}`)}
                style={{
                  cursor: 'pointer',
                  padding: '1.25rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.85rem',
                  borderTop: `3px solid ${p.critical_work_orders_count > 0 ? '#ef4444' : OM_PRIMARY}`,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.2rem' }}>
                      <span style={{ fontSize: '0.72rem', fontWeight: 700, color: OM_PRIMARY }}>{p.plant_code}</span>
                      <span style={{
                        fontSize: '0.68rem', fontWeight: 600, padding: '0.1rem 0.45rem', borderRadius: '999px',
                        background: p.ownership_type === 'third_party' ? '#fef3c7' : '#ede9fe',
                        color: p.ownership_type === 'third_party' ? '#b45309' : '#6d28d9',
                      }}>
                        {p.ownership_type === 'third_party' ? '3rd-Party' : 'In-House'}
                      </span>
                    </div>
                    <h3 style={{ fontSize: '1.1rem', margin: 0 }}>{p.name}</h3>
                    {p.client_name && (
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Client: {p.client_name}</div>
                    )}
                  </div>
                  <span style={{
                    fontSize: '0.72rem', fontWeight: 700, padding: '0.2rem 0.55rem',
                    borderRadius: '999px', background: st.bg, color: st.color, whiteSpace: 'nowrap'
                  }}>
                    {st.label}
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem', fontSize: '0.82rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--text-secondary)' }}>
                    <Zap size={15} color={OM_PRIMARY} /> <strong>{formatCapacity(p.dc_capacity_kwp)}</strong> DC
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--text-secondary)' }}>
                    <MapPin size={15} color="var(--text-muted)" /> {p.district || p.location_address || 'Sri Lanka'}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--text-secondary)' }}>
                    <Sun size={15} color="#f59e0b" /> {p.inverter_brand || 'Brand TBD'} · {p.irradiance_source}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--text-secondary)' }}>
                    <FileCheck2 size={15} color="#10b981" /> Docs: {p.verified_docs_count || 0}/{p.total_docs_count || 0}
                  </div>
                </div>

                <div style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  paddingTop: '0.75rem', borderTop: '1px solid var(--surface-2)', fontSize: '0.8rem'
                }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--text-muted)' }}>
                    <Cpu size={14} /> {p.assets_count || 0} assets
                  </span>
                  <span style={{
                    display: 'flex', alignItems: 'center', gap: '0.35rem', fontWeight: 600,
                    color: p.open_work_orders_count > 0 ? '#dc2626' : '#059669'
                  }}>
                    <Wrench size={14} /> {p.open_work_orders_count || 0} open WOs
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Handover from Construction Project Modal */}
      {showHandoverModal && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1100,
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem'
        }}>
          <div className="card" style={{ width: '100%', maxWidth: '640px', maxHeight: '90vh', overflowY: 'auto', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0 }}>Hand Over Construction Project to O&M</h3>
              <button className="icon-btn" onClick={() => setShowHandoverModal(false)}><X size={20} /></button>
            </div>
            <form onSubmit={handleHandoverSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label className="form-label">Select Solar Construction Project *</label>
                <select
                  className="form-control"
                  value={selectedProjectId}
                  onChange={e => setSelectedProjectId(e.target.value)}
                  required
                >
                  <option value="">-- Choose a project --</option>
                  {candidates.map(proj => (
                    <option key={proj.id} value={proj.id}>
                      {proj.name} ({proj.status}) {proj.site?.name ? `– ${proj.site.name}` : ''}
                    </option>
                  ))}
                </select>
                {candidates.length === 0 && (
                  <small style={{ color: 'var(--text-muted)' }}>No un-handed-over construction projects found.</small>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">DC Capacity (kWp) *</label>
                  <input type="number" step="0.01" className="form-control" required
                    placeholder="e.g. 50000 for 50 MWp"
                    value={handoverForm.dc_capacity_kwp}
                    onChange={e => setHandoverForm({ ...handoverForm, dc_capacity_kwp: e.target.value })}
                  />
                </div>
                <div>
                  <label className="form-label">AC Capacity (kW)</label>
                  <input type="number" step="0.01" className="form-control"
                    placeholder="Auto-estimated if blank"
                    value={handoverForm.ac_capacity_kw}
                    onChange={e => setHandoverForm({ ...handoverForm, ac_capacity_kw: e.target.value })}
                  />
                </div>
                <div>
                  <label className="form-label">District</label>
                  <input type="text" className="form-control" placeholder="e.g. Hambantota"
                    value={handoverForm.district}
                    onChange={e => setHandoverForm({ ...handoverForm, district: e.target.value })}
                  />
                </div>
                <div>
                  <label className="form-label">Tariff (LKR / kWh)</label>
                  <input type="number" step="0.01" className="form-control" placeholder="e.g. 37.00"
                    value={handoverForm.tariff_lkr_per_kwh}
                    onChange={e => setHandoverForm({ ...handoverForm, tariff_lkr_per_kwh: e.target.value })}
                  />
                </div>
                <div>
                  <label className="form-label">Latitude (for Map)</label>
                  <input type="number" step="0.000001" className="form-control" placeholder="e.g. 6.1246"
                    value={handoverForm.latitude}
                    onChange={e => setHandoverForm({ ...handoverForm, latitude: e.target.value })}
                  />
                </div>
                <div>
                  <label className="form-label">Longitude (for Map)</label>
                  <input type="number" step="0.000001" className="form-control" placeholder="e.g. 81.1185"
                    value={handoverForm.longitude}
                    onChange={e => setHandoverForm({ ...handoverForm, longitude: e.target.value })}
                  />
                </div>
                <div>
                  <label className="form-label">Inverter Brand</label>
                  <input type="text" className="form-control" placeholder="e.g. Sungrow, Huawei, SMA"
                    value={handoverForm.inverter_brand}
                    onChange={e => setHandoverForm({ ...handoverForm, inverter_brand: e.target.value })}
                  />
                </div>
                <div>
                  <label className="form-label">Irradiance Source</label>
                  <select className="form-control" value={handoverForm.irradiance_source}
                    onChange={e => setHandoverForm({ ...handoverForm, irradiance_source: e.target.value })}>
                    <option value="pyranometer">On-site Pyranometer / Weather Station</option>
                    <option value="satellite">Satellite Irradiance (Open-Meteo)</option>
                    <option value="manual">Manual Daily Entry</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.65rem', marginTop: '0.5rem' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowHandoverModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Handing Over...' : 'Complete Handover to O&M'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Direct / Third-Party Plant Modal */}
      {showCreateModal && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1100,
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem'
        }}>
          <div className="card" style={{ width: '100%', maxWidth: '720px', maxHeight: '90vh', overflowY: 'auto', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0 }}>Register New Utility-Scale Solar Plant</h3>
              <button className="icon-btn" onClick={() => setShowCreateModal(false)}><X size={20} /></button>
            </div>
            <form onSubmit={handleCreatePlant} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">Plant Name *</label>
                  <input type="text" className="form-control" required placeholder="e.g. Hambantota 50MW Solar Park"
                    value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">Plant Scope / Ownership *</label>
                  <select className="form-control" value={form.ownership_type} onChange={e => setForm({ ...form, ownership_type: e.target.value })}>
                    <option value="in_house">Built by Us (In-House)</option>
                    <option value="third_party">Third-Party Plant (O&M Contract)</option>
                  </select>
                </div>
                <div>
                  <label className="form-label">Client Name</label>
                  <input type="text" className="form-control" placeholder="Asset Owner / SPV"
                    value={form.client_name} onChange={e => setForm({ ...form, client_name: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">District</label>
                  <input type="text" className="form-control" placeholder="e.g. Hambantota"
                    value={form.district} onChange={e => setForm({ ...form, district: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">DC Capacity (kWp) *</label>
                  <input type="number" step="0.01" className="form-control" required placeholder="e.g. 50000"
                    value={form.dc_capacity_kwp} onChange={e => setForm({ ...form, dc_capacity_kwp: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">AC Capacity (kW)</label>
                  <input type="number" step="0.01" className="form-control" placeholder="e.g. 42500"
                    value={form.ac_capacity_kw} onChange={e => setForm({ ...form, ac_capacity_kw: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">Grid Utility & Connection</label>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <select className="form-control" value={form.grid_utility} onChange={e => setForm({ ...form, grid_utility: e.target.value })}>
                      <option value="CEB">CEB</option>
                      <option value="LECO">LECO</option>
                      <option value="Other">Other</option>
                    </select>
                    <input type="text" className="form-control" placeholder="33kV / 132kV"
                      value={form.grid_connection_type} onChange={e => setForm({ ...form, grid_connection_type: e.target.value })} />
                  </div>
                </div>
                <div>
                  <label className="form-label">Tariff (LKR / kWh)</label>
                  <input type="number" step="0.01" className="form-control" placeholder="e.g. 37.00"
                    value={form.tariff_lkr_per_kwh} onChange={e => setForm({ ...form, tariff_lkr_per_kwh: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">Latitude</label>
                  <input type="number" step="0.000001" className="form-control" placeholder="6.1246"
                    value={form.latitude} onChange={e => setForm({ ...form, latitude: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">Longitude</label>
                  <input type="number" step="0.000001" className="form-control" placeholder="81.1185"
                    value={form.longitude} onChange={e => setForm({ ...form, longitude: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">Inverter Brand</label>
                  <input type="text" className="form-control" placeholder="Sungrow, Huawei, SMA..."
                    value={form.inverter_brand} onChange={e => setForm({ ...form, inverter_brand: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">Monitoring Portal</label>
                  <input type="text" className="form-control" placeholder="iSolarCloud, FusionSolar, Manual..."
                    value={form.monitoring_portal_type} onChange={e => setForm({ ...form, monitoring_portal_type: e.target.value })} />
                </div>
                <div>
                  <label className="form-label">Irradiance Source</label>
                  <select className="form-control" value={form.irradiance_source} onChange={e => setForm({ ...form, irradiance_source: e.target.value })}>
                    <option value="pyranometer">On-site Pyranometer</option>
                    <option value="satellite">Satellite Irradiance</option>
                    <option value="manual">Manual Daily Entry</option>
                  </select>
                </div>
                <div>
                  <label className="form-label">COD Date</label>
                  <input type="date" className="form-control"
                    value={form.cod_date} onChange={e => setForm({ ...form, cod_date: e.target.value })} />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '1.5rem', fontSize: '0.85rem' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={form.has_weather_station} onChange={e => setForm({ ...form, has_weather_station: e.target.checked })} />
                  Has Weather Station
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={form.has_pyranometer} onChange={e => setForm({ ...form, has_pyranometer: e.target.checked })} />
                  Has Pyranometer
                </label>
              </div>

              <div>
                <label className="form-label">Notes</label>
                <textarea className="form-control" rows={2} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.65rem' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowCreateModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Registering...' : 'Register Plant'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default OmPlants;
