<?php

namespace App\Http\Controllers\Api\Solar\OM;

use App\Http\Controllers\Controller;
use App\Models\OmAlert;
use App\Models\OmAsset;
use App\Models\OmCleaningLog;
use App\Models\OmGenerationLog;
use App\Models\OmPlant;
use App\Models\OmPmSchedule;
use App\Models\OmTechnicianLink;
use App\Models\OmWorkOrder;
use App\Models\OmWorkOrderActivity;
use Carbon\Carbon;
use Illuminate\Http\Request;

class OmDashboardController extends Controller
{
    public function stats(Request $request)
    {
        $plantId = $request->query('plant_id');
        $ownership = $request->query('ownership_type');
        $range = $request->query('range', 'mtd'); // mtd | 30d | ytd

        $startDate = match ($range) {
            '30d'   => now()->subDays(29)->startOfDay(),
            'ytd'   => now()->startOfYear(),
            default => now()->startOfMonth(),
        };
        $endDate = now()->endOfDay();

        $plantsQuery = OmPlant::query();
        if ($plantId) {
            $plantsQuery->where('id', $plantId);
        }
        if ($ownership) {
            $plantsQuery->where('ownership_type', $ownership);
        }

        $plants = $plantsQuery->withCount([
            'assets',
            'workOrders as open_work_orders_count' => fn ($q) => $q->whereNotIn('status', ['resolved', 'closed']),
            'workOrders as critical_work_orders_count' => fn ($q) => $q->whereNotIn('status', ['resolved', 'closed'])->where('severity', 'P1'),
        ])->get();

        $plantIds = $plants->pluck('id');

        // 1. Open Work Orders, SLA & Ageing
        $openWos = OmWorkOrder::with(['plant:id,name,plant_code', 'asset:id,name,asset_code,asset_type', 'assignedTechnicianLink:id,name,assignee_type'])
            ->whereIn('om_plant_id', $plantIds)
            ->whereNotIn('status', ['resolved', 'closed'])
            ->orderByRaw("FIELD(severity, 'P1', 'P2', 'P3', 'P4')")
            ->orderBy('sla_resolution_due_at')
            ->get();

        $periodWos = OmWorkOrder::whereIn('om_plant_id', $plantIds)
            ->where('reported_at', '>=', $startDate)
            ->get();

        $slaBreached = [];
        $slaAtRisk = [];
        $ageing = ['0_24h' => 0, '1_3d' => 0, '3_7d' => 0, 'over_7d' => 0];
        $bySeverity = ['P1' => 0, 'P2' => 0, 'P3' => 0, 'P4' => 0];
        $byStatus = ['open' => 0, 'acknowledged' => 0, 'assigned' => 0, 'on_site' => 0, 'on_hold' => 0];

        foreach ($openWos as $wo) {
            if (isset($bySeverity[$wo->severity])) $bySeverity[$wo->severity]++;
            if (isset($byStatus[$wo->status])) $byStatus[$wo->status]++;

            $hoursOpen = $wo->reported_at ? $wo->reported_at->diffInHours(now()) : 0;
            if ($hoursOpen <= 24) $ageing['0_24h']++;
            elseif ($hoursOpen <= 72) $ageing['1_3d']++;
            elseif ($hoursOpen <= 168) $ageing['3_7d']++;
            else $ageing['over_7d']++;

            if ($wo->is_sla_response_overdue || $wo->is_sla_resolution_overdue) {
                $slaBreached[] = $wo;
            } elseif (
                !$wo->is_excluded_from_sla &&
                $wo->sla_resolution_due_at &&
                now()->diffInHours($wo->sla_resolution_due_at, false) <= 12 &&
                now()->diffInHours($wo->sla_resolution_due_at, false) >= 0
            ) {
                $slaAtRisk[] = $wo;
            }
        }

        $ackMinutes = $periodWos->map(fn ($w) => $w->response_time_minutes)->filter(fn ($v) => $v !== null);
        $resMinutes = $periodWos->map(fn ($w) => $w->resolution_time_minutes)->filter(fn ($v) => $v !== null);
        $avgResponseHours = $ackMinutes->count() > 0 ? round($ackMinutes->avg() / 60, 1) : 0;
        $mttrHours = $resMinutes->count() > 0 ? round($resMinutes->avg() / 60, 1) : 0;

        // 2. Generation & Performance KPIs (Phase 2)
        $genLogs = OmGenerationLog::whereIn('om_plant_id', $plantIds)
            ->whereBetween('log_date', [$startDate->toDateString(), $endDate->toDateString()])
            ->orderBy('log_date')
            ->get();

        $totalEnergyKwh = round((float) $genLogs->sum('exported_kwh'), 2);
        $totalExpectedKwh = round((float) $genLogs->sum('expected_kwh'), 2);
        $totalBudgetKwh = round((float) $genLogs->sum('budget_kwh'), 2);
        $prLogs = $genLogs->filter(fn ($l) => $l->performance_ratio !== null);
        $portfolioPr = $prLogs->count() > 0 ? round((float) $prLogs->avg('performance_ratio'), 2) : null;
        $portfolioContractAvail = $genLogs->count() > 0 ? round((float) $genLogs->avg('contractual_availability'), 2) : 100.0;

        // Daily Actual vs Expected vs Budget chart series
        $dailyGeneration = $genLogs->groupBy(fn ($l) => Carbon::parse($l->log_date)->toDateString())
            ->map(function ($dayLogs, $date) {
                return [
                    'date'         => $date,
                    'actual_mwh'   => round((float) $dayLogs->sum('exported_kwh') / 1000, 3),
                    'expected_mwh' => round((float) $dayLogs->sum('expected_kwh') / 1000, 3),
                    'budget_mwh'   => round((float) $dayLogs->sum('budget_kwh') / 1000, 3),
                    'avg_pr'       => $dayLogs->whereNotNull('performance_ratio')->count() > 0
                        ? round((float) $dayLogs->whereNotNull('performance_ratio')->avg('performance_ratio'), 1)
                        : null,
                ];
            })->values();

        // Lost Energy & Revenue (combines generation loss + open WO loss)
        $lostKwhPeriod = (float) $genLogs->sum('lost_kwh');
        $lostLkrPeriod = (float) $genLogs->sum('lost_lkr');
        if ($lostKwhPeriod <= 0) {
            foreach ($periodWos as $wo) {
                if (in_array($wo->status, ['resolved', 'closed'])) {
                    $lostKwhPeriod += (float) $wo->estimated_lost_kwh;
                    $lostLkrPeriod += (float) $wo->estimated_lost_lkr;
                } else {
                    $plant = $plants->firstWhere('id', $wo->om_plant_id);
                    $clone = clone $wo;
                    $clone->recalculateImpact($plant);
                    $lostKwhPeriod += (float) $clone->estimated_lost_kwh;
                    $lostLkrPeriod += (float) $clone->estimated_lost_lkr;
                }
            }
        }

        // 3. Availability Heatmap (plants x last 14 days)
        $heatmapDates = [];
        for ($i = 13; $i >= 0; $i--) {
            $heatmapDates[] = now()->subDays($i)->toDateString();
        }
        $heatmapLogs = OmGenerationLog::whereIn('om_plant_id', $plantIds)
            ->whereBetween('log_date', [$heatmapDates[0], $heatmapDates[13]])
            ->get()
            ->groupBy('om_plant_id');

        $availabilityHeatmap = $plants->map(function (OmPlant $p) use ($heatmapDates, $heatmapLogs) {
            $pLogs = ($heatmapLogs[$p->id] ?? collect())->keyBy(fn ($l) => Carbon::parse($l->log_date)->toDateString());
            $days = [];
            foreach ($heatmapDates as $d) {
                $log = $pLogs->get($d);
                $days[] = [
                    'date'  => $d,
                    'avail' => $log ? (float) $log->contractual_availability : null,
                    'pr'    => $log ? $log->performance_ratio : null,
                ];
            }
            return [
                'plant_id'   => $p->id,
                'plant_code' => $p->plant_code,
                'plant_name' => $p->name,
                'days'       => $days,
            ];
        })->values();

        // 4. Preventive Maintenance Compliance & Upcoming 14d
        $pmWos90d = OmWorkOrder::whereIn('om_plant_id', $plantIds)
            ->where('type', 'preventive')
            ->whereNotNull('due_date')
            ->whereBetween('due_date', [now()->subDays(90)->toDateString(), now()->toDateString()])
            ->get();

        $pmDueTotal = $pmWos90d->count();
        $pmOnTime = $pmWos90d->filter(function (OmWorkOrder $w) {
            if (!in_array($w->status, ['resolved', 'closed'], true)) return false;
            $doneAt = $w->resolved_at ?: $w->closed_at;
            return $doneAt && $doneAt->lte(Carbon::parse($w->due_date)->endOfDay());
        })->count();
        $pmCompliancePct = $pmDueTotal > 0 ? round(($pmOnTime / $pmDueTotal) * 100, 1) : 100.0;

        $overduePms = OmWorkOrder::with('plant:id,plant_code,name')
            ->whereIn('om_plant_id', $plantIds)
            ->where('type', 'preventive')
            ->whereNotIn('status', ['resolved', 'closed'])
            ->whereNotNull('due_date')
            ->where('due_date', '<', now()->toDateString())
            ->orderBy('due_date')
            ->limit(8)
            ->get();

        $upcomingPms = OmPmSchedule::with(['plant:id,plant_code,name', 'template:id,code,name'])
            ->whereIn('om_plant_id', $plantIds)
            ->where('is_active', true)
            ->whereBetween('next_due_date', [now()->toDateString(), now()->addDays(14)->toDateString()])
            ->orderBy('next_due_date')
            ->limit(8)
            ->get();

        // 5. Cleaning Due Summary
        $cleaningSummary = $plants->map(function (OmPlant $p) {
            $last = OmCleaningLog::where('om_plant_id', $p->id)->orderByDesc('cleaning_date')->first();
            $daysSince = $last ? Carbon::parse($last->cleaning_date)->diffInDays(now()) : null;
            return [
                'plant_id'         => $p->id,
                'plant_code'       => $p->plant_code,
                'plant_name'       => $p->name,
                'last_cleaned'     => $last?->cleaning_date?->toDateString(),
                'days_since_clean' => $daysSince,
                'soiling_loss_pct' => $last?->soiling_loss_pct,
                'is_due'           => $daysSince === null || $daysSince >= 30,
            ];
        })->values();

        // 6. Open Underperformance Alerts
        $openAlerts = OmAlert::with(['plant:id,plant_code,name', 'linkedWorkOrder:id,wo_number,status'])
            ->whereIn('om_plant_id', $plantIds)
            ->where('status', 'open')
            ->orderByDesc('alert_date')
            ->limit(10)
            ->get();

        // 7. Plant Performance Summary (with Yield, PR & Availability)
        $genByPlant = $genLogs->groupBy('om_plant_id');
        $plantSummary = $plants->map(function (OmPlant $p) use ($openWos, $genByPlant) {
            $plantOpen = $openWos->where('om_plant_id', $p->id);
            $hasCritical = $plantOpen->where('severity', 'P1')->count() > 0;
            $hasHigh = $plantOpen->where('severity', 'P2')->count() > 0;
            $pGen = $genByPlant[$p->id] ?? collect();
            $avgPr = $pGen->whereNotNull('performance_ratio')->count() > 0
                ? round((float) $pGen->whereNotNull('performance_ratio')->avg('performance_ratio'), 1)
                : null;
            $avgAvail = $pGen->count() > 0 ? round((float) $pGen->avg('contractual_availability'), 1) : null;
            $periodMwh = round((float) $pGen->sum('exported_kwh') / 1000, 2);

            $health = 'normal';
            if ($p->status !== 'in_om') $health = 'inactive';
            elseif ($hasCritical) $health = 'critical';
            elseif ($hasHigh || $plantOpen->count() >= 3 || ($avgPr !== null && $avgPr < 70)) $health = 'warning';

            return [
                'id'                      => $p->id,
                'plant_code'              => $p->plant_code,
                'name'                    => $p->name,
                'ownership_type'          => $p->ownership_type,
                'client_name'             => $p->client_name,
                'district'                => $p->district,
                'latitude'                => $p->latitude,
                'longitude'               => $p->longitude,
                'dc_capacity_kwp'         => $p->dc_capacity_kwp,
                'ac_capacity_kw'          => $p->ac_capacity_kw,
                'inverter_brand'          => $p->inverter_brand,
                'status'                  => $p->status,
                'health'                  => $health,
                'assets_count'            => $p->assets_count,
                'open_work_orders_count'  => $plantOpen->count(),
                'critical_count'          => $plantOpen->where('severity', 'P1')->count(),
                'affected_capacity_kwp'   => round((float) $plantOpen->sum('affected_capacity_kwp'), 2),
                'period_mwh'              => $periodMwh,
                'avg_pr'                  => $avgPr,
                'avg_availability'        => $avgAvail,
            ];
        })->sortByDesc('critical_count')->sortByDesc('open_work_orders_count')->values();

        // 8. Recent live activity feed
        $recentActivities = OmWorkOrderActivity::with(['workOrder:id,wo_number,title,severity,om_plant_id', 'workOrder.plant:id,name,plant_code'])
            ->whereHas('workOrder', fn ($q) => $q->whereIn('om_plant_id', $plantIds))
            ->orderByDesc('created_at')
            ->limit(15)
            ->get();

        $expiringWarrantiesCount = OmAsset::whereIn('om_plant_id', $plantIds)
            ->whereNotNull('warranty_end_date')
            ->whereBetween('warranty_end_date', [now()->toDateString(), now()->addDays(90)->toDateString()])
            ->count();

        $faultyAssetsCount = OmAsset::whereIn('om_plant_id', $plantIds)
            ->whereIn('status', ['faulty', 'degraded'])
            ->count();

        return response()->json([
            'kpis' => [
                'total_plants'               => $plants->count(),
                'active_plants'              => $plants->where('status', 'in_om')->count(),
                'in_house_plants'            => $plants->where('ownership_type', 'in_house')->count(),
                'third_party_plants'         => $plants->where('ownership_type', 'third_party')->count(),
                'total_dc_kwp'               => round((float) $plants->sum('dc_capacity_kwp'), 2),
                'total_ac_kw'                => round((float) $plants->sum('ac_capacity_kw'), 2),
                'total_assets'               => (int) $plants->sum('assets_count'),
                'faulty_assets'              => $faultyAssetsCount,
                'open_work_orders'           => $openWos->count(),
                'p1_open'                    => $bySeverity['P1'],
                'p2_open'                    => $bySeverity['P2'],
                'sla_breached_count'         => count($slaBreached),
                'sla_at_risk_count'          => count($slaAtRisk),
                'avg_response_hours_mtd'     => $avgResponseHours,
                'mttr_hours_mtd'             => $mttrHours,
                'energy_mwh_period'          => round($totalEnergyKwh / 1000, 2),
                'expected_mwh_period'        => round($totalExpectedKwh / 1000, 2),
                'energy_vs_expected_pct'     => $totalExpectedKwh > 0 ? round(($totalEnergyKwh / $totalExpectedKwh) * 100, 1) : null,
                'portfolio_pr'               => $portfolioPr,
                'contractual_availability'   => $portfolioContractAvail,
                'pm_compliance_pct'          => $pmCompliancePct,
                'overdue_pms_count'          => $overduePms->count(),
                'open_alerts_count'          => $openAlerts->count(),
                'estimated_lost_kwh_mtd'     => round($lostKwhPeriod, 2),
                'estimated_lost_lkr_mtd'     => round($lostLkrPeriod, 2),
                'expiring_warranties_90d'    => $expiringWarrantiesCount,
                'active_technician_links'    => OmTechnicianLink::where('is_active', true)->count(),
            ],
            'daily_generation'        => $dailyGeneration,
            'heatmap_dates'           => $heatmapDates,
            'availability_heatmap'    => $availabilityHeatmap,
            'overdue_pms'             => $overduePms,
            'upcoming_pms'            => $upcomingPms,
            'cleaning_summary'        => $cleaningSummary,
            'open_alerts'             => $openAlerts,
            'work_orders_by_severity' => $bySeverity,
            'work_orders_by_status'   => $byStatus,
            'work_orders_ageing'      => $ageing,
            'sla_alerts'              => array_slice(array_merge($slaBreached, $slaAtRisk), 0, 10),
            'plants'                  => $plantSummary,
            'recent_activities'       => $recentActivities,
        ]);
    }
}
