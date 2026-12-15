<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>Monthly Solar O&M Report - {{ $plant->plant_code }} ({{ $month_label }})</title>
    <style>
        body { font-family: DejaVu Sans, sans-serif; font-size: 11px; color: #1f2937; margin: 0; padding: 20px; }
        .header { border-bottom: 3px solid #7c3aed; padding-bottom: 12px; margin-bottom: 18px; }
        .title { font-size: 20px; font-weight: bold; color: #5b21b6; margin: 0; }
        .subtitle { font-size: 11px; color: #6b7280; margin-top: 4px; }
        .section-title { font-size: 13px; font-weight: bold; color: #5b21b6; border-bottom: 1px solid #e5e7eb; padding-bottom: 4px; margin: 16px 0 8px; }
        .kpi-table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
        .kpi-table td { width: 25%; border: 1px solid #e5e7eb; padding: 8px; background: #f9fafb; vertical-align: top; }
        .kpi-label { font-size: 9px; text-transform: uppercase; color: #6b7280; font-weight: bold; }
        .kpi-value { font-size: 15px; font-weight: bold; color: #111827; margin-top: 3px; }
        table.data { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 10px; }
        table.data th { background: #5b21b6; color: #fff; text-align: left; padding: 6px; }
        table.data td { border-bottom: 1px solid #e5e7eb; padding: 5px 6px; }
        .footer { margin-top: 24px; border-top: 1px solid #e5e7eb; padding-top: 8px; font-size: 9px; color: #6b7280; text-align: center; }
    </style>
</head>
<body>
    <div class="header">
        <div class="title">Circle Engineering — Monthly Solar O&amp;M Report</div>
        <div class="subtitle">
            <strong>Plant:</strong> {{ $plant->name }} ({{ $plant->plant_code }}) &nbsp;|&nbsp;
            <strong>Capacity:</strong> {{ number_format($plant->dc_capacity_kwp, 1) }} kWp DC &nbsp;|&nbsp;
            <strong>Period:</strong> {{ $month_label }} ({{ $period_start }} to {{ $period_end }})
        </div>
        @if($plant->client_name)
        <div class="subtitle"><strong>Client:</strong> {{ $plant->client_name }} &nbsp;|&nbsp; <strong>District:</strong> {{ $plant->district ?? 'Sri Lanka' }} &nbsp;|&nbsp; <strong>Inverter:</strong> {{ $plant->inverter_brand ?? '—' }}</div>
        @endif
    </div>

    <div class="section-title">1. Executive Performance Summary (IEC 61724-1)</div>
    <table class="kpi-table">
        <tr>
            <td>
                <div class="kpi-label">Exported Energy</div>
                <div class="kpi-value">{{ number_format($kpis['exported_mwh'], 2) }} MWh</div>
                <div class="subtitle">Expected: {{ number_format($kpis['expected_mwh'], 2) }} MWh</div>
            </td>
            <td>
                <div class="kpi-label">Performance Ratio (PR)</div>
                <div class="kpi-value">{{ $kpis['avg_pr'] !== null ? $kpis['avg_pr'] . '%' : '—' }}</div>
                <div class="subtitle">Specific Yield: {{ $kpis['specific_yield'] }} kWh/kWp</div>
            </td>
            <td>
                <div class="kpi-label">Contractual Availability</div>
                <div class="kpi-value">{{ $kpis['contractual_availability'] }}%</div>
                <div class="subtitle">Technical: {{ $kpis['technical_availability'] }}%</div>
            </td>
            <td>
                <div class="kpi-label">Est. Revenue Loss</div>
                <div class="kpi-value">LKR {{ number_format($kpis['lost_lkr'], 0) }}</div>
                <div class="subtitle">{{ number_format($kpis['lost_kwh'], 0) }} kWh lost</div>
            </td>
        </tr>
        <tr>
            <td>
                <div class="kpi-label">Corrective Work Orders</div>
                <div class="kpi-value">{{ $kpis['cm_resolved'] }} / {{ $kpis['cm_total'] }}</div>
                <div class="subtitle">Resolved / Total logged</div>
            </td>
            <td>
                <div class="kpi-label">Preventive Maintenance</div>
                <div class="kpi-value">{{ $kpis['pm_completed'] }} / {{ $kpis['pm_total'] }}</div>
                <div class="subtitle">SLA Breaches: {{ $kpis['sla_breaches'] }}</div>
            </td>
            <td>
                <div class="kpi-label">Spares &amp; Cleaning Cost</div>
                <div class="kpi-value">LKR {{ number_format($kpis['spares_cost_lkr'] + $kpis['cleaning_cost_lkr'], 0) }}</div>
                <div class="subtitle">Spares: {{ number_format($kpis['spares_cost_lkr'], 0) }}</div>
            </td>
            <td>
                <div class="kpi-label">O&amp;M Cost per MWp</div>
                <div class="kpi-value">LKR {{ number_format($kpis['cost_per_mwp_lkr'], 0) }}</div>
                <div class="subtitle">Total O&amp;M: LKR {{ number_format($kpis['total_om_cost_lkr'], 0) }}</div>
            </td>
        </tr>
    </table>

    <div class="section-title">2. Work Orders &amp; Incidents ({{ count($work_orders) }})</div>
    @if(count($work_orders) === 0)
        <p>No work orders or faults recorded during {{ $month_label }}.</p>
    @else
        <table class="data">
            <thead>
                <tr>
                    <th>WO #</th>
                    <th>Type</th>
                    <th>Severity</th>
                    <th>Title</th>
                    <th>Status</th>
                    <th>Reported</th>
                </tr>
            </thead>
            <tbody>
                @foreach($work_orders as $wo)
                <tr>
                    <td>{{ $wo->wo_number }}</td>
                    <td>{{ ucfirst($wo->type) }}</td>
                    <td>{{ $wo->severity }}</td>
                    <td>{{ $wo->title }}</td>
                    <td>{{ ucfirst(str_replace('_', ' ', $wo->status)) }}</td>
                    <td>{{ $wo->reported_at?->format('Y-m-d') }}</td>
                </tr>
                @endforeach
            </tbody>
        </table>
    @endif

    <div class="section-title">3. Module Cleaning &amp; Inspections</div>
    <p>
        <strong>Cleaning Cycles Completed:</strong> {{ count($cleaning_logs) }} &nbsp;|&nbsp;
        <strong>Predictive Inspections Logged:</strong> {{ count($inspections) }} &nbsp;|&nbsp;
        <strong>Spares Issued:</strong> {{ count($spares_used) }} line item(s)
    </p>
    @if(count($spares_used) > 0)
        <table class="data">
            <thead>
                <tr>
                    <th>Part Code</th>
                    <th>Description</th>
                    <th>Qty</th>
                    <th>Work Order</th>
                    <th>Cost (LKR)</th>
                </tr>
            </thead>
            <tbody>
                @foreach($spares_used as $sp)
                <tr>
                    <td>{{ $sp->sparePart?->part_code }}</td>
                    <td>{{ $sp->sparePart?->name }}</td>
                    <td>{{ $sp->quantity }} {{ $sp->sparePart?->unit }}</td>
                    <td>{{ $sp->workOrder?->wo_number ?? '—' }}</td>
                    <td>{{ number_format($sp->total_cost_lkr, 2) }}</td>
                </tr>
                @endforeach
            </tbody>
        </table>
    @endif

    <div class="footer">
        Generated by Circle Engineering Solar O&amp;M Portal on {{ now()->format('Y-m-d H:i') }} — Confidential Client Report
    </div>
</body>
</html>
