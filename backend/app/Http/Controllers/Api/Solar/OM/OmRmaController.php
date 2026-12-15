<?php

namespace App\Http\Controllers\Api\Solar\OM;

use App\Http\Controllers\Controller;
use App\Models\OmAsset;
use App\Models\OmRmaCase;
use Illuminate\Http\Request;

class OmRmaController extends Controller
{
    public function index(Request $request)
    {
        $plantId = $request->query('om_plant_id');

        $rmaQuery = OmRmaCase::with([
            'plant:id,plant_code,name',
            'asset:id,asset_code,name,make,model,serial_number',
            'workOrder:id,wo_number,title,status',
        ]);
        if ($plantId) {
            $rmaQuery->where('om_plant_id', $plantId);
        }
        $rmas = $rmaQuery->orderByDesc('created_at')->get();

        // Warranty register: assets with warranty dates
        $warrantyQuery = OmAsset::with('plant:id,plant_code,name')
            ->whereNotNull('warranty_end_date');
        if ($plantId) {
            $warrantyQuery->where('om_plant_id', $plantId);
        }
        $warranties = $warrantyQuery->orderBy('warranty_end_date')->get()->map(function (OmAsset $a) {
            $daysLeft = now()->startOfDay()->diffInDays($a->warranty_end_date, false);
            $wStatus = $daysLeft < 0 ? 'expired' : ($daysLeft <= 90 ? 'expiring_soon' : 'active');
            return [
                'id'                  => $a->id,
                'plant_code'          => $a->plant?->plant_code,
                'plant_name'          => $a->plant?->name,
                'asset_code'          => $a->asset_code,
                'name'                => $a->name,
                'asset_type'          => $a->asset_type,
                'make'                => $a->make,
                'model'               => $a->model,
                'serial_number'       => $a->serial_number,
                'supplier'            => $a->supplier,
                'warranty_start_date' => $a->warranty_start_date?->toDateString(),
                'warranty_end_date'   => $a->warranty_end_date?->toDateString(),
                'days_remaining'      => $daysLeft,
                'warranty_status'     => $wStatus,
            ];
        });

        return response()->json([
            'summary' => [
                'open_rmas'       => $rmas->whereNotIn('status', ['closed', 'rejected'])->count(),
                'expiring_90d'    => $warranties->where('warranty_status', 'expiring_soon')->count(),
                'expired_count'   => $warranties->where('warranty_status', 'expired')->count(),
                'active_count'    => $warranties->where('warranty_status', 'active')->count(),
            ],
            'rmas'       => $rmas,
            'warranties' => $warranties,
        ]);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'om_plant_id'         => 'required|exists:om_plants,id',
            'om_asset_id'         => 'nullable|exists:om_assets,id',
            'om_work_order_id'    => 'nullable|exists:om_work_orders,id',
            'oem_name'            => 'required|string|max:255',
            'claim_number'        => 'nullable|string|max:100',
            'faulty_serial'       => 'nullable|string|max:120',
            'replacement_serial'  => 'nullable|string|max:120',
            'failure_description' => 'nullable|string',
            'status'              => 'nullable|in:opened,approved,dispatched,replacement_received,installed,closed,rejected',
            'pause_sla'           => 'nullable|boolean',
            'claimed_at'          => 'nullable|date',
            'dispatched_at'       => 'nullable|date',
            'returned_at'         => 'nullable|date',
            'notes'               => 'nullable|string',
        ]);

        $rma = OmRmaCase::create([
            ...$data,
            'rma_number' => OmRmaCase::generateNumber(),
            'status'     => $data['status'] ?? 'opened',
            'pause_sla'  => $data['pause_sla'] ?? true,
            'claimed_at' => $data['claimed_at'] ?? now()->toDateString(),
            'created_by' => $request->user()?->id,
        ]);

        return response()->json($rma->load(['plant:id,plant_code,name', 'asset:id,asset_code,name']), 201);
    }

    public function update(Request $request, OmRmaCase $omRmaCase)
    {
        $data = $request->validate([
            'claim_number'        => 'nullable|string|max:100',
            'faulty_serial'       => 'nullable|string|max:120',
            'replacement_serial'  => 'nullable|string|max:120',
            'failure_description' => 'nullable|string',
            'status'              => 'sometimes|in:opened,approved,dispatched,replacement_received,installed,closed,rejected',
            'pause_sla'           => 'nullable|boolean',
            'dispatched_at'       => 'nullable|date',
            'returned_at'         => 'nullable|date',
            'notes'               => 'nullable|string',
        ]);

        $omRmaCase->update($data);
        return response()->json($omRmaCase->fresh(['plant:id,plant_code,name', 'asset:id,asset_code,name']));
    }

    public function destroy(OmRmaCase $omRmaCase)
    {
        $omRmaCase->delete();
        return response()->json(['message' => 'RMA case deleted']);
    }
}
