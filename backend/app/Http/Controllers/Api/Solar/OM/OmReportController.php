<?php

namespace App\Http\Controllers\Api\Solar\OM;

use App\Http\Controllers\Controller;
use App\Models\OmAsset;
use App\Models\OmCleaningLog;
use App\Models\OmGenerationLog;
use App\Models\OmInspection;
use App\Models\OmPlant;
use App\Models\OmSpareMovement;
use App\Models\OmWorkOrder;
use App\Models\SolarCashRequest;
use Barryvdh\DomPDF\Facade\Pdf;
use Carbon\Carbon;
use Illuminate\Http\Request;

class OmReportController extends Controller
{
    private function buildMonthlyReportData(OmPlant $plant, string $monthStr): array
    {
        $start = Carbon::parse($monthStr . '-01')->startOfMonth();
        $end = $start->copy()->endOfMonth();

        $genLogs = OmGenerationLog::where('om_plant_id', $plant->id)
            ->whereBetween('log_date', [$start->toDateString(), $end->toDateString()])
            ->orderBy('log_date')
            ->get();

        $wos = OmWorkOrder::with(['asset:id,asset_code,name', 'assignedTechnicianLink:id,name'])
            ->where('om_plant_id', $plant->id)
            ->whereBetween('reported_at', [$start, $end])
            ->orderByDesc('reported_at')
            ->get();

        $cleanings = OmCleaningLog::where('om_plant_id', $plant->id)
            ->whereBetween('cleaning_date', [$start->toDateString(), $end->toDateString()])
            ->orderBy('cleaning_date')
            ->get();

        $inspections = OmInspection::withCount('findings')
            ->where('om_plant_id', $plant->id)
            ->whereBetween('inspection_date', [$start->toDateString(), $end->toDateString()])
            ->get();

        $spares = OmSpareMovement::with(['sparePart:id,part_code,name,unit', 'workOrder:id,wo_number'])
            ->where('om_plant_id', $plant->id)
            ->where('movement_type', 'out')
            ->whereBetween('created_at', [$start, $end])
            ->get();

        $financeRequests = SolarCashRequest::where('om_plant_id', $plant->id)
            ->whereBetween('created_at', [$start, $end])
            ->get();

        $totalKwh = round((float) $genLogs->sum('exported_kwh'), 2);
        $expectedKwh = round((float) $genLogs->sum('expected_kwh'), 2);
        $prLogs = $genLogs->whereNotNull('performance_ratio');
        $avgPr = $prLogs->count() > 0 ? round((float) $prLogs->avg('performance_ratio'), 2) : null;
        $avgTechAvail = $genLogs->count() > 0 ? round((float) $genLogs->avg('technical_availability'), 2) : 100.0;
        $avgContractAvail = $genLogs->count() > 0 ? round((float) $genLogs->avg('contractual_availability'), 2) : 100.0;
        $lostKwh = round((float) $genLogs->sum('lost_kwh'), 2);
        $lostLkr = round((float) $genLogs->sum('lost_lkr'), 2);

        $pmWos = $wos->where('type', 'preventive');
        $cmWos = $wos->where('type', 'corrective');
        $sparesCost = round((float) $spares->sum('total_cost_lkr'), 2);
        $cleaningCost = round((float) $cleanings->sum('cost_lkr'), 2);
        $financeCost = round((float) $financeRequests->sum('amount_requested'), 2);
        $totalOmCost = round($sparesCost + $cleaningCost + $financeCost, 2);
        $mwp = max(0.001, (float) $plant->dc_capacity_kwp / 1000);

        return [
            'plant'        => $plant,
            'month'        => $monthStr,
            'month_label'  => $start->format('F Y'),
            'period_start' => $start->toDateString(),
            'period_end'   => $end->toDateString(),
            'kpis' => [
                'exported_mwh'            => round($totalKwh / 1000, 2),
                'expected_mwh'            => round($expectedKwh / 1000, 2),
                'specific_yield'          => $plant->dc_capacity_kwp > 0 ? round($totalKwh / $plant->dc_capacity_kwp, 2) : 0,
                'avg_pr'                  => $avgPr,
                'technical_availability'  => $avgTechAvail,
                'contractual_availability'=> $avgContractAvail,
                'lost_kwh'                => $lostKwh,
                'lost_lkr'                => $lostLkr,
                'cm_total'                => $cmWos->count(),
                'cm_resolved'             => $cmWos->whereIn('status', ['resolved', 'closed'])->count(),
                'pm_total'                => $pmWos->count(),
                'pm_completed'            => $pmWos->whereIn('status', ['resolved', 'closed'])->count(),
                'sla_breaches'            => $wos->filter(fn ($w) => $w->sla_response_breached || $w->sla_resolution_breached)->count(),
                'spares_cost_lkr'         => $sparesCost,
                'cleaning_cost_lkr'       => $cleaningCost,
                'finance_requests_lkr'    => $financeCost,
                'total_om_cost_lkr'       => $totalOmCost,
                'cost_per_mwp_lkr'        => round($totalOmCost / $mwp, 2),
            ],
            'generation_logs'  => $genLogs,
            'work_orders'      => $wos->values(),
            'cleaning_logs'    => $cleanings,
            'inspections'      => $inspections,
            'spares_used'      => $spares,
            'finance_requests' => $financeRequests,
        ];
    }

    public function monthlyPreview(Request $request)
    {
        $request->validate([
            'om_plant_id' => 'required|exists:om_plants,id',
            'month'       => 'required|date_format:Y-m',
        ]);

        $plant = OmPlant::findOrFail($request->om_plant_id);
        return response()->json($this->buildMonthlyReportData($plant, $request->month));
    }

    public function downloadMonthlyPdf(Request $request)
    {
        $request->validate([
            'om_plant_id' => 'required|exists:om_plants,id',
            'month'       => 'required|date_format:Y-m',
        ]);

        $plant = OmPlant::findOrFail($request->om_plant_id);
        $report = $this->buildMonthlyReportData($plant, $request->month);

        $pdf = Pdf::loadView('pdf.solar_om_monthly_report', $report)->setPaper('a4');
        $filename = "OM_Monthly_Report_{$plant->plant_code}_{$request->month}.pdf";
        return $pdf->download($filename);
    }

    /**
     * Portfolio reliability (MTBF by inverter model) & O&M Cost per MWp summary.
     */
    public function portfolioAnalytics()
    {
        $inverters = OmAsset::where('asset_type', 'inverter')
            ->withCount(['workOrders as failure_count' => fn ($q) => $q->where('type', 'corrective')])
            ->get();

        $mtbfByModel = $inverters->groupBy(fn ($a) => trim(($a->make ?: 'Unknown') . ' ' . ($a->model ?: '')))
            ->map(function ($group, $model) {
                $failures = (int) $group->sum('failure_count');
                $unitCount = $group->count();
                // Assume 365 * 12 daylight operating hours per inverter per year
                $totalOpHours = $unitCount * 4380;
                return [
                    'inverter_model' => $model,
                    'unit_count'     => $unitCount,
                    'failure_count'  => $failures,
                    'mtbf_hours'     => $failures > 0 ? round($totalOpHours / $failures, 1) : $totalOpHours,
                ];
            })->values();

        $omFinanceRequests = SolarCashRequest::whereNotNull('om_plant_id')
            ->with('requester:id,name')
            ->orderByDesc('created_at')
            ->limit(30)
            ->get();

        return response()->json([
            'mtbf_by_inverter_model' => $mtbfByModel,
            'om_finance_requests'    => $omFinanceRequests,
        ]);
    }
}
