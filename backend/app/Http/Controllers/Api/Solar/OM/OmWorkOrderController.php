<?php

namespace App\Http\Controllers\Api\Solar\OM;

use App\Http\Controllers\Controller;
use App\Models\OmAsset;
use App\Models\OmPlant;
use App\Models\OmWorkOrder;
use App\Models\OmWorkOrderActivity;
use App\Models\OmWorkOrderChecklist;
use App\Models\OmWorkOrderPhoto;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class OmWorkOrderController extends Controller
{
    public function index(Request $request)
    {
        $query = OmWorkOrder::with([
            'plant:id,name,plant_code,tariff_lkr_per_kwh',
            'asset:id,asset_code,name,asset_type',
            'assignedTechnicianLink:id,name,assignee_type,company_name',
            'assignedUser:id,name,email',
        ])->withCount('photos');

        if ($request->filled('om_plant_id')) {
            $query->where('om_plant_id', $request->om_plant_id);
        }
        if ($request->filled('status')) {
            if ($request->status === 'active') {
                $query->whereNotIn('status', ['resolved', 'closed']);
            } else {
                $query->where('status', $request->status);
            }
        }
        if ($request->filled('severity')) {
            $query->where('severity', $request->severity);
        }
        if ($request->filled('type')) {
            $query->where('type', $request->type);
        }
        if ($request->filled('search')) {
            $s = $request->search;
            $query->where(function ($q) use ($s) {
                $q->where('wo_number', 'like', "%{$s}%")
                  ->orWhere('title', 'like', "%{$s}%")
                  ->orWhere('description', 'like', "%{$s}%")
                  ->orWhere('fault_category', 'like', "%{$s}%");
            });
        }

        $workOrders = $query->orderByRaw("CASE WHEN status IN ('resolved','closed') THEN 1 ELSE 0 END")
            ->orderByRaw("FIELD(severity, 'P1', 'P2', 'P3', 'P4')")
            ->orderByDesc('reported_at')
            ->get();

        return response()->json($workOrders);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'om_plant_id'                 => 'required|exists:om_plants,id',
            'om_asset_id'                 => 'nullable|exists:om_assets,id',
            'type'                        => 'nullable|in:corrective,preventive,cleaning,inspection,vegetation_civil',
            'severity'                    => 'required|in:P1,P2,P3,P4',
            'title'                       => 'required|string|max:255',
            'description'                 => 'nullable|string',
            'fault_category'              => 'nullable|string|max:50',
            'affected_capacity_kwp'       => 'nullable|numeric|min:0',
            'is_grid_outage'              => 'nullable|boolean',
            'is_excluded_from_sla'        => 'nullable|boolean',
            'requires_loto'               => 'nullable|boolean',
            'assigned_technician_link_id' => 'nullable|exists:om_technician_links,id',
            'assigned_user_id'            => 'nullable|exists:users,id',
            'reported_at'                 => 'nullable|date',
        ]);

        $plant = OmPlant::findOrFail($data['om_plant_id']);
        $sla = $plant->getSlaForSeverity($data['severity']);
        $reportedAt = isset($data['reported_at']) ? \Carbon\Carbon::parse($data['reported_at']) : now();

        $wo = DB::transaction(function () use ($data, $plant, $sla, $reportedAt, $request) {
            $user = $request->user();
            $initialStatus = !empty($data['assigned_technician_link_id']) ? 'assigned' : 'open';

            $wo = OmWorkOrder::create([
                'wo_number'                   => OmWorkOrder::generateWoNumber(),
                'om_plant_id'                 => $plant->id,
                'om_asset_id'                 => $data['om_asset_id'] ?? null,
                'type'                        => $data['type'] ?? 'corrective',
                'severity'                    => $data['severity'],
                'status'                      => $initialStatus,
                'title'                       => $data['title'],
                'description'                 => $data['description'] ?? null,
                'fault_category'              => $data['fault_category'] ?? null,
                'affected_capacity_kwp'       => $data['affected_capacity_kwp'] ?? 0,
                'is_grid_outage'              => (bool) ($data['is_grid_outage'] ?? false),
                'is_excluded_from_sla'        => (bool) ($data['is_excluded_from_sla'] ?? ($data['is_grid_outage'] ?? false)),
                'requires_loto'               => (bool) ($data['requires_loto'] ?? in_array($data['severity'], ['P1', 'P2'], true)),
                'assigned_technician_link_id' => $data['assigned_technician_link_id'] ?? null,
                'assigned_user_id'            => $data['assigned_user_id'] ?? null,
                'reported_by_user_id'         => $user?->id,
                'reported_by_name'            => $user?->name ?? 'O&M Admin',
                'reported_at'                 => $reportedAt,
                'acknowledged_at'             => $initialStatus === 'assigned' ? now() : null,
                'assigned_at'                 => $initialStatus === 'assigned' ? now() : null,
                'sla_response_hours'          => $sla['response_hours'],
                'sla_resolution_hours'        => $sla['resolution_hours'],
                'sla_response_due_at'         => $reportedAt->copy()->addHours($sla['response_hours']),
                'sla_resolution_due_at'       => $reportedAt->copy()->addHours($sla['resolution_hours']),
            ]);

            if ($wo->om_asset_id && in_array($wo->severity, ['P1', 'P2'], true)) {
                OmAsset::where('id', $wo->om_asset_id)->update(['status' => 'faulty']);
            }

            OmWorkOrderActivity::create([
                'om_work_order_id' => $wo->id,
                'actor_name'       => $user?->name ?? 'System',
                'actor_type'       => 'user',
                'actor_id'         => $user?->id,
                'action'           => 'created',
                'to_status'        => $initialStatus,
                'note'             => "Work order created ({$wo->severity}) with Response SLA {$sla['response_hours']}h / Resolution SLA {$sla['resolution_hours']}h.",
            ]);

            return $wo;
        });

        return response()->json($wo->load(['plant', 'asset', 'assignedTechnicianLink', 'activities', 'photos']), 201);
    }

    public function show(OmWorkOrder $omWorkOrder)
    {
        $omWorkOrder->load([
            'plant',
            'asset',
            'assignedTechnicianLink',
            'assignedUser:id,name,email',
            'reportedByUser:id,name,email',
            'activities',
            'photos',
            'checklist.linkedCorrectiveWorkOrder:id,wo_number,status',
            'spareMovements.sparePart:id,part_code,name,unit',
        ]);

        // Live impact preview for open WOs
        if (!in_array($omWorkOrder->status, ['resolved', 'closed'], true)) {
            $omWorkOrder->recalculateImpact($omWorkOrder->plant);
        }

        return response()->json($omWorkOrder);
    }

    public function update(Request $request, OmWorkOrder $omWorkOrder)
    {
        $data = $request->validate([
            'om_asset_id'                 => 'nullable|exists:om_assets,id',
            'severity'                    => 'sometimes|in:P1,P2,P3,P4',
            'title'                       => 'sometimes|required|string|max:255',
            'description'                 => 'nullable|string',
            'fault_category'              => 'nullable|string|max:50',
            'root_cause'                  => 'nullable|string',
            'resolution_summary'          => 'nullable|string',
            'affected_capacity_kwp'       => 'nullable|numeric|min:0',
            'is_grid_outage'              => 'nullable|boolean',
            'is_excluded_from_sla'        => 'nullable|boolean',
            'requires_loto'               => 'nullable|boolean',
            'loto_confirmed'              => 'nullable|boolean',
            'ppe_confirmed'               => 'nullable|boolean',
            'assigned_technician_link_id' => 'nullable|exists:om_technician_links,id',
            'assigned_user_id'            => 'nullable|exists:users,id',
            'client_signoff_name'         => 'nullable|string|max:255',
        ]);

        if (isset($data['loto_confirmed']) && $data['loto_confirmed'] && !$omWorkOrder->loto_confirmed) {
            $data['loto_confirmed_at'] = now();
        }
        if (!empty($data['client_signoff_name']) && !$omWorkOrder->client_signoff_at) {
            $data['client_signoff_at'] = now();
        }

        $omWorkOrder->update($data);

        if (in_array($omWorkOrder->status, ['resolved', 'closed'], true)) {
            $omWorkOrder->recalculateImpact();
            $omWorkOrder->save();
        }

        return response()->json($omWorkOrder->fresh(['plant', 'asset', 'assignedTechnicianLink', 'activities', 'photos']));
    }

    /**
     * Transition work order status through the CM lifecycle with SLA, LOTO/PPE, and timeline logging.
     */
    public function transitionStatus(Request $request, OmWorkOrder $omWorkOrder)
    {
        $data = $request->validate([
            'status'              => 'required|in:open,acknowledged,assigned,on_site,on_hold,resolved,closed',
            'note'                => 'nullable|string',
            'root_cause'          => 'nullable|string',
            'resolution_summary'  => 'nullable|string',
            'loto_confirmed'      => 'nullable|boolean',
            'ppe_confirmed'       => 'nullable|boolean',
            'client_signoff_name' => 'nullable|string|max:255',
            'assigned_technician_link_id' => 'nullable|exists:om_technician_links,id',
        ]);

        $from = $omWorkOrder->status;
        $to = $data['status'];

        if ($from === $to) {
            return response()->json(['message' => 'Work order is already in this status.'], 422);
        }

        $allowed = OmWorkOrder::VALID_TRANSITIONS[$from] ?? [];
        if (!in_array($to, $allowed, true)) {
            return response()->json([
                'message' => "Cannot transition from '{$from}' to '{$to}'.",
            ], 422);
        }

        // Enforce LOTO safety confirmation before resolving electrical work if required
        $lotoConfirmed = isset($data['loto_confirmed']) ? (bool) $data['loto_confirmed'] : $omWorkOrder->loto_confirmed;
        if ($to === 'resolved' && $omWorkOrder->requires_loto && !$lotoConfirmed) {
            return response()->json([
                'message' => 'LOTO (Lockout/Tagout) safety confirmation is required before resolving this work order.',
            ], 422);
        }

        $user = $request->user();

        DB::transaction(function () use ($omWorkOrder, $data, $from, $to, $user, $lotoConfirmed) {
            $now = now();
            $omWorkOrder->status = $to;

            if (isset($data['assigned_technician_link_id'])) {
                $omWorkOrder->assigned_technician_link_id = $data['assigned_technician_link_id'];
            }
            if (isset($data['root_cause'])) {
                $omWorkOrder->root_cause = $data['root_cause'];
            }
            if (isset($data['resolution_summary'])) {
                $omWorkOrder->resolution_summary = $data['resolution_summary'];
            }
            if (isset($data['ppe_confirmed'])) {
                $omWorkOrder->ppe_confirmed = (bool) $data['ppe_confirmed'];
            }
            if ($lotoConfirmed && !$omWorkOrder->loto_confirmed) {
                $omWorkOrder->loto_confirmed = true;
                $omWorkOrder->loto_confirmed_at = $now;
            }
            if (!empty($data['client_signoff_name'])) {
                $omWorkOrder->client_signoff_name = $data['client_signoff_name'];
                $omWorkOrder->client_signoff_at = $now;
            }

            // Capture lifecycle timestamps & SLA breach flags
            if ($to === 'acknowledged' && !$omWorkOrder->acknowledged_at) {
                $omWorkOrder->acknowledged_at = $now;
            }
            if ($to === 'assigned') {
                if (!$omWorkOrder->acknowledged_at) {
                    $omWorkOrder->acknowledged_at = $now;
                }
                $omWorkOrder->assigned_at = $now;
            }
            if ($to === 'on_site') {
                if (!$omWorkOrder->acknowledged_at) {
                    $omWorkOrder->acknowledged_at = $now;
                }
                if (!$omWorkOrder->checked_in_at) {
                    $omWorkOrder->checked_in_at = $now;
                }
                if ($omWorkOrder->om_asset_id) {
                    OmAsset::where('id', $omWorkOrder->om_asset_id)->update(['status' => 'under_maintenance']);
                }
            }
            if ($to === 'on_hold') {
                $omWorkOrder->on_hold_at = $now;
            }
            if ($to === 'resolved') {
                if (!$omWorkOrder->acknowledged_at) {
                    $omWorkOrder->acknowledged_at = $now;
                }
                $omWorkOrder->resolved_at = $now;
                $omWorkOrder->recalculateImpact();
                if ($omWorkOrder->om_asset_id) {
                    OmAsset::where('id', $omWorkOrder->om_asset_id)->update(['status' => 'operational']);
                }
            }
            if ($to === 'closed') {
                if (!$omWorkOrder->resolved_at) {
                    $omWorkOrder->resolved_at = $now;
                }
                $omWorkOrder->closed_at = $now;
                $omWorkOrder->recalculateImpact();
            }

            // Evaluate SLA breaches
            if (!$omWorkOrder->is_excluded_from_sla) {
                if ($omWorkOrder->acknowledged_at && $omWorkOrder->sla_response_due_at) {
                    $omWorkOrder->sla_response_breached = $omWorkOrder->acknowledged_at->gt($omWorkOrder->sla_response_due_at);
                }
                if ($omWorkOrder->resolved_at && $omWorkOrder->sla_resolution_due_at) {
                    $omWorkOrder->sla_resolution_breached = $omWorkOrder->resolved_at->gt($omWorkOrder->sla_resolution_due_at);
                }
            }

            $omWorkOrder->save();

            OmWorkOrderActivity::create([
                'om_work_order_id' => $omWorkOrder->id,
                'actor_name'       => $user?->name ?? 'O&M Admin',
                'actor_type'       => 'user',
                'actor_id'         => $user?->id,
                'action'           => 'status_changed',
                'from_status'      => $from,
                'to_status'        => $to,
                'note'             => $data['note'] ?? "Status changed from {$from} to {$to}.",
            ]);
        });

        return response()->json($omWorkOrder->fresh(['plant', 'asset', 'assignedTechnicianLink', 'activities', 'photos']));
    }

    public function addActivity(Request $request, OmWorkOrder $omWorkOrder)
    {
        $data = $request->validate([
            'note' => 'required|string|max:2000',
        ]);

        $user = $request->user();
        $activity = OmWorkOrderActivity::create([
            'om_work_order_id' => $omWorkOrder->id,
            'actor_name'       => $user?->name ?? 'O&M Admin',
            'actor_type'       => 'user',
            'actor_id'         => $user?->id,
            'action'           => 'comment',
            'note'             => $data['note'],
        ]);

        return response()->json($activity, 201);
    }

    public function uploadPhotos(Request $request, OmWorkOrder $omWorkOrder)
    {
        $request->validate([
            'stage'    => 'required|in:before,during,after,safety',
            'caption'  => 'nullable|string|max:255',
            'photos'   => 'required|array|min:1',
            'photos.*' => 'required|image|max:10240',
        ]);

        $user = $request->user();
        $created = [];

        foreach ($request->file('photos') as $file) {
            $path = $file->store("solar/om/work-orders/{$omWorkOrder->id}", 'public');
            $created[] = OmWorkOrderPhoto::create([
                'om_work_order_id' => $omWorkOrder->id,
                'stage'            => $request->stage,
                'file_path'        => $path,
                'caption'          => $request->caption,
                'uploaded_by_name' => $user?->name ?? 'O&M Admin',
            ]);
        }

        OmWorkOrderActivity::create([
            'om_work_order_id' => $omWorkOrder->id,
            'actor_name'       => $user?->name ?? 'O&M Admin',
            'actor_type'       => 'user',
            'actor_id'         => $user?->id,
            'action'           => 'photo_uploaded',
            'note'             => count($created) . " {$request->stage} photo(s) uploaded.",
        ]);

        return response()->json($created, 201);
    }

    public function deletePhoto(OmWorkOrderPhoto $photo)
    {
        if ($photo->file_path) {
            Storage::disk('public')->delete($photo->file_path);
        }
        $photo->delete();
        return response()->json(['message' => 'Photo deleted']);
    }

    public function updateChecklistItem(Request $request, OmWorkOrderChecklist $item)
    {
        $data = $request->validate([
            'result'         => 'required|in:pending,pass,fail,na',
            'measured_value' => 'nullable|numeric',
            'remarks'        => 'nullable|string|max:1000',
            'photo'          => 'nullable|image|max:10240',
        ]);

        $outOfRange = false;
        if ($item->input_type === 'numeric' && isset($data['measured_value']) && $data['measured_value'] !== null) {
            $val = (float) $data['measured_value'];
            if (($item->min_value !== null && $val < $item->min_value) || ($item->max_value !== null && $val > $item->max_value)) {
                $outOfRange = true;
                if ($data['result'] === 'pending' || $data['result'] === 'pass') {
                    $data['result'] = 'fail';
                }
            } elseif ($data['result'] === 'pending') {
                $data['result'] = 'pass';
            }
        }

        $photoPath = $item->photo_path;
        if ($request->hasFile('photo')) {
            if ($photoPath) {
                Storage::disk('public')->delete($photoPath);
            }
            $photoPath = $request->file('photo')->store("solar/om/work-orders/{$item->om_work_order_id}/checklist", 'public');
        }

        $user = $request->user();
        $item->update([
            'result'          => $data['result'],
            'measured_value'  => $data['measured_value'] ?? $item->measured_value,
            'is_out_of_range' => $outOfRange,
            'remarks'         => $data['remarks'] ?? $item->remarks,
            'photo_path'      => $photoPath,
            'checked_by_name' => $user?->name ?? 'O&M Engineer',
            'checked_at'      => now(),
        ]);

        return response()->json($item->fresh('linkedCorrectiveWorkOrder:id,wo_number,status'));
    }

    /**
     * 1-click create a linked Corrective Work Order from a failed PM checklist item.
     */
    public function createCorrectiveFromChecklistItem(Request $request, OmWorkOrderChecklist $item)
    {
        if ($item->linked_corrective_wo_id) {
            return response()->json(['message' => 'A corrective work order is already linked to this item.'], 422);
        }

        $parentWo = $item->workOrder()->with('plant')->firstOrFail();
        $plant = $parentWo->plant;
        $sla = $plant->getSlaForSeverity('P2');
        $user = $request->user();
        $now = now();

        $wo = DB::transaction(function () use ($item, $parentWo, $plant, $sla, $user, $now) {
            $desc = "Failed PM checklist item from {$parentWo->wo_number}: {$item->title}.";
            if ($item->measured_value !== null) {
                $desc .= " Measured: {$item->measured_value} {$item->unit} (Range: {$item->min_value} - {$item->max_value}).";
            }
            if ($item->remarks) {
                $desc .= " Remarks: {$item->remarks}";
            }

            $wo = OmWorkOrder::create([
                'wo_number'                   => OmWorkOrder::generateWoNumber(),
                'om_plant_id'                 => $plant->id,
                'om_asset_id'                 => $parentWo->om_asset_id,
                'type'                        => 'corrective',
                'severity'                    => 'P2',
                'status'                      => 'open',
                'title'                       => "PM Finding: {$item->title}",
                'description'                 => $desc,
                'fault_category'              => $parentWo->fault_category ?? 'other',
                'requires_loto'               => true,
                'assigned_technician_link_id' => $parentWo->assigned_technician_link_id,
                'reported_by_user_id'         => $user?->id,
                'reported_by_name'            => $user?->name ?? 'PM Inspection',
                'reported_at'                 => $now,
                'sla_response_hours'          => $sla['response_hours'],
                'sla_resolution_hours'        => $sla['resolution_hours'],
                'sla_response_due_at'         => $now->copy()->addHours($sla['response_hours']),
                'sla_resolution_due_at'       => $now->copy()->addHours($sla['resolution_hours']),
            ]);

            OmWorkOrderActivity::create([
                'om_work_order_id' => $wo->id,
                'actor_name'       => $user?->name ?? 'System',
                'actor_type'       => 'user',
                'actor_id'         => $user?->id,
                'action'           => 'created',
                'to_status'        => 'open',
                'note'             => "Auto-created from failed checklist item on {$parentWo->wo_number}.",
            ]);

            $item->update(['linked_corrective_wo_id' => $wo->id]);
            return $wo;
        });

        return response()->json($wo, 201);
    }

    public function destroy(OmWorkOrder $omWorkOrder)
    {
        foreach ($omWorkOrder->photos as $photo) {
            if ($photo->file_path) {
                Storage::disk('public')->delete($photo->file_path);
            }
        }
        $omWorkOrder->delete();
        return response()->json(['message' => 'Work order deleted']);
    }
}
