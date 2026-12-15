<?php

namespace App\Http\Controllers\Api\Solar\OM;

use App\Http\Controllers\Controller;
use App\Models\OmAmcInvoice;
use App\Models\OmContract;
use App\Models\OmGenerationLog;
use App\Models\OmWorkOrder;
use Barryvdh\DomPDF\Facade\Pdf;
use Carbon\Carbon;
use Illuminate\Http\Request;

class OmContractController extends Controller
{
    public function index(Request $request)
    {
        $query = OmContract::with(['plant:id,plant_code,name,dc_capacity_kwp', 'invoices']);
        if ($request->filled('om_plant_id')) {
            $query->where('om_plant_id', $request->om_plant_id);
        }

        $contracts = $query->orderByDesc('created_at')->get()->map(function (OmContract $c) {
            // Live MTD SLA compliance
            $monthStart = now()->startOfMonth()->toDateString();
            $monthEnd = now()->toDateString();

            $avgAvail = OmGenerationLog::where('om_plant_id', $c->om_plant_id)
                ->whereBetween('log_date', [$monthStart, $monthEnd])
                ->avg('contractual_availability');

            $slaBreaches = OmWorkOrder::where('om_plant_id', $c->om_plant_id)
                ->where('reported_at', '>=', now()->startOfMonth())
                ->where(function ($q) {
                    $q->where('sla_response_breached', true)->orWhere('sla_resolution_breached', true);
                })->count();

            $daysToExpiry = now()->startOfDay()->diffInDays($c->end_date, false);

            $c->mtd_availability_pct = $avgAvail !== null ? round((float) $avgAvail, 2) : null;
            $c->mtd_sla_breaches = $slaBreaches;
            $c->days_to_expiry = $daysToExpiry;
            $c->is_sla_compliant = $avgAvail === null || (float) $avgAvail >= (float) $c->guaranteed_availability_pct;
            return $c;
        });

        $invoices = OmAmcInvoice::with(['contract:id,contract_number,client_name', 'plant:id,plant_code,name'])
            ->when($request->filled('om_plant_id'), fn ($q) => $q->where('om_plant_id', $request->om_plant_id))
            ->orderByDesc('billing_period_start')
            ->get();

        return response()->json([
            'contracts' => $contracts,
            'invoices'  => $invoices,
        ]);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'om_plant_id'                 => 'required|exists:om_plants,id',
            'client_name'                 => 'required|string|max:255',
            'contract_type'               => 'required|in:full_scope_amc,preventive_only,on_call',
            'start_date'                  => 'required|date',
            'end_date'                    => 'required|date|after_or_equal:start_date',
            'annual_fee_lkr'              => 'required|numeric|min:0',
            'billing_cycle'               => 'required|in:monthly,quarterly,semi_annual,annual',
            'guaranteed_availability_pct' => 'nullable|numeric|min:0|max:100',
            'penalty_rate_per_pct_lkr'    => 'nullable|numeric|min:0',
            'bonus_rate_per_pct_lkr'      => 'nullable|numeric|min:0',
            'exclusions'                  => 'nullable|string',
            'status'                      => 'nullable|in:draft,active,expiring,expired,terminated',
            'notes'                       => 'nullable|string',
        ]);

        $contract = OmContract::create([
            ...$data,
            'contract_number'             => OmContract::generateNumber(),
            'guaranteed_availability_pct' => $data['guaranteed_availability_pct'] ?? 98.00,
            'penalty_rate_per_pct_lkr'    => $data['penalty_rate_per_pct_lkr'] ?? 0,
            'bonus_rate_per_pct_lkr'      => $data['bonus_rate_per_pct_lkr'] ?? 0,
            'status'                      => $data['status'] ?? 'active',
            'created_by'                  => $request->user()?->id,
        ]);

        return response()->json($contract->load('plant:id,plant_code,name'), 201);
    }

    public function update(Request $request, OmContract $omContract)
    {
        $data = $request->validate([
            'client_name'                 => 'sometimes|required|string|max:255',
            'contract_type'               => 'sometimes|in:full_scope_amc,preventive_only,on_call',
            'start_date'                  => 'sometimes|date',
            'end_date'                    => 'sometimes|date',
            'annual_fee_lkr'              => 'sometimes|numeric|min:0',
            'billing_cycle'               => 'sometimes|in:monthly,quarterly,semi_annual,annual',
            'guaranteed_availability_pct' => 'nullable|numeric|min:0|max:100',
            'penalty_rate_per_pct_lkr'    => 'nullable|numeric|min:0',
            'bonus_rate_per_pct_lkr'      => 'nullable|numeric|min:0',
            'exclusions'                  => 'nullable|string',
            'status'                      => 'sometimes|in:draft,active,expiring,expired,terminated',
            'notes'                       => 'nullable|string',
        ]);

        $omContract->update($data);
        return response()->json($omContract->fresh('plant:id,plant_code,name'));
    }

    public function destroy(OmContract $omContract)
    {
        $omContract->delete();
        return response()->json(['message' => 'Contract deleted']);
    }

    /**
     * Generate an AMC Invoice for a billing period, automatically computing SLA penalty/bonus.
     */
    public function generateInvoice(Request $request, OmContract $omContract)
    {
        $data = $request->validate([
            'billing_period_start' => 'required|date',
            'billing_period_end'   => 'required|date|after_or_equal:billing_period_start',
            'due_date'             => 'nullable|date',
            'tax_rate_pct'         => 'nullable|numeric|min:0|max:50',
            'notes'                => 'nullable|string',
        ]);

        $baseAmount = $omContract->periodFeeLkr();
        $avgAvail = OmGenerationLog::where('om_plant_id', $omContract->om_plant_id)
            ->whereBetween('log_date', [$data['billing_period_start'], $data['billing_period_end']])
            ->avg('contractual_availability');

        $slaAdjustment = 0.0;
        if ($avgAvail !== null) {
            $diff = (float) $avgAvail - (float) $omContract->guaranteed_availability_pct;
            if ($diff < 0 && $omContract->penalty_rate_per_pct_lkr > 0) {
                $slaAdjustment = round($diff * (float) $omContract->penalty_rate_per_pct_lkr, 2); // negative
            } elseif ($diff > 0 && $omContract->bonus_rate_per_pct_lkr > 0) {
                $slaAdjustment = round($diff * (float) $omContract->bonus_rate_per_pct_lkr, 2); // positive
            }
        }

        $subTotal = max(0, $baseAmount + $slaAdjustment);
        $taxRate = (float) ($data['tax_rate_pct'] ?? 0);
        $taxAmount = round($subTotal * ($taxRate / 100), 2);
        $totalAmount = round($subTotal + $taxAmount, 2);

        $invoice = OmAmcInvoice::create([
            'invoice_number'            => OmAmcInvoice::generateNumber(),
            'om_contract_id'            => $omContract->id,
            'om_plant_id'               => $omContract->om_plant_id,
            'billing_period_start'      => $data['billing_period_start'],
            'billing_period_end'        => $data['billing_period_end'],
            'due_date'                  => $data['due_date'] ?? Carbon::parse($data['billing_period_end'])->addDays(30)->toDateString(),
            'base_amount_lkr'           => $baseAmount,
            'sla_adjustment_lkr'        => $slaAdjustment,
            'tax_amount_lkr'            => $taxAmount,
            'total_amount_lkr'          => $totalAmount,
            'achieved_availability_pct' => $avgAvail !== null ? round((float) $avgAvail, 2) : null,
            'status'                    => 'draft',
            'notes'                     => $data['notes'] ?? null,
            'created_by'                => $request->user()?->id,
        ]);

        return response()->json($invoice->load(['contract', 'plant:id,plant_code,name']), 201);
    }

    public function updateInvoiceStatus(Request $request, OmAmcInvoice $invoice)
    {
        $data = $request->validate([
            'status'            => 'required|in:draft,sent,paid,overdue,cancelled',
            'payment_reference' => 'nullable|string|max:100',
        ]);

        $invoice->update([
            'status'            => $data['status'],
            'payment_reference' => $data['payment_reference'] ?? $invoice->payment_reference,
            'paid_at'           => $data['status'] === 'paid' ? ($invoice->paid_at ?: now()) : $invoice->paid_at,
        ]);

        return response()->json($invoice->fresh(['contract', 'plant:id,plant_code,name']));
    }

    public function downloadInvoicePdf(OmAmcInvoice $invoice)
    {
        $invoice->load(['contract', 'plant']);
        $pdf = Pdf::loadView('pdf.solar_om_invoice', ['invoice' => $invoice])->setPaper('a4');
        return $pdf->download("{$invoice->invoice_number}.pdf");
    }
}
