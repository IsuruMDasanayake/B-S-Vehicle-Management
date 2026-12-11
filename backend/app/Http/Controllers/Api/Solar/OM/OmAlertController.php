<?php

namespace App\Http\Controllers\Api\Solar\OM;

use App\Http\Controllers\Controller;
use App\Models\OmAlert;
use App\Models\OmWorkOrder;
use App\Models\OmWorkOrderActivity;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class OmAlertController extends Controller
{
    public function index(Request $request)
    {
        $query = OmAlert::with(['plant:id,plant_code,name', 'linkedWorkOrder:id,wo_number,status']);

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }
        if ($request->filled('om_plant_id')) {
            $query->where('om_plant_id', $request->om_plant_id);
        }

        return response()->json($query->orderByDesc('alert_date')->orderByDesc('id')->limit(100)->get());
    }

    public function updateStatus(Request $request, OmAlert $omAlert)
    {
        $data = $request->validate([
            'status' => 'required|in:open,acknowledged,resolved,dismissed',
        ]);
        $omAlert->update(['status' => $data['status']]);
        return response()->json($omAlert);
    }

    /**
     * 1-click convert an underperformance alert into a Corrective Work Order.
     */
    public function convertToWorkOrder(Request $request, OmAlert $omAlert)
    {
        if ($omAlert->linked_work_order_id) {
            return response()->json(['message' => 'Alert is already linked to a work order.'], 422);
        }

        $plant = $omAlert->plant;
        $severity = $omAlert->severity === 'critical' ? 'P1' : 'P2';
        $sla = $plant->getSlaForSeverity($severity);
        $user = $request->user();
        $now = now();

        $wo = DB::transaction(function () use ($omAlert, $plant, $severity, $sla, $user, $now) {
            $wo = OmWorkOrder::create([
                'wo_number'             => OmWorkOrder::generateWoNumber(),
                'om_plant_id'           => $plant->id,
                'type'                  => 'corrective',
                'severity'              => $severity,
                'status'                => 'open',
                'title'                 => $omAlert->title,
                'description'           => $omAlert->message,
                'fault_category'        => 'other',
                'affected_capacity_kwp' => $omAlert->alert_type === 'zero_generation' ? $plant->dc_capacity_kwp : 0,
                'requires_loto'         => true,
                'reported_by_user_id'   => $user?->id,
                'reported_by_name'      => $user?->name ?? 'Alert Engine',
                'reported_at'           => $now,
                'sla_response_hours'    => $sla['response_hours'],
                'sla_resolution_hours'  => $sla['resolution_hours'],
                'sla_response_due_at'   => $now->copy()->addHours($sla['response_hours']),
                'sla_resolution_due_at' => $now->copy()->addHours($sla['resolution_hours']),
            ]);

            OmWorkOrderActivity::create([
                'om_work_order_id' => $wo->id,
                'actor_name'       => $user?->name ?? 'System',
                'actor_type'       => 'user',
                'actor_id'         => $user?->id,
                'action'           => 'created',
                'to_status'        => 'open',
                'note'             => "Converted from underperformance alert #{$omAlert->id} ({$omAlert->alert_type}).",
            ]);

            $omAlert->update([
                'status'               => 'acknowledged',
                'linked_work_order_id' => $wo->id,
            ]);

            return $wo;
        });

        return response()->json($wo->load('plant:id,plant_code,name'), 201);
    }
}
