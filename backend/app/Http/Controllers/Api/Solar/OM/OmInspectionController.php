<?php

namespace App\Http\Controllers\Api\Solar\OM;

use App\Http\Controllers\Controller;
use App\Models\OmInspection;
use App\Models\OmInspectionFinding;
use App\Models\OmWorkOrder;
use App\Models\OmWorkOrderActivity;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class OmInspectionController extends Controller
{
    public function index(Request $request)
    {
        $query = OmInspection::with([
            'plant:id,plant_code,name',
            'findings.asset:id,asset_code,name',
            'findings.linkedWorkOrder:id,wo_number,status',
        ]);

        if ($request->filled('om_plant_id')) {
            $query->where('om_plant_id', $request->om_plant_id);
        }
        if ($request->filled('inspection_type')) {
            $query->where('inspection_type', $request->inspection_type);
        }

        $inspections = $query->orderByDesc('inspection_date')->get();

        // Trend series for numeric metrics (e.g. earth resistance / insulation / I-V FF)
        $trends = $inspections->filter(fn ($i) => $i->summary_metric !== null)
            ->reverse()
            ->map(fn ($i) => [
                'date'   => $i->inspection_date?->toDateString(),
                'type'   => $i->inspection_type,
                'plant'  => $i->plant?->plant_code,
                'metric' => $i->summary_metric,
                'unit'   => $i->summary_unit,
            ])->values();

        return response()->json([
            'inspections' => $inspections,
            'trends'      => $trends,
        ]);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'om_plant_id'     => 'required|exists:om_plants,id',
            'inspection_type' => 'required|in:ir_thermography,iv_curve,earth_resistance,insulation_resistance,transformer_oil',
            'inspection_date' => 'required|date',
            'inspector_name'  => 'nullable|string|max:255',
            'irradiance_w_m2' => 'nullable|numeric|min:0',
            'ambient_temp_c'  => 'nullable|numeric',
            'summary_metric'  => 'nullable|numeric',
            'summary_unit'    => 'nullable|string|max:30',
            'overall_result'  => 'nullable|in:pass,warning,fail',
            'notes'           => 'nullable|string',
            'report_file'     => 'nullable|file|max:25600',
        ]);

        $filePath = $request->hasFile('report_file')
            ? $request->file('report_file')->store("solar/om/inspections/{$data['om_plant_id']}", 'public')
            : null;

        $inspection = OmInspection::create([
            'inspection_number' => OmInspection::generateNumber(),
            'om_plant_id'       => $data['om_plant_id'],
            'inspection_type'   => $data['inspection_type'],
            'inspection_date'   => $data['inspection_date'],
            'inspector_name'    => $data['inspector_name'] ?? $request->user()?->name,
            'irradiance_w_m2'   => $data['irradiance_w_m2'] ?? null,
            'ambient_temp_c'    => $data['ambient_temp_c'] ?? null,
            'summary_metric'    => $data['summary_metric'] ?? null,
            'summary_unit'      => $data['summary_unit'] ?? null,
            'overall_result'    => $data['overall_result'] ?? 'pass',
            'report_file_path'  => $filePath,
            'notes'             => $data['notes'] ?? null,
            'created_by'        => $request->user()?->id,
        ]);

        return response()->json($inspection->load(['plant:id,plant_code,name', 'findings']), 201);
    }

    public function addFinding(Request $request, OmInspection $omInspection)
    {
        $data = $request->validate([
            'om_asset_id'    => 'nullable|exists:om_assets,id',
            'finding_type'   => 'required|string|max:40',
            'severity'       => 'required|in:class_1_minor,class_2_major,class_3_critical',
            'location_ref'   => 'nullable|string|max:255',
            'measured_value' => 'nullable|numeric',
            'measured_unit'  => 'nullable|string|max:30',
            'delta_temp_c'   => 'nullable|numeric',
            'description'    => 'nullable|string',
            'photo'          => 'nullable|image|max:10240',
        ]);

        $photoPath = $request->hasFile('photo')
            ? $request->file('photo')->store("solar/om/inspections/{$omInspection->om_plant_id}/findings", 'public')
            : null;

        $finding = OmInspectionFinding::create([
            'om_inspection_id' => $omInspection->id,
            'om_asset_id'      => $data['om_asset_id'] ?? null,
            'finding_type'     => $data['finding_type'],
            'severity'         => $data['severity'],
            'location_ref'     => $data['location_ref'] ?? null,
            'measured_value'   => $data['measured_value'] ?? null,
            'measured_unit'    => $data['measured_unit'] ?? null,
            'delta_temp_c'     => $data['delta_temp_c'] ?? null,
            'description'      => $data['description'] ?? null,
            'photo_path'       => $photoPath,
            'status'           => 'open',
        ]);

        return response()->json($finding->load('asset:id,asset_code,name'), 201);
    }

    public function convertFindingToWorkOrder(Request $request, OmInspectionFinding $finding)
    {
        if ($finding->linked_work_order_id) {
            return response()->json(['message' => 'Finding already linked to a work order.'], 422);
        }

        $inspection = $finding->inspection()->with('plant')->firstOrFail();
        $plant = $inspection->plant;
        $woSev = match ($finding->severity) {
            'class_3_critical' => 'P1',
            'class_2_major'    => 'P2',
            default            => 'P3',
        };
        $sla = $plant->getSlaForSeverity($woSev);
        $user = $request->user();
        $now = now();

        $wo = DB::transaction(function () use ($finding, $inspection, $plant, $woSev, $sla, $user, $now) {
            $desc = "Inspection {$inspection->inspection_number} ({$inspection->inspection_type}) anomaly at {$finding->location_ref}.";
            if ($finding->delta_temp_c !== null) {
                $desc .= " ΔT: {$finding->delta_temp_c}°C.";
            }
            if ($finding->description) {
                $desc .= " {$finding->description}";
            }

            $wo = OmWorkOrder::create([
                'wo_number'             => OmWorkOrder::generateWoNumber(),
                'om_plant_id'           => $plant->id,
                'om_asset_id'           => $finding->om_asset_id,
                'type'                  => 'corrective',
                'severity'              => $woSev,
                'status'                => 'open',
                'title'                 => "Inspection Anomaly: " . ucfirst(str_replace('_', ' ', $finding->finding_type)) . ($finding->location_ref ? " ({$finding->location_ref})" : ''),
                'description'           => $desc,
                'fault_category'        => 'other',
                'requires_loto'         => true,
                'reported_by_user_id'   => $user?->id,
                'reported_by_name'      => $user?->name ?? 'Predictive Inspection',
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
                'note'             => "Converted from {$inspection->inspection_number} finding #{$finding->id}.",
            ]);

            $finding->update(['linked_work_order_id' => $wo->id]);
            return $wo;
        });

        return response()->json($wo, 201);
    }

    public function destroy(OmInspection $omInspection)
    {
        if ($omInspection->report_file_path) {
            Storage::disk('public')->delete($omInspection->report_file_path);
        }
        $omInspection->delete();
        return response()->json(['message' => 'Inspection deleted']);
    }
}
