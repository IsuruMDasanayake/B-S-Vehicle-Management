<?php

namespace App\Http\Controllers\Api\Solar\OM;

use App\Http\Controllers\Controller;
use App\Models\OmTechnicianLink;
use Illuminate\Http\Request;

class OmTechnicianLinkController extends Controller
{
    public function index(Request $request)
    {
        $query = OmTechnicianLink::with(['plants:id,plant_code,name,district'])
            ->withCount([
                'workOrders as open_work_orders_count' => fn ($q) => $q->whereNotIn('status', ['resolved', 'closed']),
                'workOrders as total_work_orders_count',
            ]);

        if ($request->filled('assignee_type')) {
            $query->where('assignee_type', $request->assignee_type);
        }

        return response()->json($query->orderByDesc('created_at')->get());
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'name'           => 'required|string|max:255',
            'assignee_type'  => 'required|in:in_house,sub_contractor',
            'company_name'   => 'nullable|string|max:255',
            'contact_name'   => 'nullable|string|max:255',
            'contact_phone'  => 'nullable|string|max:40',
            'contact_email'  => 'nullable|email|max:255',
            'specialization' => 'nullable|string|max:80',
            'is_active'      => 'nullable|boolean',
            'notes'          => 'nullable|string',
            'plant_ids'      => 'nullable|array',
            'plant_ids.*'    => 'exists:om_plants,id',
        ]);

        $link = OmTechnicianLink::create([
            'name'           => $data['name'],
            'assignee_type'  => $data['assignee_type'],
            'company_name'   => $data['company_name'] ?? null,
            'contact_name'   => $data['contact_name'] ?? null,
            'contact_phone'  => $data['contact_phone'] ?? null,
            'contact_email'  => $data['contact_email'] ?? null,
            'specialization' => $data['specialization'] ?? null,
            'token'          => OmTechnicianLink::generateToken(),
            'is_active'      => $data['is_active'] ?? true,
            'notes'          => $data['notes'] ?? null,
            'created_by'     => $request->user()?->id,
        ]);

        if (!empty($data['plant_ids'])) {
            $link->plants()->sync($data['plant_ids']);
        }

        return response()->json($link->load('plants:id,plant_code,name,district'), 201);
    }

    public function update(Request $request, OmTechnicianLink $omTechnicianLink)
    {
        $data = $request->validate([
            'name'           => 'sometimes|required|string|max:255',
            'assignee_type'  => 'sometimes|in:in_house,sub_contractor',
            'company_name'   => 'nullable|string|max:255',
            'contact_name'   => 'nullable|string|max:255',
            'contact_phone'  => 'nullable|string|max:40',
            'contact_email'  => 'nullable|email|max:255',
            'specialization' => 'nullable|string|max:80',
            'is_active'      => 'nullable|boolean',
            'notes'          => 'nullable|string',
            'plant_ids'      => 'nullable|array',
            'plant_ids.*'    => 'exists:om_plants,id',
        ]);

        $omTechnicianLink->update(collect($data)->except('plant_ids')->toArray());

        if ($request->has('plant_ids')) {
            $omTechnicianLink->plants()->sync($data['plant_ids'] ?? []);
        }

        return response()->json($omTechnicianLink->fresh('plants:id,plant_code,name,district'));
    }

    public function regenerateToken(OmTechnicianLink $omTechnicianLink)
    {
        $omTechnicianLink->update(['token' => OmTechnicianLink::generateToken()]);
        return response()->json($omTechnicianLink->fresh('plants:id,plant_code,name,district'));
    }

    public function destroy(OmTechnicianLink $omTechnicianLink)
    {
        $omTechnicianLink->delete();
        return response()->json(['message' => 'Technician link deleted']);
    }
}
