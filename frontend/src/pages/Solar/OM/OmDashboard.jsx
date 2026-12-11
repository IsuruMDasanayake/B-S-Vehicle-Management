import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Zap, Factory, Wrench, AlertTriangle, TrendingDown, Sun, Gauge,
  RefreshCw, MapPin, ShieldAlert, ArrowRight, Activity, Plus, Calendar, Droplets, CheckCircle2
} from 'lucide-react';
import {
  ResponsiveContainer, PieChart, Pie, Cell, Tooltip, Legend,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, ComposedChart, Line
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

const getHeatmapCellColor = (avail) => {
  if (avail === null || avail === undefined) return '#e5e7eb';
  if (avail >= 98) return '#10b981';
  if (avail >= 90) return '#f59e0b';
  return '#ef4444';
};

const OmDashboard = () => {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState('mtd');
  const [ownershipFilter, setOwnershipFilter] = useState('');
  const [plantFilter, setPlantFilter] = useState('');

  const fetchStats = useCallback(async () => {
    setLoading(true);
    try {
      const params = { range };
      if (ownershipFilter) params.ownership_type = ownershipFilter;
      if (plantFilter) params.plant_id = plantFilter;
      const res = await api.get('/solar/om/dashboard/stats', { params });
      setData(res.data);
    } catch {
      toast.error('Failed to load O&M dashboard statistics');
    } finally {
      setLoading(false);
    }
  }, [range, ownershipFilter, plantFilter]);

  useEffect(() => { fetchStats(); }, [fetchStats]);

  const handleConvertAlert = async (alertId) => {
    try {
      const res = await api.post(`/solar/om/alerts/${alertId}/convert-wo`);
      toast.success(`Corrective WO ${res.data.wo_number} created`);
      fetchStats();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to convert alert');
    }
  };

  const kpis = data?.kpis || {};
  const plants = data?.plants || [];
  const slaAlerts = data?.sla_alerts || [];
  const openAlerts = data?.open_alerts || [];
  const activities = data?.recent_activities || [];
  const dailyGen = data?.daily_generation || [];
  const heatmap = data?.availability_heatmap || [];
  const heatmapDates = data?.heatmap_dates || [];
  const overduePms = data?.overdue_pms || [];
  const upcomingPms = data?.upcoming_pms || [];
  const cleaningSummary = data?.cleaning_summary || [];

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
    : [6.85, 80.75];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Header + Global Filters */}
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.6rem', marginBottom: '0.2rem' }}>Solar O&M Dashboard</h1>
          <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.875rem' }}>
            Generation performance, PR, availability heatmap, PM compliance, SLA &amp; field operations
          </p>
        </div>

        <div className="header-controls" style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <select className="form-control" style={{ width: 'auto' }} value={range} onChange={e => setRange(e.target.value)}>
            <option value="mtd">Month to Date (MTD)</option>
            <option value="30d">Last 30 Days</option>
            <option value="ytd">Year to Date (YTD)</option>
          </select>

          <select className="form-control" style={{ width: 'auto', minWidth: '145px' }} value={ownershipFilter} onChange={e => setOwnershipFilter(e.target.value)}>
            <option value="">All Portfolios</option>
            <option value="in_house">Built by Us</option>
            <option value="third_party">Third-Party O&M</option>
          </select>

          <select className="form-control" style={{ width: 'auto', minWidth: '160px' }} value={plantFilter} onChange={e => setPlantFilter(e.target.value)}>
            <option value="">All Plants ({plants.length})</option>
            {plants.map(p => <option key={p.id} value={p.id}>{p.plant_code} – {p.name}</option>)}
          </select>

          <button className="btn btn-outline" onClick={fetchStats} disabled={loading}>
            <RefreshCw size={15} /> Refresh
          </button>

          <button className="btn btn-primary" onClick={() => navigate('/solar/om/admin/work-orders?new=1')}>
            <Plus size={16} /> Log Fault
          </button>
        </div>
      </div>

      {/* 6-Card Executive KPI Strip (Dashboard v2) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '1rem' }}>
        <div className="card" style={{ padding: '1.15rem', borderTop: `3px solid ${OM_PRIMARY}` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Capacity Under O&M</span>
            <Zap size={17} color={OM_PRIMARY} />
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>{formatCapacity(kpis.total_dc_kwp)}</div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
            {kpis.active_plants || 0} active / {kpis.total_plants || 0} plants
          </div>
        </div>

        <div className="card" style={{ padding: '1.15rem', borderTop: '3px solid #f59e0b' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Energy ({range.toUpperCase()})</span>
            <Sun size={17} color="#f59e0b" />
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>{Number(kpis.energy_mwh_period || 0).toLocaleString()} MWh</div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
            {kpis.energy_vs_expected_pct !== null && kpis.energy_vs_expected_pct !== undefined
              ? `${kpis.energy_vs_expected_pct}% of expected`
              : 'Log generation to compare'}
          </div>
        </div>

        <div className="card" style={{ padding: '1.15rem', borderTop: '3px solid #10b981' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Portfolio PR</span>
            <Gauge size={17} color="#10b981" />
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 700, color: (kpis.portfolio_pr ?? 80) >= 75 ? '#059669' : '#d97706' }}>
            {kpis.portfolio_pr !== null && kpis.portfolio_pr !== undefined ? `${kpis.portfolio_pr}%` : '—'}
          </div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>Target 75–85%</div>
        </div>

        <div className="card" style={{ padding: '1.15rem', borderTop: '3px solid #0284c7' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Contractual Avail.</span>
            <CheckCircle2 size={17} color="#0284c7" />
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 700, color: (kpis.contractual_availability ?? 100) >= 98 ? '#059669' : '#d97706' }}>
            {kpis.contractual_availability ?? 100}%
          </div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
            Target 98% · PM Comp: {kpis.pm_compliance_pct ?? 100}%
          </div>
        </div>

        <div className="card" style={{ padding: '1.15rem', borderTop: '3px solid #ef4444' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Open Work Orders</span>
            <Wrench size={17} color="#ef4444" />
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>{kpis.open_work_orders || 0}</div>
          <div style={{ fontSize: '0.74rem', marginTop: '0.2rem' }}>
            <span style={{ color: '#dc2626', fontWeight: 600 }}>P1: {kpis.p1_open || 0}</span> · SLA Breach: {kpis.sla_breached_count || 0}
          </div>
        </div>

        <div className="card" style={{ padding: '1.15rem', borderTop: '3px solid #ec4899' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Est. Lost Revenue</span>
            <TrendingDown size={17} color="#ec4899" />
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>{formatCurrencyLkr(kpis.estimated_lost_lkr_mtd)}</div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
            {Number(kpis.estimated_lost_kwh_mtd || 0).toLocaleString()} kWh lost
          </div>
        </div>
      </div>

      {/* Open Underperformance Alerts Banner */}
      {openAlerts.length > 0 && (
        <div className="card" style={{ padding: '1rem 1.25rem', borderLeft: '4px solid #dc2626', background: '#fef2f2' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
            <div style={{ fontWeight: 700, color: '#dc2626', display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.92rem' }}>
              <AlertTriangle size={17} /> Underperformance Alerts ({openAlerts.length})
            </div>
            <button className="btn btn-ghost" style={{ fontSize: '0.75rem', padding: '0.2rem 0.5rem' }} onClick={() => navigate('/solar/om/admin/generation')}>
              Open Generation <ArrowRight size={13} />
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '0.5rem' }}>
            {openAlerts.slice(0, 4).map(al => (
              <div key={al.id} style={{ padding: '0.6rem 0.75rem', background: '#fff', borderRadius: 6, border: '1px solid #fecaca', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: '0.82rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{al.title}</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{al.alert_date}</div>
                </div>
                <button className="btn btn-danger" style={{ fontSize: '0.7rem', padding: '0.25rem 0.5rem', whiteSpace: 'nowrap' }} onClick={() => handleConvertAlert(al.id)}>
                  Create WO
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Row 1: Actual vs Expected vs Budget Generation Chart + Plant Health Map */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.25rem' }}>
        <div className="card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: '1.05rem', margin: 0, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Sun size={18} color="#f59e0b" /> Actual vs Expected vs Budget (MWh)
            </h3>
            <button className="btn btn-ghost" style={{ fontSize: '0.76rem', padding: '0.2rem 0.5rem' }} onClick={() => navigate('/solar/om/admin/generation')}>
              Log Data <ArrowRight size={13} />
            </button>
          </div>
          {dailyGen.length === 0 ? (
            <div style={{ height: 280, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: '0.84rem', background: 'var(--surface)', borderRadius: 8 }}>
              No daily generation logged for this period yet.
              <button className="btn btn-outline" style={{ marginTop: '0.75rem', fontSize: '0.78rem' }} onClick={() => navigate('/solar/om/admin/generation')}>
                Enter Daily Generation / Upload CSV
              </button>
            </div>
          ) : (
            <div style={{ height: 280 }}>
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={dailyGen}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="date" fontSize={11} />
                  <YAxis fontSize={11} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="actual_mwh" name="Actual (MWh)" fill={OM_PRIMARY} radius={[4, 4, 0, 0]} />
                  <Line type="monotone" dataKey="expected_mwh" name="Expected (MWh)" stroke="#10b981" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="budget_mwh" name="Budget (MWh)" stroke="#f59e0b" strokeDasharray="4 4" strokeWidth={2} dot={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Plant Map */}
        <div className="card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: '1.05rem', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <MapPin size={18} color={OM_PRIMARY} /> Plant Health Map
            </h3>
            <div style={{ display: 'flex', gap: '0.65rem', fontSize: '0.74rem' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}><span style={{ width: 8, height: 8, borderRadius: '50%', background: '#10b981' }} /> Normal</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}><span style={{ width: 8, height: 8, borderRadius: '50%', background: '#f59e0b' }} /> Warn</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}><span style={{ width: 8, height: 8, borderRadius: '50%', background: '#ef4444' }} /> Crit</span>
            </div>
          </div>
          <div style={{ height: '280px', borderRadius: 'var(--radius-md)', overflow: 'hidden', border: '1px solid var(--surface-2)' }}>
            <MapContainer center={mapCenter} zoom={mappedPlants.length === 1 ? 11 : 7} style={{ height: '100%', width: '100%' }}>
              <TileLayer attribution="&copy; OpenStreetMap" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
              {mappedPlants.map(plant => (
                <CircleMarker
                  key={plant.id}
                  center={[plant.latitude, plant.longitude]}
                  radius={10}
                  pathOptions={{ color: '#fff', weight: 2, fillColor: HEALTH_COLOR[plant.health] || OM_PRIMARY, fillOpacity: 0.9 }}
                >
                  <Popup>
                    <div style={{ minWidth: 165 }}>
                      <strong>{plant.name}</strong> ({plant.plant_code})<br />
                      {formatCapacity(plant.dc_capacity_kwp)} · PR: {plant.avg_pr ?? '—'}%<br />
                      Open WOs: {plant.open_work_orders_count}<br />
                      <button
                        onClick={() => navigate(`/solar/om/admin/plants/${plant.id}`)}
                        style={{ marginTop: 6, background: OM_PRIMARY, color: '#fff', border: 'none', padding: '0.22rem 0.55rem', borderRadius: 4, cursor: 'pointer', fontSize: '0.74rem' }}
                      >
                        Open Plant →
                      </button>
                    </div>
                  </Popup>
                </CircleMarker>
              ))}
            </MapContainer>
          </div>
        </div>
      </div>

      {/* Row 2: Plant Performance Table + 14-Day Availability Heatmap */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: '1.25rem' }}>
        <div className="card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
            <h3 style={{ fontSize: '1.05rem', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Factory size={18} color={OM_PRIMARY} /> Plant Performance Table
            </h3>
            <button className="btn btn-ghost" style={{ fontSize: '0.76rem', padding: '0.2rem 0.5rem' }} onClick={() => navigate('/solar/om/admin/plants')}>
              All Plants <ArrowRight size={13} />
            </button>
          </div>
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>Plant</th>
                  <th>MWh</th>
                  <th>PR %</th>
                  <th>Avail %</th>
                  <th>Open WOs</th>
                </tr>
              </thead>
              <tbody>
                {plants.length === 0 ? (
                  <tr><td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>No plants registered yet.</td></tr>
                ) : plants.map(p => (
                  <tr key={p.id} style={{ cursor: 'pointer' }} onClick={() => navigate(`/solar/om/admin/plants/${p.id}`)}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{p.name}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{p.plant_code} · {formatCapacity(p.dc_capacity_kwp)}</div>
                    </td>
                    <td style={{ fontWeight: 600 }}>{p.period_mwh || 0}</td>
                    <td style={{ fontWeight: 700, color: p.avg_pr !== null ? (p.avg_pr < 70 ? '#dc2626' : '#059669') : 'var(--text-muted)' }}>
                      {p.avg_pr !== null ? `${p.avg_pr}%` : '—'}
                    </td>
                    <td>{p.avg_availability !== null ? `${p.avg_availability}%` : '—'}</td>
                    <td>
                      <span style={{ fontWeight: 600 }}>{p.open_work_orders_count}</span>
                      {p.critical_count > 0 && <span style={{ color: '#dc2626', fontSize: '0.72rem', marginLeft: 4 }}>({p.critical_count} P1)</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Availability Heatmap (14 days) */}
        <div className="card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
            <h3 style={{ fontSize: '1.05rem', margin: 0 }}>Availability Heatmap (Last 14 Days)</h3>
            <div style={{ display: 'flex', gap: '0.5rem', fontSize: '0.7rem', color: 'var(--text-muted)' }}>
              <span>🟩 ≥98%</span><span>🟨 90–97%</span><span>🟥 &lt;90%</span><span>⬜ No data</span>
            </div>
          </div>
          {heatmap.length === 0 ? (
            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.84rem' }}>Add plants to view availability heatmap.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', overflowX: 'auto' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '110px repeat(14, 1fr)', gap: '3px', fontSize: '0.65rem', color: 'var(--text-muted)', textAlign: 'center' }}>
                <div style={{ textAlign: 'left' }}>Plant</div>
                {heatmapDates.map(d => <div key={d}>{d.slice(8)}</div>)}
              </div>
              {heatmap.map(row => (
                <div key={row.plant_id} style={{ display: 'grid', gridTemplateColumns: '110px repeat(14, 1fr)', gap: '3px', alignItems: 'center' }}>
                  <div style={{ fontSize: '0.76rem', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={row.plant_name}>
                    {row.plant_code}
                  </div>
                  {row.days.map(cell => (
                    <div
                      key={cell.date}
                      title={`${row.plant_name} (${cell.date}): ${cell.avail !== null ? `${cell.avail}% avail` : 'No data'}`}
                      style={{
                        height: 22, borderRadius: 4,
                        background: getHeatmapCellColor(cell.avail),
                      }}
                    />
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Row 3: Preventive Maintenance + Cleaning & Soiling */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1.25rem' }}>
        <div className="card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: '1.05rem', margin: 0, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Calendar size={18} color={OM_PRIMARY} /> Preventive Maintenance
            </h3>
            <button className="btn btn-ghost" style={{ fontSize: '0.76rem', padding: '0.2rem 0.5rem' }} onClick={() => navigate('/solar/om/admin/pm-planner')}>
              PM Planner <ArrowRight size={13} />
            </button>
          </div>
          <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', padding: '0.75rem', background: 'var(--surface)', borderRadius: 8 }}>
            <div style={{ fontSize: '1.75rem', fontWeight: 800, color: (kpis.pm_compliance_pct ?? 100) >= 90 ? '#059669' : '#d97706' }}>
              {kpis.pm_compliance_pct ?? 100}%
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              <strong>PM Compliance (90d)</strong><br />
              {overduePms.length} overdue · {upcomingPms.length} scheduled in next 14 days
            </div>
          </div>
          {upcomingPms.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              {upcomingPms.slice(0, 4).map(s => (
                <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', padding: '0.45rem 0.6rem', background: '#f5f3ff', borderRadius: 6 }}>
                  <span><strong>{s.plant?.plant_code}</strong>: {s.title}</span>
                  <span style={{ color: OM_PRIMARY, fontWeight: 600 }}>{s.next_due_date}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: '1.05rem', margin: 0, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Droplets size={18} color="#0284c7" /> Cleaning &amp; Soiling Status
            </h3>
            <button className="btn btn-ghost" style={{ fontSize: '0.76rem', padding: '0.2rem 0.5rem' }} onClick={() => navigate('/solar/om/admin/cleaning')}>
              Cleaning Logs <ArrowRight size={13} />
            </button>
          </div>
          {cleaningSummary.length === 0 ? (
            <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.84rem' }}>No plants registered.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', maxHeight: 200, overflowY: 'auto' }}>
              {cleaningSummary.map(c => (
                <div key={c.plant_id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.5rem 0.65rem', background: 'var(--surface)', borderRadius: 6, fontSize: '0.8rem' }}>
                  <div>
                    <strong>{c.plant_code}</strong> – {c.plant_name}
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      {c.last_cleaned ? `Last: ${c.last_cleaned} (${c.days_since_clean}d ago)` : 'Never logged'}
                    </div>
                  </div>
                  <span style={{
                    fontSize: '0.7rem', fontWeight: 700, padding: '0.15rem 0.5rem', borderRadius: 999,
                    background: c.is_due ? '#fef2f2' : '#ecfdf5',
                    color: c.is_due ? '#dc2626' : '#059669',
                  }}>
                    {c.is_due ? 'DUE' : 'OK'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Row 4: Work Orders Analytics + SLA Alerts + Live Activity */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.25rem' }}>
        <div className="card" style={{ padding: '1.25rem' }}>
          <h3 style={{ fontSize: '1rem', marginBottom: '0.75rem' }}>Open Work Orders by Severity</h3>
          {severityChartData.length === 0 ? (
            <div style={{ height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: '0.84rem' }}>No open work orders</div>
          ) : (
            <div style={{ height: 200 }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={severityChartData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={45} outerRadius={75} paddingAngle={3}>
                    {severityChartData.map((entry, idx) => <Cell key={idx} fill={entry.color} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card" style={{ padding: '1.25rem' }}>
          <h3 style={{ fontSize: '1rem', marginBottom: '0.75rem' }}>Work Order Ageing</h3>
          <div style={{ height: 200 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ageingChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="bucket" fontSize={11} />
                <YAxis allowDecimals={false} fontSize={11} />
                <Tooltip />
                <Bar dataKey="count" fill={OM_PRIMARY} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card" style={{ padding: '1.25rem' }}>
          <h3 style={{ fontSize: '1rem', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Activity size={17} color={OM_PRIMARY} /> Live Field Activity
          </h3>
          {activities.length === 0 ? (
            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.84rem' }}>No recent activity.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', maxHeight: 220, overflowY: 'auto' }}>
              {activities.slice(0, 8).map(act => (
                <div key={act.id} onClick={() => act.work_order?.id && navigate(`/solar/om/admin/work-orders/${act.work_order.id}`)} style={{
                  padding: '0.55rem 0.65rem', background: 'var(--surface)', borderRadius: 6, cursor: 'pointer',
                  borderLeft: `3px solid ${act.actor_type === 'technician' ? '#0284c7' : OM_PRIMARY}`, fontSize: '0.78rem',
                }}>
                  <div style={{ fontWeight: 600 }}>{act.actor_name} <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>({act.work_order?.wo_number})</span></div>
                  <div style={{ color: 'var(--text-secondary)' }}>{act.note}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default OmDashboard;
