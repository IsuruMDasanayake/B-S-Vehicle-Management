import { useState, useEffect, useCallback } from 'react';
import { FileSignature, Plus, Receipt, Download, Trash2, X, CheckCircle2, AlertTriangle } from 'lucide-react';
import api from '../../../services/api';
import toast from 'react-hot-toast';
import { OM_PRIMARY, formatCurrencyLkr } from './omConstants';

const OmContracts = () => {
  const [contracts, setContracts] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [plants, setPlants] = useState([]);
  const [tab, setTab] = useState('contracts'); // contracts | invoices
  const [loading, setLoading] = useState(true);

  const [showContract, setShowContract] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    om_plant_id: '', client_name: '', contract_type: 'full_scope_amc',
    start_date: new Date().toISOString().slice(0, 10),
    end_date: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
    annual_fee_lkr: '', billing_cycle: 'monthly', guaranteed_availability_pct: 98,
    penalty_rate_per_pct_lkr: 0, bonus_rate_per_pct_lkr: 0,
    exclusions: 'Grid outages (CEB/LECO), Force Majeure, Owner-requested shutdowns',
  });

  // Generate Invoice Modal
  const [invContract, setInvContract] = useState(null);
  const [invForm, setInvForm] = useState({
    billing_period_start: new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10),
    billing_period_end: new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).toISOString().slice(0, 10),
    tax_rate_pct: 18,
    notes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, pRes] = await Promise.all([
        api.get('/solar/om/contracts'),
        api.get('/solar/om/plants'),
      ]);
      setContracts(cRes.data?.contracts || []);
      setInvoices(cRes.data?.invoices || []);
      setPlants(pRes.data || []);
    } catch {
      toast.error('Failed to load O&M contracts & invoices');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const handleCreateContract = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/solar/om/contracts', {
        ...form,
        annual_fee_lkr: Number(form.annual_fee_lkr),
      });
      toast.success('O&M Contract created');
      setShowContract(false);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create contract');
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateInvoice = async (e) => {
    e.preventDefault();
    if (!invContract) return;
    setSaving(true);
    try {
      const res = await api.post(`/solar/om/contracts/${invContract.id}/invoices`, {
        ...invForm,
        tax_rate_pct: Number(invForm.tax_rate_pct || 0),
      });
      toast.success(`Invoice ${res.data.invoice_number} generated!`);
      setInvContract(null);
      setTab('invoices');
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Invoice generation failed');
    } finally {
      setSaving(false);
    }
  };

  const handleInvoiceStatus = async (invId, status) => {
    try {
      await api.patch(`/solar/om/invoices/${invId}/status`, { status });
      toast.success(`Invoice marked as ${status}`);
      loadData();
    } catch {
      toast.error('Status update failed');
    }
  };

  const handleDownloadInvoicePdf = async (inv) => {
    try {
      const res = await api.get(`/solar/om/invoices/${inv.id}/pdf`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${inv.invoice_number}.pdf`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch {
      toast.error('Failed to download invoice PDF');
    }
  };

  const handleDeleteContract = async (id) => {
    if (!window.confirm('Delete this O&M contract?')) return;
    try {
      await api.delete(`/solar/om/contracts/${id}`);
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
          <h1 style={{ fontSize: '1.6rem', marginBottom: '0.2rem' }}>O&amp;M Contracts, SLA &amp; AMC Billing</h1>
          <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.875rem' }}>
            Full-scope AMC agreements, live availability SLA compliance, automated penalty/bonus &amp; invoicing
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowContract(true)}>
          <Plus size={16} /> New O&amp;M Contract
        </button>
      </div>

      <div style={{ display: 'flex', gap: '0.5rem' }}>
        <button className={`btn ${tab === 'contracts' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setTab('contracts')}>
          <FileSignature size={15} /> Contracts &amp; SLA ({contracts.length})
        </button>
        <button className={`btn ${tab === 'invoices' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setTab('invoices')}>
          <Receipt size={15} /> AMC Invoices ({invoices.length})
        </button>
      </div>

      {tab === 'contracts' ? (
        loading ? (
          <div className="card" style={{ padding: '2.5rem', textAlign: 'center' }}>Loading...</div>
        ) : contracts.length === 0 ? (
          <div className="card" style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>
            No O&amp;M contracts configured yet. Create an AMC contract to track availability guarantees and generate periodic invoices.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: '1.25rem' }}>
            {contracts.map(c => (
              <div key={c.id} className="card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem', borderTop: `3px solid ${c.is_sla_compliant ? OM_PRIMARY : '#dc2626'}` }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <div style={{ fontSize: '0.74rem', fontWeight: 700, color: OM_PRIMARY }}>{c.contract_number} · {c.contract_type.replace(/_/g, ' ').toUpperCase()}</div>
                    <h3 style={{ margin: '0.15rem 0 0', fontSize: '1.05rem' }}>{c.plant?.name}</h3>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Client: {c.client_name}</div>
                  </div>
                  <button className="icon-btn delete" onClick={() => handleDeleteContract(c.id)}><Trash2 size={15} /></button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', fontSize: '0.82rem', background: 'var(--surface)', padding: '0.75rem', borderRadius: 8 }}>
                  <div><span style={{ color: 'var(--text-muted)' }}>Annual Fee</span><div style={{ fontWeight: 700 }}>{formatCurrencyLkr(c.annual_fee_lkr)}</div></div>
                  <div><span style={{ color: 'var(--text-muted)' }}>Billing Cycle</span><div style={{ fontWeight: 600, textTransform: 'capitalize' }}>{c.billing_cycle.replace('_', '-')}</div></div>
                  <div><span style={{ color: 'var(--text-muted)' }}>SLA Guarantee</span><div style={{ fontWeight: 700 }}>{c.guaranteed_availability_pct}%</div></div>
                  <div>
                    <span style={{ color: 'var(--text-muted)' }}>MTD Achieved</span>
                    <div style={{ fontWeight: 700, color: c.is_sla_compliant ? '#059669' : '#dc2626', display: 'flex', alignItems: 'center', gap: 4 }}>
                      {c.mtd_availability_pct !== null ? `${c.mtd_availability_pct}%` : 'No data'}
                      {c.is_sla_compliant ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
                    </div>
                  </div>
                </div>

                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                  Term: {c.start_date} → {c.end_date} ({c.days_to_expiry >= 0 ? `${c.days_to_expiry}d left` : 'Expired'})
                </div>

                <button className="btn btn-primary" style={{ fontSize: '0.8rem' }} onClick={() => setInvContract(c)}>
                  <Receipt size={15} /> Generate AMC Invoice
                </button>
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="card" style={{ padding: '1rem' }}>
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>Invoice #</th>
                  <th>Client &amp; Plant</th>
                  <th>Period</th>
                  <th>Base Fee</th>
                  <th>SLA Adj.</th>
                  <th>Total (LKR)</th>
                  <th>Status</th>
                  <th>PDF</th>
                </tr>
              </thead>
              <tbody>
                {invoices.length === 0 ? (
                  <tr><td colSpan={8} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>No AMC invoices generated yet.</td></tr>
                ) : invoices.map(inv => (
                  <tr key={inv.id}>
                    <td style={{ fontWeight: 700, color: OM_PRIMARY }}>{inv.invoice_number}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{inv.contract?.client_name}</div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{inv.plant?.plant_code}</div>
                    </td>
                    <td style={{ fontSize: '0.8rem' }}>{inv.billing_period_start} → {inv.billing_period_end}</td>
                    <td>{formatCurrencyLkr(inv.base_amount_lkr)}</td>
                    <td style={{ color: inv.sla_adjustment_lkr < 0 ? '#dc2626' : inv.sla_adjustment_lkr > 0 ? '#059669' : 'var(--text-muted)', fontWeight: 600 }}>
                      {inv.sla_adjustment_lkr !== 0 ? formatCurrencyLkr(inv.sla_adjustment_lkr) : '—'}
                    </td>
                    <td style={{ fontWeight: 700 }}>{formatCurrencyLkr(inv.total_amount_lkr)}</td>
                    <td>
                      <select className="form-control" style={{ width: 'auto', fontSize: '0.76rem', padding: '0.22rem 0.45rem' }}
                        value={inv.status} onChange={e => handleInvoiceStatus(inv.id, e.target.value)}>
                        <option value="draft">Draft</option>
                        <option value="sent">Sent</option>
                        <option value="paid">Paid</option>
                        <option value="overdue">Overdue</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </td>
                    <td>
                      <button className="btn btn-outline" style={{ fontSize: '0.72rem', padding: '0.25rem 0.55rem' }} onClick={() => handleDownloadInvoicePdf(inv)}>
                        <Download size={13} /> PDF
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* New Contract Modal */}
      {showContract && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card" style={{ width: '100%', maxWidth: '620px', maxHeight: '90vh', overflowY: 'auto', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0 }}>Create O&amp;M Contract</h3>
              <button className="icon-btn" onClick={() => setShowContract(false)}><X size={20} /></button>
            </div>
            <form onSubmit={handleCreateContract} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="form-label">Plant *</label>
                  <select className="form-control" required value={form.om_plant_id} onChange={e => {
                    const p = plants.find(x => String(x.id) === e.target.value);
                    setForm({ ...form, om_plant_id: e.target.value, client_name: p?.client_name || form.client_name });
                  }}>
                    <option value="">-- Select Plant --</option>
                    {plants.map(p => <option key={p.id} value={p.id}>{p.plant_code} – {p.name}</option>)}
                  </select>
                </div>
                <div><label className="form-label">Client Name *</label><input className="form-control" required value={form.client_name} onChange={e => setForm({ ...form, client_name: e.target.value })} /></div>
                <div>
                  <label className="form-label">Contract Type</label>
                  <select className="form-control" value={form.contract_type} onChange={e => setForm({ ...form, contract_type: e.target.value })}>
                    <option value="full_scope_amc">Full-Scope AMC</option>
                    <option value="preventive_only">Preventive Only</option>
                    <option value="on_call">On-Call / T&amp;M</option>
                  </select>
                </div>
                <div>
                  <label className="form-label">Billing Cycle</label>
                  <select className="form-control" value={form.billing_cycle} onChange={e => setForm({ ...form, billing_cycle: e.target.value })}>
                    <option value="monthly">Monthly</option>
                    <option value="quarterly">Quarterly</option>
                    <option value="semi_annual">Semi-Annual</option>
                    <option value="annual">Annual</option>
                  </select>
                </div>
                <div><label className="form-label">Start Date *</label><input type="date" className="form-control" required value={form.start_date} onChange={e => setForm({ ...form, start_date: e.target.value })} /></div>
                <div><label className="form-label">End Date *</label><input type="date" className="form-control" required value={form.end_date} onChange={e => setForm({ ...form, end_date: e.target.value })} /></div>
                <div><label className="form-label">Annual Fee (LKR) *</label><input type="number" className="form-control" required value={form.annual_fee_lkr} onChange={e => setForm({ ...form, annual_fee_lkr: e.target.value })} /></div>
                <div><label className="form-label">Guaranteed Availability (%)</label><input type="number" step="0.1" className="form-control" value={form.guaranteed_availability_pct} onChange={e => setForm({ ...form, guaranteed_availability_pct: Number(e.target.value) })} /></div>
                <div><label className="form-label">Penalty per 1% Shortfall (LKR)</label><input type="number" className="form-control" value={form.penalty_rate_per_pct_lkr} onChange={e => setForm({ ...form, penalty_rate_per_pct_lkr: Number(e.target.value) })} /></div>
                <div><label className="form-label">Bonus per 1% Above (LKR)</label><input type="number" className="form-control" value={form.bonus_rate_per_pct_lkr} onChange={e => setForm({ ...form, bonus_rate_per_pct_lkr: Number(e.target.value) })} /></div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowContract(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Create Contract'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Generate Invoice Modal */}
      {invContract && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div className="card" style={{ width: '100%', maxWidth: '460px', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0 }}>Generate AMC Invoice ({invContract.contract_number})</h3>
              <button className="icon-btn" onClick={() => setInvContract(null)}><X size={20} /></button>
            </div>
            <form onSubmit={handleGenerateInvoice} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div><label className="form-label">Period Start *</label><input type="date" className="form-control" required value={invForm.billing_period_start} onChange={e => setInvForm({ ...invForm, billing_period_start: e.target.value })} /></div>
                <div><label className="form-label">Period End *</label><input type="date" className="form-control" required value={invForm.billing_period_end} onChange={e => setInvForm({ ...invForm, billing_period_end: e.target.value })} /></div>
              </div>
              <div><label className="form-label">Tax Rate (% VAT/SSCL)</label><input type="number" step="0.1" className="form-control" value={invForm.tax_rate_pct} onChange={e => setInvForm({ ...invForm, tax_rate_pct: e.target.value })} /></div>
              <textarea className="form-control" rows={2} placeholder="Invoice notes..." value={invForm.notes} onChange={e => setInvForm({ ...invForm, notes: e.target.value })} />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setInvContract(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Generating...' : 'Generate Invoice'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default OmContracts;
