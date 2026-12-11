import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Zap, Factory, Wrench, AlertTriangle, Clock, TrendingDown,
  RefreshCw, MapPin, ShieldAlert, ArrowRight, Activity, Plus
} from 'lucide-react';
import {
  ResponsiveContainer, PieChart, Pie, Cell, Tooltip,
  BarChart, Bar, XAxis, YAxis, CartesianGrid
} from 'recharts';
import { MapContainer, TileLayer, CircleMarker, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import api from '../../../services/api';
import toast from 'react-hot-toast';
import {
  OM_PRIMARY, SEVERITY_META, WO_STATUS_META,
  formatCapacity, formatCurrencyLkr
} from './omConstants';

const HEALTH_COLOR = {
  normal: '#10b981',
  warning: '#f59e0b',
  critical: '#ef4444',
  inactive: '#6b7280',
};

const OmDashboard = () => {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [ownershipFilter, setOwnershipFilter] = useState('');
  const [plantFilter, setPlantFilter] = useState('');

  const fetchStats = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (ownershipFilter) params.ownership_type = ownershipFilter;
      if (plantFilter) params.plant_id = plantFilter;
      const res = await api.get('/solar/om/dashboard/stats', { params });
      setData(res.data);
    } catch {
      toast.error('Failed to load O&M dashboard statistics');
    } finally {
      setLoading(false);
    }
  }, [ownershipFilter, plantFilter]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  const kpis = data?.kpis || {};
  const plants = data?.plants || [];
  const slaAlerts = data?.sla_alerts || [];
  const activities = data?.recent_activities || [];

  const severityChartData = Object.entries(data?.work_orders_by_severity || {}).map(([key, value]) => ({
    name: key,
    value,
    color: SEVERITY_META[key]?.color || OM_PRIMARY,
  })).filter(d => d.value > 0);

  const ageingChartData = [
    { bucket: '0–24h', count: data?.work_orders_ageing?.['0_24h'] || 0 },
    { bucket: '1–3d',  count: data?.work_orders_ageing?.['1_3d'] || 0 },
    { bucket: '3–7d',  count: data?.work_orders_ageing?.['3_7d'] || 0 },
    { bucket: '>7d',   count: data?.work_orders_ageing?.['over_7d'] || 0 },
  ];

  const mappedPlants = plants.filter(p => p.latitude && p.longitude);
  const mapCenter = mappedPlants.length > 0
    ? [mappedPlants[0].latitude, mappedPlants[0].longitude]
    : [6.85, 80.75]; // Sri Lanka center

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Header + Global Filters */}
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.6rem', marginBottom: '0.2rem' }}>Solar O&M Dashboard</h1>
          <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.875rem' }}>
            Utility-scale portfolio health, corrective work orders, SLA compliance & field status
          </p>
        </div>

        <div className="header-controls" style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            className="form-control"
            style={{ width: 'auto', minWidth: '150px' }}
            value={ownershipFilter}
            onChange={e => setOwnershipFilter(e.target.value)}
          >
            <option value="">All Portfolios</option>
            <option value="in_house">Built by Us (In-House)</option>
            <option value="third_party">Third-Party O&M</option>
          </select>

          <select
            className="form-control"
            style={{ width: 'auto', minWidth: '170px' }}
            value={plantFilter}
            onChange={e => setPlantFilter(e.target.value)}
          >
            <option value="">All Plants ({plants.length})</option>
            {plants.map(p => (
              <option key={p.id} value={p.id}>{p.plant_code} – {p.name}</option>
            ))}
          </select>

          <button className="btn btn-outline" onClick={fetchStats} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>

          <button className="btn btn-primary" onClick={() => navigate('/solar/om/admin/work-orders?new=1')}>
            <Plus size={16} /> Log Fault / WO
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1rem' }}>
        <div className="card" style={{ padding: '1.25rem', borderTop: `3px solid ${OM_PRIMARY}` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Capacity Under O&M</span>
            <Zap size={18} color={OM_PRIMARY} />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 700, color: 'var(--dark)' }}>
            {formatCapacity(kpis.total_dc_kwp)}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
            {kpis.active_plants || 0} active / {kpis.total_plants || 0} plants · {kpis.in_house_plants || 0} in-house · {kpis.third_party_plants || 0} 3rd-party
          </div>
        </div>

        <div className="card" style={{ padding: '1.25rem', borderTop: '3px solid #ef4444' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Open Work Orders</span>
            <Wrench size={18} color="#ef4444" />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 700, color: 'var(--dark)' }}>
            {kpis.open_work_orders || 0}
          </div>
          <div style={{ fontSize: '0.78rem', marginTop: '0.25rem', display: 'flex', gap: '0.5rem' }}>
            <span style={{ color: '#dc2626', fontWeight: 600 }}>P1: {kpis.p1_open || 0}</span>
            <span style={{ color: '#ea580c', fontWeight: 600 }}>P2: {kpis.p2_open || 0}</span>
            <span style={{ color: 'var(--text-muted)' }}>· {kpis.faulty_assets || 0} faulty assets</span>
          </div>
        </div>

        <div className="card" style={{ padding: '1.25rem', borderTop: '3px solid #f59e0b' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>SLA Breaches / At Risk</span>
            <AlertTriangle size={18} color="#f59e0b" />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 700, color: (kpis.sla_breached_count || 0) > 0 ? '#dc2626' : '#059669' }}>
            {kpis.sla_breached_count || 0} <span style={{ fontSize: '0.9rem', fontWeight: 500, color: 'var(--text-muted)' }}>breached</span>
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
            {kpis.sla_at_risk_count || 0} due within 12h · {kpis.active_technician_links || 0} active field links
          </div>
        </div>

        <div className="card" style={{ padding: '1.25rem', borderTop: '3px solid #0284c7' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Response / MTTR (MTD)</span>
            <Clock size={18} color="#0284c7" />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 700, color: 'var(--dark)' }}>
            {kpis.mttr_hours_mtd || 0}h <span style={{ fontSize: '0.9rem', fontWeight: 500, color: 'var(--text-muted)' }}>MTTR</span>
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
            Avg Response: {kpis.avg_response_hours_mtd || 0}h · {kpis.total_assets || 0} registered assets
          </div>
        </div>

        <div className="card" style={{ padding: '1.25rem', borderTop: '3px solid #ec4899' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Est. Lost Revenue (MTD)</span>
            <TrendingDown size={18} color="#ec4899" />
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 700, color: 'var(--dark)' }}>
            {formatCurrencyLkr(kpis.estimated_lost_lkr_mtd)}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
            {Number(kpis.estimated_lost_kwh_mtd || 0).toLocaleString()} kWh est. loss · {kpis.expiring_warranties_90d || 0} warranties &lt;90d
          </div>
        </div>
      </div>

      {/* Plant Map + SLA Alerts */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.25rem' }}>
        {/* Portfolio Map */}
        <div className="card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: '1.05rem', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <MapPin size={18} color={OM_PRIMARY} /> Plant Health Map
            </h3>
            <div style={{ display: 'flex', gap: '0.75rem', fontSize: '0.75rem' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                <span style={{ width: 9, height: 9, borderRadius: '50%', background: '#10b981', display: 'inline-block' }} /> Normal
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                <span style={{ width: 9, height: 9, borderRadius: '50%', background: '#f59e0b', display: 'inline-block' }} /> Warning
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                <span style={{ width: 9, height: 9, borderRadius: '50%', background: '#ef4444', display: 'inline-block' }} /> Critical
              </span>
            </div>
          </div>

          <div style={{ height: '300px', borderRadius: 'var(--radius-md)', overflow: 'hidden', border: '1px solid var(--surface-2)' }}>
            <MapContainer center={mapCenter} zoom={mappedPlants.length === 1 ? 11 : 7} style={{ height: '100%', width: '100%' }}>
              <TileLayer
                attribution="&copy; OpenStreetMap contributors"
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              {mappedPlants.map(plant => (
                <CircleMarker
                  key={plant.id}
                  center={[plant.latitude, plant.longitude]}
                  radius={10}
                  pathOptions={{
                    color: '#fff',
                    weight: 2,
                    fillColor: HEALTH_COLOR[plant.health] || OM_PRIMARY,
                    fillOpacity: 0.9,
                  }}
                >
                  <Popup>
                    <div style={{ minWidth: '170px' }}>
                      <strong>{plant.name}</strong> ({plant.plant_code})<br />
                      Capacity: {formatCapacity(plant.dc_capacity_kwp)}<br />
                      Open WOs: {plant.open_work_orders_count} (P1: {plant.critical_count})<br />
                      <button
                        onClick={() => navigate(`/solar/om/admin/plants/${plant.id}`)}
                        style={{
                          marginTop: '0.4rem', background: OM_PRIMARY, color: '#fff',
                          border: 'none', padding: '0.25rem 0.6rem', borderRadius: '4px', cursor: 'pointer', fontSize: '0.75rem'
                        }}
                      >
                        Open Plant →
                      </button>
                    </div>
                  </Popup>
                </CircleMarker>
              ))}
            </MapContainer>
          </div>
          {mappedPlants.length === 0 && (
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Add GPS coordinates (latitude/longitude) to your plants to see live status pins on the map.
            </div>
          )}
        </div>

        {/* SLA Breaches & At-Risk Work Orders */}
        <div className="card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: '1.05rem', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <ShieldAlert size={18} color="#dc2626" /> SLA Breaches & At-Risk Work Orders
            </h3>
            <button
              className="btn btn-ghost"
              style={{ fontSize: '0.78rem', padding: '0.25rem 0.5rem' }}
              onClick={() => navigate('/solar/om/admin/work-orders')}
            >
              View All <ArrowRight size={14} />
            </button>
          </div>

          {slaAlerts.length === 0 ? (
            <div style={{
              flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
              padding: '2rem', color: 'var(--text-muted)', textAlign: 'center', background: 'var(--surface)', borderRadius: 'var(--radius-md)'
            }}>
              <span style={{ fontSize: '1.75rem', marginBottom: '0.5rem' }}>✓</span>
              <strong style={{ color: '#059669' }}>All open work orders are within SLA</strong>
              <span style={{ fontSize: '0.8rem', marginTop: '0.25rem' }}>No breached or imminent SLA timers right now.</span>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', maxHeight: '300px', overflowY: 'auto' }}>
              {slaAlerts.map(wo => {
                const sev = SEVERITY_META[wo.severity] || SEVERITY_META.P3;
                const breached = wo.is_sla_response_overdue || wo.is_sla_resolution_overdue;
                return (
                  <div
                    key={wo.id}
                    onClick={() => navigate(`/solar/om/admin/work-orders/${wo.id}`)}
                    style={{
                      padding: '0.75rem',
                      borderRadius: 'var(--radius-md)',
                      border: `1px solid ${breached ? '#fecaca' : '#fde68a'}`,
                      background: breached ? '#fef2f2' : '#fffbeb',
                      cursor: 'pointer',
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.2rem' }}>
                        <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '0.1rem 0.45rem', borderRadius: '999px', background: sev.color, color: '#fff' }}>
                          {wo.severity}
                        </span>
                        <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>{wo.wo_number}</span>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>· {wo.plant?.name}</span>
                      </div>
                      <div style={{ fontWeight: 600, fontSize: '0.875rem', color: 'var(--dark)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {wo.title}
                      </div>
                    </div>
                    <span style={{
                      fontSize: '0.7rem', fontWeight: 700, whiteSpace: 'nowrap',
                      color: breached ? '#dc2626' : '#d97706',
                    }}>
                      {breached ? 'SLA BREACHED' : 'AT RISK (<12h)'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Charts Row: Severity Donut + Work Order Ageing */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem' }}>
        <div className="card" style={{ padding: '1.25rem' }}>
          <h3 style={{ fontSize: '1.05rem', marginBottom: '0.75rem' }}>Open Work Orders by Severity</h3>
          {severityChartData.length === 0 ? (
            <div style={{ height: 220, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              No open work orders
            </div>
          ) : (
            <div style={{ height: 220 }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={severityChartData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={3}>
                    {severityChartData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card" style={{ padding: '1.25rem' }}>
          <h3 style={{ fontSize: '1.05rem', marginBottom: '0.75rem' }}>Open Work Orders Ageing</h3>
          <div style={{ height: 220 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ageingChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="bucket" fontSize={12} />
                <YAxis allowDecimals={false} fontSize={12} />
                <Tooltip />
                <Bar dataKey="count" fill={OM_PRIMARY} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Plants Overview Table + Live Activity Feed */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: '1.25rem' }}>
        <div className="card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 style={{ fontSize: '1.05rem', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Factory size={18} color={OM_PRIMARY} /> Plants Portfolio Status
            </h3>
            <button className="btn btn-ghost" style={{ fontSize: '0.78rem', padding: '0.25rem 0.5rem' }} onClick={() => navigate('/solar/om/admin/plants')}>
              Manage Plants <ArrowRight size={14} />
            </button>
          </div>

          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>Plant</th>
                  <th>Capacity</th>
                  <th>Inverter</th>
                  <th>Open WOs</th>
                  <th>Health</th>
                </tr>
              </thead>
              <tbody>
                {plants.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>
                      No O&M plants yet. Hand over a completed project or add a plant to get started.
                    </td>
                  </tr>
                ) : plants.map(p => (
                  <tr key={p.id} style={{ cursor: 'pointer' }} onClick={() => navigate(`/solar/om/admin/plants/${p.id}`)}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{p.name}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {p.plant_code} · {p.ownership_type === 'third_party' ? '3rd-Party' : 'In-House'}
                      </div>
                    </td>
                    <td>{formatCapacity(p.dc_capacity_kwp)}</td>
                    <td>{p.inverter_brand || '—'}</td>
                    <td>
                      <span style={{ fontWeight: 600 }}>{p.open_work_orders_count}</span>
                      {p.critical_count > 0 && (
                        <span style={{ marginLeft: '0.4rem', fontSize: '0.7rem', color: '#dc2626', fontWeight: 700 }}>
                          ({p.critical_count} P1)
                        </span>
                      )}
                    </td>
                    <td>
                      <span style={{
                        display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
                        fontSize: '0.75rem', fontWeight: 600, textTransform: 'capitalize',
                        color: HEALTH_COLOR[p.health] || '#6b7280',
                      }}>
                        <span style={{ width: 8, height: 8, borderRadius: '50%', background: HEALTH_COLOR[p.health] }} />
                        {p.health}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Live Activity Feed */}
        <div className="card" style={{ padding: '1.25rem' }}>
          <h3 style={{ fontSize: '1.05rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Activity size={18} color={OM_PRIMARY} /> Live Field & Work Order Activity
          </h3>
          {activities.length === 0 ? (
            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              No recent O&M activity logged yet.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: '340px', overflowY: 'auto' }}>
              {activities.map(act => {
                const st = act.to_status ? WO_STATUS_META[act.to_status] : null;
                return (
                  <div
                    key={act.id}
                    onClick={() => act.work_order?.id && navigate(`/solar/om/admin/work-orders/${act.work_order.id}`)}
                    style={{
                      padding: '0.65rem 0.75rem',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--surface)',
                      cursor: act.work_order?.id ? 'pointer' : 'default',
                      borderLeft: `3px solid ${act.actor_type === 'technician' ? '#0284c7' : OM_PRIMARY}`,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                      <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                        {act.actor_name}
                        <span style={{ fontWeight: 400, color: 'var(--text-muted)', marginLeft: '0.35rem' }}>
                          ({act.work_order?.wo_number || 'WO'})
                        </span>
                      </span>
                      {st && (
                        <span style={{ fontSize: '0.68rem', fontWeight: 700, padding: '0.1rem 0.45rem', borderRadius: '999px', background: st.bg, color: st.color }}>
                          {st.label}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>{act.note}</div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                      {act.work_order?.plant?.name} · {new Date(act.created_at).toLocaleString()}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default OmDashboard;
