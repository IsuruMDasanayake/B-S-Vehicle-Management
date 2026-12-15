<?php

namespace App\Http\Controllers\Api\Solar\OM;

use App\Http\Controllers\Controller;
use App\Models\OmPlant;
use App\Models\OmSpareMovement;
use App\Models\OmSparePart;
use App\Models\OmWorkOrder;
use App\Models\OmWorkOrderActivity;
use App\Models\SolarCashRequest;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class OmSparePartController extends Controller
{
    public function index(Request $request)
    {
        $query = OmSparePart::with('plant:id,plant_code,name');

        if ($request->filled('om_plant_id')) {
            $query->where('om_plant_id', $request->om_plant_id);
        }
        if ($request->filled('category')) {
            $query->where('category', $request->category);
        }
        if ($request->boolean('low_stock_only')) {
            $query->whereColumn('stock_qty', '<=', 'min_stock_qty');
        }
        if ($request->filled('search')) {
            $s = $request->search;
            $query->where(function ($q) use ($s) {
                $q->where('part_code', 'like', "%{$s}%")
                  ->orWhere('name', 'like', "%{$s}%")
                  ->orWhere('part_number', 'like', "%{$s}%")
                  ->orWhere('supplier', 'like', "%{$s}%");
            });
        }

        $parts = $query->orderBy('part_code')->get();
        $recentMovements = OmSpareMovement::with([
            'sparePart:id,part_code,name,unit',
            'plant:id,plant_code,name',
            'workOrder:id,wo_number,title',
            'creator:id,name',
        ])->orderByDesc('created_at')->limit(50)->get();

        return response()->json([
            'summary' => [
                'total_skus'         => $parts->count(),
                'low_stock_count'    => $parts->filter(fn ($p) => $p->is_low_stock)->count(),
                'critical_count'     => $parts->where('is_critical', true)->count(),
                'total_value_lkr'    => round((float) $parts->sum('stock_value_lkr'), 2),
            ],
            'parts'            => $parts,
            'recent_movements' => $recentMovements,
        ]);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'part_code'     => 'required|string|max:50|unique:om_spare_parts,part_code',
            'name'          => 'required|string|max:255',
            'category'      => 'required|string|max:40',
            'om_plant_id'   => 'nullable|exists:om_plants,id',
            'location'      => 'nullable|in:main_store,plant_store,vehicle',
            'unit'          => 'nullable|string|max:20',
            'stock_qty'     => 'nullable|numeric|min:0',
            'min_stock_qty' => 'nullable|numeric|min:0',
            'max_stock_qty' => 'nullable|numeric|min:0',
            'unit_cost_lkr' => 'nullable|numeric|min:0',
            'is_critical'   => 'nullable|boolean',
            'supplier'      => 'nullable|string|max:255',
            'part_number'   => 'nullable|string|max:100',
            'notes'         => 'nullable|string',
        ]);

        $part = OmSparePart::create([
            ...$data,
            'location'      => $data['location'] ?? ($data['om_plant_id'] ? 'plant_store' : 'main_store'),
            'unit'          => $data['unit'] ?? 'pcs',
            'stock_qty'     => $data['stock_qty'] ?? 0,
            'min_stock_qty' => $data['min_stock_qty'] ?? 5,
            'unit_cost_lkr' => $data['unit_cost_lkr'] ?? 0,
            'is_critical'   => (bool) ($data['is_critical'] ?? false),
        ]);

        if ($part->stock_qty > 0) {
            OmSpareMovement::create([
                'om_spare_part_id' => $part->id,
                'om_plant_id'      => $part->om_plant_id,
                'movement_type'    => 'in',
                'quantity'         => $part->stock_qty,
                'unit_cost_lkr'    => $part->unit_cost_lkr,
                'total_cost_lkr'   => round($part->stock_qty * $part->unit_cost_lkr, 2),
                'reference'        => 'OPENING-STOCK',
                'notes'            => 'Initial opening stock.',
                'created_by'       => $request->user()?->id,
            ]);
        }

        return response()->json($part->load('plant:id,plant_code,name'), 201);
    }

    public function update(Request $request, OmSparePart $omSparePart)
    {
        $data = $request->validate([
            'part_code'     => 'sometimes|required|string|max:50|unique:om_spare_parts,part_code,' . $omSparePart->id,
            'name'          => 'sometimes|required|string|max:255',
            'category'      => 'sometimes|string|max:40',
            'om_plant_id'   => 'nullable|exists:om_plants,id',
            'location'      => 'nullable|in:main_store,plant_store,vehicle',
            'unit'          => 'nullable|string|max:20',
            'min_stock_qty' => 'nullable|numeric|min:0',
            'max_stock_qty' => 'nullable|numeric|min:0',
            'unit_cost_lkr' => 'nullable|numeric|min:0',
            'is_critical'   => 'nullable|boolean',
            'supplier'      => 'nullable|string|max:255',
            'part_number'   => 'nullable|string|max:100',
            'notes'         => 'nullable|string',
        ]);

        $omSparePart->update($data);
        return response()->json($omSparePart->fresh('plant:id,plant_code,name'));
    }

    public function destroy(OmSparePart $omSparePart)
    {
        $omSparePart->delete();
        return response()->json(['message' => 'Spare part deleted']);
    }

    /**
     * Record a stock movement (Stock In / Out / Issue to Work Order / Adjustment).
     */
    public function recordMovement(Request $request, OmSparePart $omSparePart)
    {
        $data = $request->validate([
            'movement_type'    => 'required|in:in,out,transfer,adjustment',
            'quantity'         => 'required|numeric|gt:0',
            'unit_cost_lkr'    => 'nullable|numeric|min:0',
            'om_plant_id'      => 'nullable|exists:om_plants,id',
            'om_work_order_id' => 'nullable|exists:om_work_orders,id',
            'reference'        => 'nullable|string|max:100',
            'notes'            => 'nullable|string',
        ]);

        if (in_array($data['movement_type'], ['out', 'transfer'], true) && $omSparePart->stock_qty < $data['quantity']) {
            return response()->json(['message' => "Insufficient stock. Available: {$omSparePart->stock_qty} {$omSparePart->unit}."], 422);
        }

        $unitCost = isset($data['unit_cost_lkr']) ? (float) $data['unit_cost_lkr'] : (float) $omSparePart->unit_cost_lkr;
        $totalCost = round((float) $data['quantity'] * $unitCost, 2);

        $movement = DB::transaction(function () use ($omSparePart, $data, $unitCost, $totalCost, $request) {
            $plantId = $data['om_plant_id'] ?? $omSparePart->om_plant_id;
            if (!empty($data['om_work_order_id'])) {
                $wo = OmWorkOrder::find($data['om_work_order_id']);
                if ($wo) {
                    $plantId = $wo->om_plant_id;
                }
            }

            if ($data['movement_type'] === 'in') {
                $omSparePart->stock_qty += (float) $data['quantity'];
                if ($unitCost > 0) {
                    $omSparePart->unit_cost_lkr = $unitCost;
                }
            } elseif (in_array($data['movement_type'], ['out', 'transfer'], true)) {
                $omSparePart->stock_qty = max(0, $omSparePart->stock_qty - (float) $data['quantity']);
            } elseif ($data['movement_type'] === 'adjustment') {
                $omSparePart->stock_qty = (float) $data['quantity'];
            }
            $omSparePart->save();

            $mv = OmSpareMovement::create([
                'om_spare_part_id' => $omSparePart->id,
                'om_plant_id'      => $plantId,
                'om_work_order_id' => $data['om_work_order_id'] ?? null,
                'movement_type'    => $data['movement_type'],
                'quantity'         => $data['quantity'],
                'unit_cost_lkr'    => $unitCost,
                'total_cost_lkr'   => $totalCost,
                'reference'        => $data['reference'] ?? null,
                'notes'            => $data['notes'] ?? null,
                'created_by'       => $request->user()?->id,
            ]);

            if (!empty($data['om_work_order_id'])) {
                OmWorkOrderActivity::create([
                    'om_work_order_id' => $data['om_work_order_id'],
                    'actor_name'       => $request->user()?->name ?? 'O&M Store',
                    'actor_type'       => 'user',
                    'actor_id'         => $request->user()?->id,
                    'action'           => 'spare_issued',
                    'note'             => "Issued {$data['quantity']} {$omSparePart->unit} of {$omSparePart->name} ({$omSparePart->part_code}) — LKR " . number_format($totalCost, 2),
                ]);
            }

            return $mv;
        });

        return response()->json([
            'movement' => $movement->load(['sparePart', 'workOrder:id,wo_number']),
            'part'     => $omSparePart->fresh('plant:id,plant_code,name'),
        ], 201);
    }

    /**
     * Raise a Solar Finance Cash Request for O&M spares / contractor expenses.
     */
    public function raiseFinanceRequest(Request $request)
    {
        $data = $request->validate([
            'om_plant_id'      => 'required|exists:om_plants,id',
            'amount_requested' => 'required|numeric|gt:0',
            'category'         => 'nullable|string|max:80',
            'purpose'          => 'required|string|max:1000',
            'urgency'          => 'nullable|in:low,normal,high,urgent',
        ]);

        $plant = OmPlant::findOrFail($data['om_plant_id']);
        $user = $request->user();
        $reqNo = 'CR-OM-' . now()->format('Ymd') . '-' . str_pad((string) (SolarCashRequest::count() + 1), 4, '0', STR_PAD_LEFT);

        $cashRequest = SolarCashRequest::create([
            'request_no'            => $reqNo,
            'requester_id'          => $user?->id,
            'solar_project_id'      => $plant->solar_project_id,
            'om_plant_id'           => $plant->id,
            'amount_requested'      => $data['amount_requested'],
            'category'              => $data['category'] ?? 'O&M Spares & Maintenance',
            'purpose'               => "[O&M {$plant->plant_code} – {$plant->name}] {$data['purpose']}",
            'urgency'               => $data['urgency'] ?? 'normal',
            'status'                => 'pending',
            'current_approver_role' => 'project_manager',
        ]);

        return response()->json($cashRequest, 201);
    }
}
