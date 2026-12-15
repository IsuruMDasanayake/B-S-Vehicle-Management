<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>AMC Invoice - {{ $invoice->invoice_number }}</title>
    <style>
        body { font-family: DejaVu Sans, sans-serif; font-size: 11px; color: #1f2937; padding: 24px; }
        .top { border-bottom: 3px solid #7c3aed; padding-bottom: 12px; margin-bottom: 20px; }
        .brand { font-size: 20px; font-weight: bold; color: #5b21b6; }
        .inv-no { font-size: 14px; font-weight: bold; margin-top: 4px; }
        .meta { width: 100%; margin-bottom: 18px; }
        .meta td { vertical-align: top; width: 50%; }
        table.lines { width: 100%; border-collapse: collapse; margin-top: 12px; }
        table.lines th { background: #5b21b6; color: #fff; padding: 8px; text-align: left; }
        table.lines td { border-bottom: 1px solid #e5e7eb; padding: 8px; }
        .right { text-align: right; }
        .total-row td { font-weight: bold; font-size: 13px; background: #f5f3ff; }
        .footer { margin-top: 30px; font-size: 9px; color: #6b7280; text-align: center; border-top: 1px solid #e5e7eb; padding-top: 8px; }
    </style>
</head>
<body>
    <div class="top">
        <div class="brand">Circle Engineering — Solar O&amp;M Division</div>
        <div class="inv-no">AMC TAX INVOICE: {{ $invoice->invoice_number }}</div>
    </div>

    <table class="meta">
        <tr>
            <td>
                <strong>Bill To:</strong><br>
                {{ $invoice->contract?->client_name }}<br>
                Plant: {{ $invoice->plant?->name }} ({{ $invoice->plant?->plant_code }})<br>
                Contract: {{ $invoice->contract?->contract_number }}
            </td>
            <td class="right">
                <strong>Billing Period:</strong> {{ $invoice->billing_period_start?->format('Y-m-d') }} to {{ $invoice->billing_period_end?->format('Y-m-d') }}<br>
                <strong>Due Date:</strong> {{ $invoice->due_date?->format('Y-m-d') }}<br>
                <strong>Status:</strong> {{ strtoupper($invoice->status) }}<br>
                @if($invoice->achieved_availability_pct !== null)
                <strong>Achieved Availability:</strong> {{ $invoice->achieved_availability_pct }}% (Guarantee: {{ $invoice->contract?->guaranteed_availability_pct }}%)
                @endif
            </td>
        </tr>
    </table>

    <table class="lines">
        <thead>
            <tr>
                <th>Description</th>
                <th class="right">Amount (LKR)</th>
            </tr>
        </thead>
        <tbody>
            <tr>
                <td>Solar O&amp;M Contract Fee ({{ ucfirst(str_replace('_', ' ', $invoice->contract?->contract_type ?? 'AMC')) }})</td>
                <td class="right">{{ number_format($invoice->base_amount_lkr, 2) }}</td>
            </tr>
            @if($invoice->sla_adjustment_lkr != 0)
            <tr>
                <td>SLA Availability {{ $invoice->sla_adjustment_lkr < 0 ? 'Penalty' : 'Performance Bonus' }}</td>
                <td class="right">{{ number_format($invoice->sla_adjustment_lkr, 2) }}</td>
            </tr>
            @endif
            @if($invoice->tax_amount_lkr > 0)
            <tr>
                <td>Applicable Taxes (VAT / SSCL)</td>
                <td class="right">{{ number_format($invoice->tax_amount_lkr, 2) }}</td>
            </tr>
            @endif
            <tr class="total-row">
                <td>TOTAL PAYABLE (LKR)</td>
                <td class="right">{{ number_format($invoice->total_amount_lkr, 2) }}</td>
            </tr>
        </tbody>
    </table>

    @if($invoice->notes)
        <p style="margin-top: 16px;"><strong>Notes:</strong> {{ $invoice->notes }}</p>
    @endif

    <div class="footer">
        Circle Engineering Solar Operations &amp; Maintenance — Generated {{ now()->format('Y-m-d H:i') }}
    </div>
</body>
</html>
