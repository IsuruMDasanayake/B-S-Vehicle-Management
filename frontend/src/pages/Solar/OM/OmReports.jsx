import { useState, useEffect, useCallback } from 'react';
import { FileBarChart2, Download, Cpu, Landmark } from 'lucide-react';
import api from '../../../services/api';
import toast from 'react-hot-toast';
import { OM_PRIMARY, formatCurrencyLkr } from './omConstants';

const OmReports = () => {
  const [plants, setPlants] = useState([]);
  const [plantId, setPlantId] = useState('');
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [report, setReport] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const loadRefs = useCallback(async () => {
    try {
      const [pRes, aRes] = await Promise.all([
        api.get('/solar/om/plants'),
        api.get('/solar/om/reports/portfolio-analytics'),
      ]);
      const list = pRes.data || [];
      setPlants(list);
      if (list.length > 0 && !plantId) {
        setPlantId(String(list[0].id));
      }
      setAnalytics(aRes.data);
    } catch {
      // silent
    }
  }, [plantId]);

  const loadPreview = useCallback(async () => {
    if (!plantId || !month) return;
    setLoading(true);
    try {
      const res = await api.get('/solar/om/reports/monthly', { params: { om_plant_id: plantId, month } });
      setReport(res.data);
    } catch {
      toast.error('Failed to generate report preview');
    } finally {
      setLoading(false);
    }
  }, [plantId, month]);

  useEffect(() => { loadRefs(); }, [loadRefs]);
  useEffect(() => { loadPreview(); }, [loadPreview]);

  const handleDownloadPdf = async () => {
    if (!plantId || !month) return;
    setDownloading(true);
    try {
      const res = await api.get('/solar/om/reports/monthly/pdf', {
        params: { om_plant_id: plantId, month },
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `OM_Monthly_Report_${report?.plant?.plant_code || plantId}_${month}.pdf`;
      a.click();
      window.URL.revokeObjectURL(url);
      toast.success('Monthly O&M PDF downloaded');
    } catch {
      toast.error('PDF download failed');
    } finally {
      setDownloading(false);
    }
  };

  const kpis = report?.kpis || {};

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.6rem', marginBottom: '0.2rem' }}>Monthly O&amp;M Reports &amp; Portfolio Analytics</h1>
          <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.875rem' }}>
            Client-ready Monthly O&amp;M PDF reports, Inverter MTBF reliability, O&amp;M Cost/MWp &amp; Solar Finance link
          </p>
        </div>
        <button className="btn btn-primary" disabled={downloading || !plantId} onClick={handleDownloadPdf}>
          <Download size={16} /> {downloading ? 'Generating PDF...' : 'Download Monthly PDF'}
        </button>
      </div>

      {/* Report Selector */}
      <div className="card" style={{ padding: '1rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <select className="form-control" style={{ width: 'auto', minWidth: '220px' }} value={plantId} onChange={e => setPlantId(e.target.value)}>
          <option value="">-- Select Plant --</option>
          {plants.map(p => <option key={p.id} value={p.id}>{p.plant_code} – {p.name}</option>)}
        </select>
        <input type="month" className="form-control" style={{ width: 'auto' }} value={month} onChange={e => setMonth(e.target.value)} />
      </div>

      {/* Live Monthly Preview */}
      {loading ? (
        <div className="card" style={{ padding: '2.5rem', textAlign: 'center' }}>Loading monthly report preview...</div>
      ) : report ? (
        <div className="card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem', borderTop: `4px solid ${OM_PRIMARY}` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div>
              <h2 style={{ fontSize: '1.25rem', margin: 0 }}>{report.plant?.name} — {report.month_label}</h2>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                {report.plant?.plant_code} · Client: {report.plant?.client_name || 'In-House'} · Period: {report.period_start} to {report.period_end}
              </div>
            </div>
            <FileBarChart2 size={26} color={OM_PRIMARY} />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '0.85rem' }}>
            <div style={{ padding: '0.85rem', background: 'var(--surface)', borderRadius: 8 }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>EXPORTED ENERGY</div>
              <div style={{ fontSize: '1.35rem', fontWeight: 700 }}>{kpis.exported_mwh} MWh</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Exp: {kpis.expected_mwh} MWh</div>
            </div>
            <div style={{ padding: '0.85rem', background: 'var(--surface)', borderRadius: 8 }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>AVG PR / YIELD</div>
              <div style={{ fontSize: '1.35rem', fontWeight: 700 }}>{kpis.avg_pr !== null ? `${kpis.avg_pr}%` : '—'}</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{kpis.specific_yield} kWh/kWp</div>
            </div>
            <div style={{ padding: '0.85rem', background: 'var(--surface)', borderRadius: 8 }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>CONTRACTUAL AVAIL.</div>
              <div style={{ fontSize: '1.35rem', fontWeight: 700 }}>{kpis.contractual_availability}%</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Tech: {kpis.technical_availability}%</div>
            </div>
            <div style={{ padding: '0.85rem', background: 'var(--surface)', borderRadius: 8 }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>CM / PM COMPLETED</div>
              <div style={{ fontSize: '1.35rem', fontWeight: 700 }}>{kpis.cm_resolved}/{kpis.cm_total} · {kpis.pm_completed}/{kpis.pm_total}</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>SLA Breaches: {kpis.sla_breaches}</div>
            </div>
            <div style={{ padding: '0.85rem', background: 'var(--surface)', borderRadius: 8 }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>O&amp;M COST / MWp</div>
              <div style={{ fontSize: '1.35rem', fontWeight: 700 }}>{formatCurrencyLkr(kpis.cost_per_mwp_lkr)}</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Total: {formatCurrencyLkr(kpis.total_om_cost_lkr)}</div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Portfolio Reliability (MTBF) & Solar Finance Requests */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.25rem' }}>
        <div className="card" style={{ padding: '1.25rem' }}>
          <h3 style={{ fontSize: '1rem', marginBottom: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Cpu size={17} color={OM_PRIMARY} /> Inverter Reliability (MTBF by Model)
          </h3>
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>Inverter Model</th>
                  <th>Units</th>
                  <th>Faults</th>
                  <th>MTBF (Hours)</th>
                </tr>
              </thead>
              <tbody>
                {(analytics?.mtbf_by_inverter_model || []).length === 0 ? (
                  <tr><td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '1.5rem' }}>Register inverter assets to track MTBF.</td></tr>
                ) : analytics.mtbf_by_inverter_model.map((m, idx) => (
                  <tr key={idx}>
                    <td style={{ fontWeight: 600 }}>{m.inverter_model}</td>
                    <td>{m.unit_count}</td>
                    <td>{m.failure_count}</td>
                    <td style={{ fontWeight: 700, color: OM_PRIMARY }}>{Number(m.mtbf_hours).toLocaleString()} h</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card" style={{ padding: '1.25rem' }}>
          <h3 style={{ fontSize: '1rem', marginBottom: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Landmark size={17} color="#10b981" /> Linked Solar Finance Cash Requests
          </h3>
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>Request #</th>
                  <th>Purpose</th>
                  <th>Amount</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {(analytics?.om_finance_requests || []).length === 0 ? (
                  <tr><td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '1.5rem' }}>No O&amp;M cash requests raised yet.</td></tr>
                ) : analytics.om_finance_requests.map(r => (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 600 }}>{r.request_no}</td>
                    <td style={{ fontSize: '0.8rem' }}>{r.purpose}</td>
                    <td style={{ fontWeight: 600 }}>{formatCurrencyLkr(r.amount_requested)}</td>
                    <td style={{ textTransform: 'capitalize' }}>{r.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OmReports;
