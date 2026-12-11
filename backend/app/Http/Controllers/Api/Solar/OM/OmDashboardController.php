<?php

namespace App\Http\Controllers\Api\Solar\OM;

use App\Http\Controllers\Controller;
use App\Models\OmAsset;
use App\Models\OmPlant;
use App\Models\OmTechnicianLink;
use App\Models\OmWorkOrder;
use App\Models\OmWorkOrderActivity;
use Illuminate\Http\Request;

class OmDashboardController extends Controller
{
    public function stats(Request $request)
    {
        $plantId = $request->query('plant_id');
        $ownership = $request->query('ownership_type');

        $plantsQuery = OmPlant::query();
        if ($plantId) {
            $plantsQuery->where('id', $plantId);
        }
        if ($ownership) {
            $plantsQuery->where('ownership_type', $ownership);
        }

        $plants = $plantsQuery->withCount([
            'assets',
            'workOrders as open_work_orders_count' => function ($q) {
                $q->whereNotIn('status', ['resolved', 'closed']);
            },
            'workOrders as critical_work_orders_count' => function ($q) {
                $q->whereNotIn('status', ['resolved', 'closed'])->where('severity', 'P1');
            },
        ])->get();

        $plantIds = $plants->pluck('id');

        $openWos = OmWorkOrder::with(['plant:id,name,plant_code', 'asset:id,name,asset_code,asset_type', 'assignedTechnicianLink:id,name,assignee_type'])
            ->whereIn('om_plant_id', $plantIds)
            ->whereNotIn('status', ['resolved', 'closed'])
            ->orderByRaw("FIELD(severity, 'P1', 'P2', 'P3', 'P4')")
            ->orderBy('sla_resolution_due_at')
            ->get();

        $allWosMonth = OmWorkOrder::whereIn('om_plant_id', $plantIds)
            ->where('reported_at', '>=', now()->startOfMonth())
            ->get();

        $slaBreached = [];
        $slaAtRisk = [];
        $ageing = ['0_24h' => 0, '1_3d' => 0, '3_7d' => 0, 'over_7d' => 0];
        $bySeverity = ['P1' => 0, 'P2' => 0, 'P3' => 0, 'P4' => 0];
        $byStatus = [
            'open' => 0, 'acknowledged' => 0, 'assigned' => 0,
            'on_site' => 0, 'on_hold' => 0,
        ];

        foreach ($openWos as $wo) {
            if (isset($bySeverity[$wo->severity])) {
                $bySeverity[$wo->severity]++;
            }
            if (isset($byStatus[$wo->status])) {
                $byStatus[$wo->status]++;
            }

            $hoursOpen = $wo->reported_at ? $wo->reported_at->diffInHours(now()) : 0;
            if ($hoursOpen <= 24) {
                $ageing['0_24h']++;
            } elseif ($hoursOpen <= 72) {
                $ageing['1_3d']++;
            } elseif ($hoursOpen <= 168) {
                $ageing['3_7d']++;
            } else {
                $ageing['over_7d']++;
            }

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

        // Response Time & MTTR (MTD resolved/acknowledged WOs)
        $ackMinutes = $allWosMonth->map(fn ($w) => $w->response_time_minutes)->filter(fn ($v) => $v !== null);
        $resMinutes = $allWosMonth->map(fn ($w) => $w->resolution_time_minutes)->filter(fn ($v) => $v !== null);

        $avgResponseHours = $ackMinutes->count() > 0 ? round($ackMinutes->avg() / 60, 1) : 0;
        $mttrHours = $resMinutes->count() > 0 ? round($resMinutes->avg() / 60, 1) : 0;

        // Lost Energy & Revenue (MTD)
        $lostKwhMtd = 0;
        $lostLkrMtd = 0;
        foreach ($allWosMonth as $wo) {
            if (in_array($wo->status, ['resolved', 'closed'])) {
                $lostKwhMtd += (float) $wo->estimated_lost_kwh;
                $lostLkrMtd += (float) $wo->estimated_lost_lkr;
            } else {
                $plant = $plants->firstWhere('id', $wo->om_plant_id);
                $clone = clone $wo;
                $clone->recalculateImpact($plant);
                $lostKwhMtd += (float) $clone->estimated_lost_kwh;
                $lostLkrMtd += (float) $clone->estimated_lost_lkr;
            }
        }

        // Map & plant table data
        $plantSummary = $plants->map(function (OmPlant $p) use ($openWos) {
            $plantOpen = $openWos->where('om_plant_id', $p->id);
            $hasCritical = $plantOpen->where('severity', 'P1')->count() > 0;
            $hasHigh = $plantOpen->where('severity', 'P2')->count() > 0;
            $affectedKwp = (float) $plantOpen->sum('affected_capacity_kwp');

            $health = 'normal';
            if ($p->status !== 'in_om') {
                $health = 'inactive';
            } elseif ($hasCritical) {
                $health = 'critical';
            } elseif ($hasHigh || $plantOpen->count() >= 3) {
                $health = 'warning';
            }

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
                'affected_capacity_kwp'   => round($affectedKwp, 2),
            ];
        })->sortByDesc('critical_count')->sortByDesc('open_work_orders_count')->values();

        // Recent live activity feed
        $recentActivities = OmWorkOrderActivity::with(['workOrder:id,wo_number,title,severity,om_plant_id', 'workOrder.plant:id,name,plant_code'])
            ->whereHas('workOrder', function ($q) use ($plantIds) {
                $q->whereIn('om_plant_id', $plantIds);
            })
            ->orderByDesc('created_at')
            ->limit(15)
            ->get();

        // Warranty expiring in 90 days
        $expiringWarrantiesCount = OmAsset::whereIn('om_plant_id', $plantIds)
            ->whereNotNull('warranty_end_date')
            ->whereBetween('warranty_end_date', [now()->toDateString(), now()->addDays(90)->toDateString()])
            ->count();

        $faultyAssetsCount = OmAsset::whereIn('om_plant_id', $plantIds)
            ->whereIn('status', ['faulty', 'degraded'])
            ->count();

        $activeTechLinksCount = OmTechnicianLink::where('is_active', true)->count();

        return response()->json([
            'kpis' => [
                'total_plants'             => $plants->count(),
                'active_plants'            => $plants->where('status', 'in_om')->count(),
                'in_house_plants'          => $plants->where('ownership_type', 'in_house')->count(),
                'third_party_plants'       => $plants->where('ownership_type', 'third_party')->count(),
                'total_dc_kwp'             => round((float) $plants->sum('dc_capacity_kwp'), 2),
                'total_ac_kw'              => round((float) $plants->sum('ac_capacity_kw'), 2),
                'total_assets'             => (int) $plants->sum('assets_count'),
                'faulty_assets'            => $faultyAssetsCount,
                'open_work_orders'         => $openWos->count(),
                'p1_open'                  => $bySeverity['P1'],
                'p2_open'                  => $bySeverity['P2'],
                'sla_breached_count'       => count($slaBreached),
                'sla_at_risk_count'        => count($slaAtRisk),
                'avg_response_hours_mtd'   => $avgResponseHours,
                'mttr_hours_mtd'           => $mttrHours,
                'estimated_lost_kwh_mtd'   => round($lostKwhMtd, 2),
                'estimated_lost_lkr_mtd'   => round($lostLkrMtd, 2),
                'expiring_warranties_90d'  => $expiringWarrantiesCount,
                'active_technician_links'  => $activeTechLinksCount,
            ],
            'work_orders_by_severity' => $bySeverity,
            'work_orders_by_status'   => $byStatus,
            'work_orders_ageing'      => $ageing,
            'sla_alerts'              => array_slice(array_merge($slaBreached, $slaAtRisk), 0, 10),
            'plants'                  => $plantSummary,
            'recent_activities'       => $recentActivities,
        ]);
    }
}
