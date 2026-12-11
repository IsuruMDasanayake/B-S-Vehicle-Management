<?php

namespace App\Http\Controllers\Api\Solar\OM;

use App\Http\Controllers\Controller;
use App\Models\OmAsset;
use App\Models\OmGenerationLog;
use App\Models\OmPlant;
use App\Models\OmTechnicianLink;
use App\Models\OmWorkOrder;
use App\Models\OmWorkOrderActivity;
use App\Models\OmWorkOrderChecklist;
use App\Models\OmWorkOrderPhoto;
use App\Services\Solar\OM\OmKpiService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class OmTechnicianPortalController extends Controller
{
    private function resolveLink(string $token): OmTechnicianLink
    {
        $link = OmTechnicianLink::with(['plants:id,plant_code,name,district,dc_capacity_kwp,status'])
            ->where('token', $token)
            ->first();

        if (!$link || !$link->is_active) {
            abort(404, 'Invalid or inactive O&M technician portal link.');
        }

        $link->update(['last_accessed_at' => now()]);
        return $link;
    }

    /**
     * Load technician profile, assigned plants (with assets), and assigned work orders.
     */
    public function overview(string $token)
    {
        $link = $this->resolveLink($token);
        $plantIds = $link->plants->pluck('id')->toArray();

        $workOrders = OmWorkOrder::with([
            'plant:id,plant_code,name,district,tariff_lkr_per_kwh',
            'asset:id,asset_code,name,asset_type',
            'photos',
            'activities',
            'checklist',
        ])
            ->where('assigned_technician_link_id', $link->id)
            ->orderByRaw("CASE WHEN status IN ('resolved','closed') THEN 1 ELSE 0 END")
            ->orderByRaw("FIELD(severity, 'P1', 'P2', 'P3', 'P4')")
            ->orderByDesc('reported_at')
            ->get();

        $assets = OmAsset::select('id', 'om_plant_id', 'asset_code', 'name', 'asset_type', 'status')
            ->whereIn('om_plant_id', $plantIds)
            ->orderBy('asset_code')
            ->get();

        return response()->json([
            'technician'  => $link,
            'plants'      => $link->plants,
            'assets'      => $assets,
            'work_orders' => $workOrders,
        ]);
    }

    /**
     * Technician check-in (with GPS), status update, LOTO/PPE confirmation, or resolution.
     */
    public function updateWorkOrder(Request $request, string $token, OmWorkOrder $workOrder)
    {
        $link = $this->resolveLink($token);

        if ((int) $workOrder->assigned_technician_link_id !== $link->id) {
            return response()->json(['message' => 'This work order is not assigned to you.'], 403);
        }

        $data = $request->validate([
            'action'              => 'required|in:acknowledge,check_in,on_hold,resolve,note',
            'note'                => 'nullable|string|max:2000',
            'root_cause'          => 'nullable|string',
            'resolution_summary'  => 'nullable|string',
            'loto_confirmed'      => 'nullable|boolean',
            'ppe_confirmed'       => 'nullable|boolean',
            'latitude'            => 'nullable|numeric|between:-90,90',
            'longitude'           => 'nullable|numeric|between:-180,180',
            'client_signoff_name' => 'nullable|string|max:255',
        ]);

        if ($data['action'] === 'resolve' && $workOrder->requires_loto && !($data['loto_confirmed'] ?? $workOrder->loto_confirmed)) {
            return response()->json(['message' => 'Please confirm LOTO safety isolation before resolving.'], 422);
        }

        DB::transaction(function () use ($workOrder, $link, $data) {
            $now = now();
            $from = $workOrder->status;
            $to = $from;

            if (isset($data['ppe_confirmed'])) {
                $workOrder->ppe_confirmed = (bool) $data['ppe_confirmed'];
            }
            if (!empty($data['loto_confirmed']) && !$workOrder->loto_confirmed) {
                $workOrder->loto_confirmed = true;
                $workOrder->loto_confirmed_at = $now;
            }

            switch ($data['action']) {
                case 'acknowledge':
                    $to = 'acknowledged';
                    $workOrder->status = $to;
                    $workOrder->acknowledged_at = $workOrder->acknowledged_at ?: $now;
                    break;
                case 'check_in':
                    $to = 'on_site';
                    $workOrder->status = $to;
                    $workOrder->acknowledged_at = $workOrder->acknowledged_at ?: $now;
                    $workOrder->checked_in_at = $workOrder->checked_in_at ?: $now;
                    if (isset($data['latitude'])) {
                        $workOrder->checkin_lat = $data['latitude'];
                    }
                    if (isset($data['longitude'])) {
                        $workOrder->checkin_lng = $data['longitude'];
                    }
                    if ($workOrder->om_asset_id) {
                        OmAsset::where('id', $workOrder->om_asset_id)->update(['status' => 'under_maintenance']);
                    }
                    break;
                case 'on_hold':
                    $to = 'on_hold';
                    $workOrder->status = $to;
                    $workOrder->on_hold_at = $now;
                    break;
                case 'resolve':
                    $to = 'resolved';
                    $workOrder->status = $to;
                    $workOrder->acknowledged_at = $workOrder->acknowledged_at ?: $now;
                    $workOrder->resolved_at = $now;
                    if (isset($data['root_cause'])) {
                        $workOrder->root_cause = $data['root_cause'];
                    }
                    if (isset($data['resolution_summary'])) {
                        $workOrder->resolution_summary = $data['resolution_summary'];
                    }
                    if (isset($data['latitude'])) {
                        $workOrder->checkout_lat = $data['latitude'];
                    }
                    if (isset($data['longitude'])) {
                        $workOrder->checkout_lng = $data['longitude'];
                    }
                    if (!empty($data['client_signoff_name'])) {
                        $workOrder->client_signoff_name = $data['client_signoff_name'];
                        $workOrder->client_signoff_at = $now;
                    }
                    $workOrder->recalculateImpact();
                    if ($workOrder->om_asset_id) {
                        OmAsset::where('id', $workOrder->om_asset_id)->update(['status' => 'operational']);
                    }
                    break;
                case 'note':
                    break;
            }

            if (!$workOrder->is_excluded_from_sla) {
                if ($workOrder->acknowledged_at && $workOrder->sla_response_due_at) {
                    $workOrder->sla_response_breached = $workOrder->acknowledged_at->gt($workOrder->sla_response_due_at);
                }
                if ($workOrder->resolved_at && $workOrder->sla_resolution_due_at) {
                    $workOrder->sla_resolution_breached = $workOrder->resolved_at->gt($workOrder->sla_resolution_due_at);
                }
            }

            $workOrder->save();

            OmWorkOrderActivity::create([
                'om_work_order_id' => $workOrder->id,
                'actor_name'       => $link->name,
                'actor_type'       => 'technician',
                'actor_id'         => $link->id,
                'action'           => $data['action'] === 'note' ? 'comment' : $data['action'],
                'from_status'      => $from,
                'to_status'        => $to,
                'note'             => $data['note'] ?? "Technician performed action: {$data['action']}.",
                'meta'             => isset($data['latitude']) ? ['lat' => $data['latitude'], 'lng' => $data['longitude']] : null,
            ]);
        });

        return response()->json($workOrder->fresh(['plant', 'asset', 'photos', 'activities']));
    }

    /**
     * Upload before/during/after/safety photos from the field.
     */
    public function uploadPhotos(Request $request, string $token, OmWorkOrder $workOrder)
    {
        $link = $this->resolveLink($token);
        if ((int) $workOrder->assigned_technician_link_id !== $link->id) {
            return response()->json(['message' => 'This work order is not assigned to you.'], 403);
        }

        $request->validate([
            'stage'    => 'required|in:before,during,after,safety',
            'caption'  => 'nullable|string|max:255',
            'photos'   => 'required|array|min:1',
            'photos.*' => 'required|image|max:10240',
        ]);

        $created = [];
        foreach ($request->file('photos') as $file) {
            $path = $file->store("solar/om/work-orders/{$workOrder->id}", 'public');
            $created[] = OmWorkOrderPhoto::create([
                'om_work_order_id' => $workOrder->id,
                'stage'            => $request->stage,
                'file_path'        => $path,
                'caption'          => $request->caption,
                'uploaded_by_name' => $link->name,
            ]);
        }

        OmWorkOrderActivity::create([
            'om_work_order_id' => $workOrder->id,
            'actor_name'       => $link->name,
            'actor_type'       => 'technician',
            'actor_id'         => $link->id,
            'action'           => 'photo_uploaded',
            'note'             => count($created) . " {$request->stage} photo(s) uploaded from field.",
        ]);

        return response()->json($created, 201);
    }

    /**
     * Quick "Report Fault" from the field (creates a Corrective WO on one of the technician's assigned plants).
     */
    public function reportFault(Request $request, string $token)
    {
        $link = $this->resolveLink($token);
        $allowedPlantIds = $link->plants->pluck('id')->toArray();

        $data = $request->validate([
            'om_plant_id'           => 'required|integer',
            'om_asset_id'           => 'nullable|exists:om_assets,id',
            'severity'              => 'required|in:P1,P2,P3,P4',
            'title'                 => 'required|string|max:255',
            'description'           => 'nullable|string',
            'fault_category'        => 'nullable|string|max:50',
            'affected_capacity_kwp' => 'nullable|numeric|min:0',
            'requires_loto'         => 'nullable|boolean',
        ]);

        if (!in_array((int) $data['om_plant_id'], $allowedPlantIds, true)) {
            return response()->json(['message' => 'You are not assigned to this plant.'], 403);
        }

        $plant = OmPlant::findOrFail($data['om_plant_id']);
        $sla = $plant->getSlaForSeverity($data['severity']);
        $now = now();

        $wo = DB::transaction(function () use ($data, $plant, $link, $sla, $now) {
            $wo = OmWorkOrder::create([
                'wo_number'                   => OmWorkOrder::generateWoNumber(),
                'om_plant_id'                 => $plant->id,
                'om_asset_id'                 => $data['om_asset_id'] ?? null,
                'type'                        => 'corrective',
                'severity'                    => $data['severity'],
                'status'                      => 'assigned',
                'title'                       => $data['title'],
                'description'                 => $data['description'] ?? null,
                'fault_category'              => $data['fault_category'] ?? null,
                'affected_capacity_kwp'       => $data['affected_capacity_kwp'] ?? 0,
                'requires_loto'               => (bool) ($data['requires_loto'] ?? in_array($data['severity'], ['P1', 'P2'], true)),
                'assigned_technician_link_id' => $link->id,
                'reported_by_name'            => $link->name . ' (Field)',
                'reported_at'                 => $now,
                'acknowledged_at'             => $now,
                'assigned_at'                 => $now,
                'sla_response_hours'          => $sla['response_hours'],
                'sla_resolution_hours'        => $sla['resolution_hours'],
                'sla_response_due_at'         => $now->copy()->addHours($sla['response_hours']),
                'sla_resolution_due_at'       => $now->copy()->addHours($sla['resolution_hours']),
            ]);

            if ($wo->om_asset_id && in_array($wo->severity, ['P1', 'P2'], true)) {
                OmAsset::where('id', $wo->om_asset_id)->update(['status' => 'faulty']);
            }

            OmWorkOrderActivity::create([
                'om_work_order_id' => $wo->id,
                'actor_name'       => $link->name,
                'actor_type'       => 'technician',
                'actor_id'         => $link->id,
                'action'           => 'created',
                'to_status'        => 'assigned',
                'note'             => 'Fault reported from field technician portal.',
            ]);

            return $wo;
        });

        return response()->json($wo->load(['plant', 'asset', 'photos', 'activities', 'checklist']), 201);
    }

    /**
     * Technician executes a PM checklist item (Pass/Fail/NA + measured value) from the field.
     */
    public function updateChecklistItem(Request $request, string $token, OmWorkOrderChecklist $item)
    {
        $link = $this->resolveLink($token);
        $wo = $item->workOrder;
        if (!$wo || (int) $wo->assigned_technician_link_id !== $link->id) {
            return response()->json(['message' => 'Unauthorized checklist item.'], 403);
        }

        $data = $request->validate([
            'result'         => 'required|in:pending,pass,fail,na',
            'measured_value' => 'nullable|numeric',
            'remarks'        => 'nullable|string|max:1000',
        ]);

        $outOfRange = false;
        if ($item->input_type === 'numeric' && isset($data['measured_value']) && $data['measured_value'] !== null) {
            $val = (float) $data['measured_value'];
            if (($item->min_value !== null && $val < $item->min_value) || ($item->max_value !== null && $val > $item->max_value)) {
                $outOfRange = true;
                $data['result'] = 'fail';
            } elseif ($data['result'] === 'pending') {
                $data['result'] = 'pass';
            }
        }

        $item->update([
            'result'          => $data['result'],
            'measured_value'  => $data['measured_value'] ?? $item->measured_value,
            'is_out_of_range' => $outOfRange,
            'remarks'         => $data['remarks'] ?? $item->remarks,
            'checked_by_name' => $link->name,
            'checked_at'      => now(),
        ]);

        return response()->json($item->fresh());
    }

    /**
     * Field daily generation entry from the technician mobile portal.
     */
    public function submitGeneration(Request $request, string $token, OmKpiService $kpiService)
    {
        $link = $this->resolveLink($token);
        $allowedPlantIds = $link->plants->pluck('id')->toArray();

        $data = $request->validate([
            'om_plant_id'           => 'required|integer',
            'log_date'              => 'required|date',
            'exported_kwh'          => 'required|numeric|min:0',
            'poa_irradiance_kwh_m2' => 'nullable|numeric|min:0|max:15',
            'grid_outage_hours'     => 'nullable|numeric|min:0|max:24',
            'plant_downtime_hours'  => 'nullable|numeric|min:0|max:24',
            'notes'                 => 'nullable|string',
        ]);

        if (!in_array((int) $data['om_plant_id'], $allowedPlantIds, true)) {
            return response()->json(['message' => 'You are not assigned to this plant.'], 403);
        }

        $plant = OmPlant::findOrFail($data['om_plant_id']);
        $computed = $kpiService->computeGenerationKpis($plant, $data);

        $log = OmGenerationLog::updateOrCreate(
            ['om_plant_id' => $plant->id, 'log_date' => $data['log_date']],
            array_merge($computed, [
                'irradiance_source' => !empty($data['poa_irradiance_kwh_m2']) ? 'pyranometer' : 'manual',
                'notes'             => $data['notes'] ?? null,
                'logged_by_name'    => $link->name . ' (Field)',
            ])
        );

        $kpiService->evaluateUnderperformanceAlerts($plant, $log);

        return response()->json($log, 201);
    }
}
