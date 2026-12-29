import React, { useState, useEffect, useCallback } from 'react';
import {
  Printer,
  Download,
  X,
  FileBarChart2,
  PieChart as PieIcon,
  BarChart2,
  Calendar,
  Wallet,
  Receipt,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import api from '../../../../services/api';
import toast from 'react-hot-toast';
import { numberToWords } from '../Vouchers/numberToWords';

const CHART_COLORS = [
  '#10b981', // emerald
  '#3b82f6', // blue
  '#f59e0b', // amber
  '#8b5cf6', // violet
  '#ef4444', // red
  '#ec4899', // pink
  '#14b8a6', // teal
  '#6366f1', // indigo
  '#f97316', // orange
  '#06b6d4', // cyan
  '#64748b', // slate
];

const formatLKR = (val) =>
  Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const formatDate = (iso) => {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const formatDateTime = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  return `${d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })} ${d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })}`;
};

/**
 * Pure Vector SVG Donut Chart (guarantees razor-sharp output in both screen & Print/PDF).
 */
function CategoryDonutSVG({ categories, totalExpenses }) {
  const size = 210;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 78;
  const strokeWidth = 28;
  const circumference = 2 * Math.PI * radius;

  if (!categories.length || totalExpenses <= 0) {
    return (
      <div style={{
        width: size,
        height: size,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: '50%',
        border: '16px solid #f1f5f9',
        color: '#94a3b8',
        fontSize: '11px',
        fontWeight: 600,
        margin: '0 auto',
      }}>
        No Expense Data
      </div>
    );
  }

  let cumulativePercent = 0;

  return (
    <div style={{ position: 'relative', width: size, height: size, margin: '0 auto' }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {/* Background track */}
        <circle
          cx={cx}
          cy={cy}
          r={radius}
          fill="none"
          stroke="#f1f5f9"
          strokeWidth={strokeWidth}
        />
        {categories.map((cat, idx) => {
          const fraction = cat.total / totalExpenses;
          const dashLength = fraction * circumference;
          const gapLength = circumference - dashLength;
          const offset = -cumulativePercent * circumference;
          cumulativePercent += fraction;
          const color = CHART_COLORS[idx % CHART_COLORS.length];

          return (
            <circle
              key={cat.category}
              cx={cx}
              cy={cy}
              r={radius}
              fill="none"
              stroke={color}
              strokeWidth={strokeWidth}
              strokeDasharray={`${dashLength} ${gapLength}`}
              strokeDashoffset={offset}
              transform={`rotate(-90 ${cx} ${cy})`}
            >
              <title>{`${cat.category}: LKR ${formatLKR(cat.total)} (${cat.percentage}%)`}</title>
            </circle>
          );
        })}
      </svg>

      {/* Center summary text */}
      <div style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        padding: '0 28px',
        pointerEvents: 'none',
      }}>
        <span style={{ fontSize: '9px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          Total Spent
        </span>
        <span style={{ fontSize: '13.5px', fontWeight: 800, color: '#0f172a', marginTop: '2px' }}>
          LKR {Number(totalExpenses).toLocaleString()}
        </span>
        <span style={{ fontSize: '9px', color: '#10b981', fontWeight: 700, marginTop: '2px' }}>
          {categories.length} {categories.length === 1 ? 'Category' : 'Categories'}
        </span>
      </div>
    </div>
  );
}

export default function ReplenishmentReportModal({ isOpen, onClose, replenishmentVoucher }) {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchReport = useCallback(async () => {
    if (!replenishmentVoucher?.id) return;
    try {
      setLoading(true);
      setError(null);
      const res = await api.get(
        `/solar/finance/petty-cash/transactions/${replenishmentVoucher.id}/replenishment-report`
      );
      setReport(res.data);
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to load replenishment expense report';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [replenishmentVoucher?.id]);

  useEffect(() => {
    if (isOpen && replenishmentVoucher?.id) {
      fetchReport();
    } else if (!isOpen) {
      setReport(null);
      setError(null);
    }
  }, [isOpen, replenishmentVoucher?.id, fetchReport]);

  if (!isOpen || !replenishmentVoucher) return null;

  const handlePrintPDF = () => {
    api.post('/solar/finance/activity-logs', {
      event: 'voucher_printed',
      description: `Downloaded Last Expenses Report for Float Replenishment #${replenishmentVoucher.voucher_no}`,
      properties: {
        voucher_no: replenishmentVoucher.voucher_no,
        type: 'replenishment_expense_report',
      },
    }).catch(() => {});
    window.print();
  };

  const handleExportCSV = () => {
    if (!report) return;

    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const lines = [];

    lines.push(['Circle Engineering (Pvt) Ltd - Petty Cash Replenishment Expense Report'].map(escapeCsv).join(','));
    lines.push(['Replenishment Voucher', report.replenishment.voucher_no, 'Replenishment Date', formatDateTime(report.replenishment.created_at)].map(escapeCsv).join(','));
    lines.push(['Float Account', report.account.account_name, 'Custodian', report.account.custodian_name].map(escapeCsv).join(','));
    lines.push(['Period From', formatDate(report.period.from), 'Period To', formatDate(report.period.to)].map(escapeCsv).join(','));
    lines.push(['Total Cycle Expenses (LKR)', report.summary.total_expenses, 'Replenishment Amount (LKR)', report.summary.replenishment_amount].map(escapeCsv).join(','));
    lines.push('');

    // Category Summary
    lines.push(['CATEGORY SUMMARY'].map(escapeCsv).join(','));
    lines.push(['Category', 'Voucher Count', 'Total Amount (LKR)', 'Share (%)'].map(escapeCsv).join(','));
    report.categories.forEach((cat) => {
      lines.push([cat.category, cat.count, cat.total.toFixed(2), `${cat.percentage}%`].map(escapeCsv).join(','));
    });
    lines.push(['TOTAL', report.summary.expense_count, report.summary.total_expenses.toFixed(2), '100%'].map(escapeCsv).join(','));
    lines.push('');

    // Categorized Itemized Expenses
    lines.push(['ITEMIZED EXPENSES BY CATEGORY'].map(escapeCsv).join(','));
    lines.push(['Category', 'Voucher No', 'Date', 'Payee', 'Description', 'Recorded By', 'Amount (LKR)'].map(escapeCsv).join(','));
    report.categories.forEach((cat) => {
      cat.items.forEach((item) => {
        lines.push([
          cat.category,
          item.voucher_no,
          formatDate(item.date),
          item.paid_to,
          item.notes,
          item.recorder,
          item.amount.toFixed(2),
        ].map(escapeCsv).join(','));
      });
    });

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `Replenishment_Expenses_Report_${report.replenishment.voucher_no}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success('CSV report downloaded!');
  };

  const categories = report?.categories || [];
  const summary = report?.summary || {};
  const maxCategoryTotal = categories.length ? Math.max(...categories.map((c) => c.total)) : 0;

  return (
    <div
      className="replenishment-report-overlay"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.78)',
        backdropFilter: 'blur(4px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.25rem',
        overflowY: 'auto',
      }}
    >
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          width: '100%',
          maxWidth: '980px',
          maxHeight: '94vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.3)',
          overflow: 'hidden',
          border: '1px solid #e2e8f0',
        }}
      >
        {/* Top Action Bar (Hidden on print) */}
        <div
          className="no-print"
          style={{
            padding: '0.95rem 1.4rem',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: '#f8fafc',
            gap: '0.75rem',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div style={{
              width: '34px',
              height: '34px',
              borderRadius: '8px',
              backgroundColor: 'rgba(16, 185, 129, 0.12)',
              color: '#10b981',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              <FileBarChart2 size={18} />
            </div>
            <div>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: 0, color: '#0f172a' }}>
                Last Expenses Report — {replenishmentVoucher.voucher_no}
              </h3>
              <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                Categorized petty cash expenses & visual breakdown prior to float replenishment
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              onClick={handleExportCSV}
              disabled={!report || loading}
              className="btn btn-secondary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.45rem 0.85rem',
                fontSize: '0.8rem',
                fontWeight: 600,
              }}
            >
              <Download size={14} /> Export CSV
            </button>

            <button
              onClick={handlePrintPDF}
              disabled={!report || loading}
              className="btn btn-primary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.45rem 1rem',
                fontSize: '0.82rem',
                fontWeight: 700,
                backgroundColor: '#10b981',
                borderColor: '#10b981',
                color: '#ffffff',
              }}
            >
              <Printer size={15} /> Download / Print PDF
            </button>

            <button
              onClick={onClose}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#64748b',
                cursor: 'pointer',
                padding: '0.35rem',
                borderRadius: '6px',
                display: 'flex',
                alignItems: 'center',
              }}
              title="Close"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Scrollable Report Canvas */}
        <div
          style={{
            padding: '1.5rem',
            overflowY: 'auto',
            backgroundColor: '#e2e8f0',
            flex: 1,
          }}
        >
          {loading ? (
            <div style={{
              background: '#ffffff',
              padding: '4rem 2rem',
              borderRadius: '8px',
              textAlign: 'center',
              color: '#64748b',
              fontSize: '0.95rem',
            }}>
              Generating categorized expenses report...
            </div>
          ) : error ? (
            <div style={{
              background: '#ffffff',
              padding: '3rem 2rem',
              borderRadius: '8px',
              textAlign: 'center',
              color: '#ef4444',
            }}>
              <AlertCircle size={32} style={{ marginBottom: '0.5rem' }} />
              <div style={{ fontWeight: 700 }}>{error}</div>
            </div>
          ) : report ? (
            <div
              className="printable-replenishment-report"
              style={{
                background: '#ffffff',
                color: '#0f172a',
                fontFamily: "'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, sans-serif",
                padding: '28px 32px',
                maxWidth: '880px',
                margin: '0 auto',
                border: '1px solid #cbd5e1',
                boxShadow: '0 4px 14px rgba(0,0,0,0.06)',
                fontSize: '12px',
                lineHeight: 1.45,
                boxSizing: 'border-box',
              }}
            >
              {/* 1. Corporate Letterhead */}
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                borderBottom: '2.5px solid #0f172a',
                paddingBottom: '14px',
                marginBottom: '16px',
                gap: '12px',
              }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
                    <div style={{
                      width: '34px',
                      height: '34px',
                      borderRadius: '6px',
                      background: '#10b981',
                      color: '#ffffff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 800,
                      fontSize: '17px',
                    }}>
                      C
                    </div>
                    <div>
                      <div style={{ fontSize: '17px', fontWeight: 800, letterSpacing: '0.03em', color: '#0f172a', textTransform: 'uppercase' }}>
                        Circle Engineering (Pvt) Ltd
                      </div>
                      <div style={{ fontSize: '10.5px', color: '#475569', fontWeight: 600 }}>
                        Solar Division · Finance & Petty Cash Control
                      </div>
                    </div>
                  </div>
                  <div style={{ fontSize: '9.5px', color: '#64748b', marginTop: '5px', lineHeight: 1.35 }}>
                    No. 45/2, Nawala Road, Narahenpita, Colombo 05, Sri Lanka<br />
                    Reg: <strong>PV-00234190</strong> | accounts@circlegroup.lk
                  </div>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <div style={{
                    fontSize: '9.5px',
                    fontWeight: 800,
                    color: '#10b981',
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                  }}>
                    Petty Cash Cycle Statement
                  </div>
                  <div style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a', marginTop: '2px' }}>
                    {report.replenishment.voucher_no}
                  </div>
                  <div style={{ fontSize: '10px', color: '#475569', marginTop: '2px' }}>
                    Replenished: <strong>{formatDateTime(report.replenishment.created_at)}</strong>
                  </div>
                  <div style={{ fontSize: '9.5px', color: '#64748b', marginTop: '2px' }}>
                    Generated: {formatDateTime(new Date().toISOString())}
                  </div>
                </div>
              </div>

              {/* 2. Report Title & Float Metadata */}
              <div style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '6px',
                padding: '12px 14px',
                marginBottom: '16px',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                  <div>
                    <div style={{ fontSize: '13.5px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#0f172a' }}>
                      Float Replenishment — Categorized Expenses Report
                    </div>
                    <div style={{ fontSize: '10px', color: '#64748b' }}>
                      Summary of petty cash expenses incurred prior to this replenishment
                      {report.period.previous_replenishment_no
                        ? ` (since ${report.period.previous_replenishment_no})`
                        : ' (initial cycle)'}
                    </div>
                  </div>
                  <span style={{
                    border: '1.5px solid #10b981',
                    background: 'rgba(16, 185, 129, 0.08)',
                    color: '#047857',
                    padding: '3px 10px',
                    borderRadius: '4px',
                    fontSize: '10px',
                    fontWeight: 800,
                    letterSpacing: '0.05em',
                    textTransform: 'uppercase',
                  }}>
                    REPLENISHED
                  </span>
                </div>

                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(4, 1fr)',
                  gap: '10px',
                  borderTop: '1px solid #e2e8f0',
                  paddingTop: '10px',
                  fontSize: '10.5px',
                }}>
                  <div>
                    <div style={{ color: '#64748b', fontSize: '9px', fontWeight: 700, textTransform: 'uppercase' }}>Float Account</div>
                    <div style={{ fontWeight: 700, color: '#0f172a' }}>{report.account.account_name}</div>
                  </div>
                  <div>
                    <div style={{ color: '#64748b', fontSize: '9px', fontWeight: 700, textTransform: 'uppercase' }}>Custodian</div>
                    <div style={{ fontWeight: 700, color: '#0f172a' }}>{report.account.custodian_name}</div>
                  </div>
                  <div>
                    <div style={{ color: '#64748b', fontSize: '9px', fontWeight: 700, textTransform: 'uppercase' }}>Expense Period</div>
                    <div style={{ fontWeight: 700, color: '#0f172a' }}>
                      {formatDate(report.period.from)} – {formatDate(report.period.to)}
                    </div>
                  </div>
                  <div>
                    <div style={{ color: '#64748b', fontSize: '9px', fontWeight: 700, textTransform: 'uppercase' }}>Site / Project</div>
                    <div style={{ fontWeight: 700, color: '#0f172a' }}>{report.account.project_name}</div>
                  </div>
                </div>
              </div>

              {/* 3. KPI Summary Row */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(4, 1fr)',
                gap: '10px',
                marginBottom: '18px',
              }}>
                <div style={{ border: '1px solid #e2e8f0', borderTop: '3px solid #ef4444', borderRadius: '6px', padding: '10px 12px', background: '#ffffff' }}>
                  <div style={{ fontSize: '9px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Total Cycle Expenses</div>
                  <div style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a', marginTop: '3px' }}>
                    LKR {formatLKR(summary.total_expenses)}
                  </div>
                  <div style={{ fontSize: '9.5px', color: '#64748b', marginTop: '2px' }}>
                    {summary.expense_count} {summary.expense_count === 1 ? 'voucher' : 'vouchers'}
                  </div>
                </div>

                <div style={{ border: '1px solid #e2e8f0', borderTop: '3px solid #10b981', borderRadius: '6px', padding: '10px 12px', background: '#ffffff' }}>
                  <div style={{ fontSize: '9px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Replenishment Amount</div>
                  <div style={{ fontSize: '15px', fontWeight: 800, color: '#047857', marginTop: '3px' }}>
                    LKR {formatLKR(summary.replenishment_amount)}
                  </div>
                  <div style={{ fontSize: '9.5px', color: '#64748b', marginTop: '2px' }}>
                    Ref: {report.replenishment.voucher_no}
                  </div>
                </div>

                <div style={{ border: '1px solid #e2e8f0', borderTop: '3px solid #3b82f6', borderRadius: '6px', padding: '10px 12px', background: '#ffffff' }}>
                  <div style={{ fontSize: '9px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Reconciliation Variance</div>
                  <div style={{
                    fontSize: '15px',
                    fontWeight: 800,
                    color: Math.abs(summary.variance || 0) < 0.01 ? '#10b981' : '#f59e0b',
                    marginTop: '3px',
                  }}>
                    {Math.abs(summary.variance || 0) < 0.01
                      ? 'LKR 0.00'
                      : `${summary.variance > 0 ? '+' : ''}LKR ${formatLKR(summary.variance)}`}
                  </div>
                  <div style={{ fontSize: '9.5px', color: '#64748b', marginTop: '2px' }}>
                    {Math.abs(summary.variance || 0) < 0.01 ? 'Exact match to expenses' : 'Replenishment vs spend'}
                  </div>
                </div>

                <div style={{ border: '1px solid #e2e8f0', borderTop: '3px solid #8b5cf6', borderRadius: '6px', padding: '10px 12px', background: '#ffffff' }}>
                  <div style={{ fontSize: '9px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Top Expense Category</div>
                  <div style={{
                    fontSize: '12.5px',
                    fontWeight: 800,
                    color: '#0f172a',
                    marginTop: '4px',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}>
                    {summary.top_category ? summary.top_category.category : 'None'}
                  </div>
                  <div style={{ fontSize: '9.5px', color: '#64748b', marginTop: '3px' }}>
                    {summary.top_category
                      ? `LKR ${formatLKR(summary.top_category.total)} (${summary.top_category.percentage}%)`
                      : 'No expenses in cycle'}
                  </div>
                </div>
              </div>

              {/* 4. Charts Section: Donut Distribution + Horizontal Category Bar Chart */}
              {categories.length > 0 && (
                <div
                  className="print-avoid-break"
                  style={{
                    border: '1px solid #cbd5e1',
                    borderRadius: '6px',
                    padding: '14px 16px',
                    marginBottom: '18px',
                    background: '#ffffff',
                  }}
                >
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    borderBottom: '1px solid #e2e8f0',
                    paddingBottom: '8px',
                    marginBottom: '14px',
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11.5px', fontWeight: 800, textTransform: 'uppercase', color: '#0f172a' }}>
                      <PieIcon size={14} color="#10b981" /> Expense Distribution by Category
                    </div>
                    <div style={{ fontSize: '9.5px', color: '#64748b' }}>
                      Visual share & category comparison (LKR)
                    </div>
                  </div>

                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: '220px 1fr',
                    gap: '20px',
                    alignItems: 'center',
                  }}>
                    {/* Left: Vector Donut Chart */}
                    <CategoryDonutSVG
                      categories={categories}
                      totalExpenses={summary.total_expenses}
                    />

                    {/* Right: Horizontal Comparison Bar Chart */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
                      {categories.map((cat, idx) => {
                        const color = CHART_COLORS[idx % CHART_COLORS.length];
                        const barWidth = maxCategoryTotal > 0 ? Math.max((cat.total / maxCategoryTotal) * 100, 3) : 0;

                        return (
                          <div key={cat.category}>
                            <div style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'baseline',
                              fontSize: '10.5px',
                              marginBottom: '3px',
                              gap: '8px',
                            }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, color: '#0f172a' }}>
                                <span style={{
                                  width: '9px',
                                  height: '9px',
                                  borderRadius: '2px',
                                  backgroundColor: color,
                                  display: 'inline-block',
                                  flexShrink: 0,
                                }} />
                                <span>{cat.category}</span>
                                <span style={{ fontSize: '9.5px', fontWeight: 600, color: '#64748b' }}>
                                  ({cat.count} {cat.count === 1 ? 'bill' : 'bills'})
                                </span>
                              </div>
                              <div style={{ fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap' }}>
                                LKR {formatLKR(cat.total)}{' '}
                                <span style={{ color: '#64748b', fontWeight: 600, fontSize: '9.5px' }}>
                                  ({cat.percentage}%)
                                </span>
                              </div>
                            </div>
                            <div style={{
                              width: '100%',
                              height: '9px',
                              backgroundColor: '#f1f5f9',
                              borderRadius: '999px',
                              overflow: 'hidden',
                            }}>
                              <div style={{
                                width: `${barWidth}%`,
                                height: '100%',
                                backgroundColor: color,
                                borderRadius: '999px',
                              }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* 5. Category Summary Table */}
              <div className="print-avoid-break" style={{ marginBottom: '18px' }}>
                <div style={{
                  fontSize: '11.5px',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  color: '#0f172a',
                  marginBottom: '8px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}>
                  <BarChart2 size={14} color="#3b82f6" /> Categorized Expense Summary
                </div>

                {categories.length === 0 ? (
                  <div style={{
                    border: '1px dashed #cbd5e1',
                    borderRadius: '6px',
                    padding: '24px',
                    textAlign: 'center',
                    color: '#64748b',
                    background: '#f8fafc',
                  }}>
                    No petty cash expense vouchers were recorded for <strong>{report.account.account_name}</strong> in the cycle preceding this replenishment.
                  </div>
                ) : (
                  <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #cbd5e1' }}>
                    <thead>
                      <tr style={{ background: '#f1f5f9', borderBottom: '1.5px solid #cbd5e1', fontSize: '9.5px', textTransform: 'uppercase', color: '#475569' }}>
                        <th style={{ padding: '7px 10px', textAlign: 'left' }}>Expense Category</th>
                        <th style={{ padding: '7px 10px', textAlign: 'center', width: '90px' }}>Vouchers</th>
                        <th style={{ padding: '7px 10px', textAlign: 'right', width: '140px' }}>Category Total (LKR)</th>
                        <th style={{ padding: '7px 10px', textAlign: 'right', width: '90px' }}>% Share</th>
                      </tr>
                    </thead>
                    <tbody style={{ fontSize: '11px' }}>
                      {categories.map((cat, idx) => (
                        <tr key={cat.category} style={{ borderBottom: '1px solid #e2e8f0' }}>
                          <td style={{ padding: '7px 10px', fontWeight: 700, color: '#0f172a' }}>
                            <span style={{
                              display: 'inline-block',
                              width: '8px',
                              height: '8px',
                              borderRadius: '50%',
                              backgroundColor: CHART_COLORS[idx % CHART_COLORS.length],
                              marginRight: '8px',
                            }} />
                            {cat.category}
                          </td>
                          <td style={{ padding: '7px 10px', textAlign: 'center', color: '#475569' }}>{cat.count}</td>
                          <td style={{ padding: '7px 10px', textAlign: 'right', fontWeight: 700 }}>
                            {formatLKR(cat.total)}
                          </td>
                          <td style={{ padding: '7px 10px', textAlign: 'right', color: '#475569', fontWeight: 600 }}>
                            {cat.percentage}%
                          </td>
                        </tr>
                      ))}
                      <tr style={{ background: '#f8fafc', borderTop: '2px solid #cbd5e1', fontWeight: 800 }}>
                        <td style={{ padding: '8px 10px', textTransform: 'uppercase' }}>Total Cycle Expenses</td>
                        <td style={{ padding: '8px 10px', textAlign: 'center' }}>{summary.expense_count}</td>
                        <td style={{ padding: '8px 10px', textAlign: 'right', fontSize: '12px' }}>
                          LKR {formatLKR(summary.total_expenses)}
                        </td>
                        <td style={{ padding: '8px 10px', textAlign: 'right' }}>100%</td>
                      </tr>
                    </tbody>
                  </table>
                )}
              </div>

              {/* 6. Detailed Itemized Expenses Grouped by Category */}
              {categories.length > 0 && (
                <div style={{ marginBottom: '18px' }}>
                  <div style={{
                    fontSize: '11.5px',
                    fontWeight: 800,
                    textTransform: 'uppercase',
                    color: '#0f172a',
                    marginBottom: '10px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}>
                    <Receipt size={14} color="#10b981" /> Itemized Expenses Breakdown by Category
                  </div>

                  {categories.map((cat, idx) => {
                    const color = CHART_COLORS[idx % CHART_COLORS.length];
                    return (
                      <div
                        key={cat.category}
                        className="print-avoid-break"
                        style={{
                          marginBottom: '12px',
                          border: '1px solid #cbd5e1',
                          borderRadius: '5px',
                          overflow: 'hidden',
                        }}
                      >
                        <div style={{
                          background: '#f8fafc',
                          borderBottom: '1px solid #cbd5e1',
                          borderLeft: `4px solid ${color}`,
                          padding: '6px 10px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          fontSize: '10.5px',
                          fontWeight: 800,
                        }}>
                          <span style={{ color: '#0f172a' }}>
                            {cat.category}{' '}
                            <span style={{ color: '#64748b', fontWeight: 600 }}>
                              ({cat.count} {cat.count === 1 ? 'item' : 'items'})
                            </span>
                          </span>
                          <span style={{ color: '#0f172a' }}>
                            Subtotal: LKR {formatLKR(cat.total)} ({cat.percentage}%)
                          </span>
                        </div>

                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10.5px' }}>
                          <thead>
                            <tr style={{ background: '#ffffff', borderBottom: '1px solid #e2e8f0', fontSize: '9px', textTransform: 'uppercase', color: '#64748b' }}>
                              <th style={{ padding: '5px 8px', textAlign: 'left', width: '115px' }}>Voucher No</th>
                              <th style={{ padding: '5px 8px', textAlign: 'left', width: '80px' }}>Date</th>
                              <th style={{ padding: '5px 8px', textAlign: 'left', width: '120px' }}>Payee</th>
                              <th style={{ padding: '5px 8px', textAlign: 'left' }}>Description</th>
                              <th style={{ padding: '5px 8px', textAlign: 'left', width: '95px' }}>Recorded By</th>
                              <th style={{ padding: '5px 8px', textAlign: 'right', width: '95px' }}>Amount (LKR)</th>
                            </tr>
                          </thead>
                          <tbody>
                            {cat.items.map((item) => (
                              <tr key={item.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                <td style={{ padding: '6px 8px', fontWeight: 700, fontFamily: 'monospace', fontSize: '10px' }}>
                                  {item.voucher_no}
                                </td>
                                <td style={{ padding: '6px 8px', color: '#475569' }}>{formatDate(item.date)}</td>
                                <td style={{ padding: '6px 8px', fontWeight: 600 }}>{item.paid_to}</td>
                                <td style={{ padding: '6px 8px', color: '#334155', wordBreak: 'break-word' }}>
                                  {item.notes || '—'}
                                </td>
                                <td style={{ padding: '6px 8px', color: '#64748b' }}>{item.recorder}</td>
                                <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 700 }}>
                                  {formatLKR(item.amount)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* 7. Replenishment Summary in Words */}
              <div
                className="print-avoid-break"
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '5px',
                  padding: '8px 12px',
                  marginBottom: '18px',
                  fontSize: '10.5px',
                }}
              >
                <span style={{ fontWeight: 800, color: '#64748b', textTransform: 'uppercase', marginRight: '8px' }}>
                  Replenishment Value in Words:
                </span>
                <span style={{ fontWeight: 700, fontStyle: 'italic', color: '#0f172a' }}>
                  {numberToWords(summary.replenishment_amount)}
                </span>
              </div>

              {/* 8. 3-Tier Sign-Off Block */}
              <div
                className="print-avoid-break"
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 1fr)',
                  gap: '12px',
                  border: '1px solid #cbd5e1',
                  borderRadius: '5px',
                  padding: '12px',
                  marginBottom: '12px',
                }}
              >
                <div style={{ borderRight: '1px solid #e2e8f0', paddingRight: '10px', textAlign: 'center' }}>
                  <div style={{ fontSize: '9px', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>
                    1. Prepared By (Custodian)
                  </div>
                  <div style={{ height: '38px' }} />
                  <div style={{ borderTop: '1px dashed #94a3b8', paddingTop: '4px' }}>
                    <div style={{ fontWeight: 700, fontSize: '10.5px' }}>{report.account.custodian_name}</div>
                    <div style={{ fontSize: '8.5px', color: '#64748b' }}>Date: {formatDate(report.replenishment.created_at)}</div>
                  </div>
                </div>

                <div style={{ borderRight: '1px solid #e2e8f0', paddingRight: '10px', textAlign: 'center' }}>
                  <div style={{ fontSize: '9px', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>
                    2. Verified By (Accountant)
                  </div>
                  <div style={{ height: '38px' }} />
                  <div style={{ borderTop: '1px dashed #94a3b8', paddingTop: '4px' }}>
                    <div style={{ fontWeight: 700, fontSize: '10.5px' }}>{report.replenishment.recorder_name}</div>
                    <div style={{ fontSize: '8.5px', color: '#64748b' }}>Accounts & Finance</div>
                  </div>
                </div>

                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '9px', fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>
                    3. Approved By (Director / PM)
                  </div>
                  <div style={{ height: '38px' }} />
                  <div style={{ borderTop: '1px dashed #94a3b8', paddingTop: '4px' }}>
                    <div style={{ fontWeight: 700, fontSize: '10.5px' }}>{report.replenishment.approver_name}</div>
                    <div style={{ fontSize: '8.5px', color: '#64748b' }}>Authorized Signatory</div>
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                borderTop: '1px solid #cbd5e1',
                paddingTop: '7px',
                fontSize: '8.5px',
                color: '#64748b',
              }}>
                <span>Circle Engineering (Pvt) Ltd — Solar Finance Division Petty Cash Audit Report</span>
                <span style={{ fontFamily: 'monospace' }}>Ref: {report.replenishment.voucher_no}</span>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Dedicated A4 Print / Save-as-PDF Styles */}
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 10mm;
          }
          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          body * {
            visibility: hidden !important;
          }
          .printable-replenishment-report,
          .printable-replenishment-report * {
            visibility: visible !important;
          }
          .printable-replenishment-report {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
            margin: 0 !important;
            padding: 8px !important;
            border: none !important;
            box-shadow: none !important;
            background: #ffffff !important;
          }
          .print-avoid-break {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>
    </div>
  );
}
