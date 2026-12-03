<?php

namespace App\Http\Controllers\Api\Solar;

use App\Http\Controllers\Controller;
use App\Models\SolarProject;
use App\Models\SolarUploadLink;
use Illuminate\Http\Request;

class SolarUploadLinkController extends Controller
{
    public function index(Request $request)
    {
        $query = SolarUploadLink::with([
            'site:id,name,location,is_active',
            'projects:id,solar_site_id,name,client_name,status',
        ])->withCount('batches')->orderByDesc('created_at');

        if ($request->filled('site_id')) {
            $query->where('solar_site_id', $request->site_id);
        }

        return response()->json($query->get());
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'solar_site_id' => 'required|exists:solar_sites,id',
            'name'          => 'required|string|max:255',
            'contact_name'  => 'nullable|string|max:255',
            'contact_phone' => 'nullable|string|max:50',
            'is_active'     => 'sometimes|boolean',
            'notes'         => 'nullable|string|max:1000',
            'project_ids'   => 'required|array|min:1',
            'project_ids.*' => 'required|integer|exists:solar_projects,id',
        ]);

        // Ensure all selected projects belong to the chosen site
        $validProjectIds = SolarProject::where('solar_site_id', $validated['solar_site_id'])
            ->whereIn('id', $validated['project_ids'])
            ->pluck('id')
            ->all();

        if (empty($validProjectIds)) {
            return response()->json(['message' => 'Please select at least one valid project belonging to the selected site.'], 422);
        }

        $link = SolarUploadLink::create([
            'solar_site_id' => $validated['solar_site_id'],
            'name'          => trim($validated['name']),
            'contact_name'  => $validated['contact_name'] ?? null,
            'contact_phone' => $validated['contact_phone'] ?? null,
            'is_active'     => $validated['is_active'] ?? true,
            'notes'         => $validated['notes'] ?? null,
            'token'         => SolarUploadLink::generateToken(),
        ]);

        $link->projects()->sync($validProjectIds);

        return response()->json([
            'message' => 'Sub-contractor upload link created successfully.',
            'data'    => $link->load(['site:id,name,location,is_active', 'projects:id,solar_site_id,name,client_name,status'])->loadCount('batches'),
        ], 201);
    }

    public function update(Request $request, SolarUploadLink $uploadLink)
    {
        $validated = $request->validate([
            'solar_site_id' => 'sometimes|required|exists:solar_sites,id',
            'name'          => 'sometimes|required|string|max:255',
            'contact_name'  => 'nullable|string|max:255',
            'contact_phone' => 'nullable|string|max:50',
            'is_active'     => 'sometimes|boolean',
            'notes'         => 'nullable|string|max:1000',
            'project_ids'   => 'sometimes|required|array|min:1',
            'project_ids.*' => 'required|integer|exists:solar_projects,id',
        ]);

        $siteId = $validated['solar_site_id'] ?? $uploadLink->solar_site_id;

        if (array_key_exists('project_ids', $validated)) {
            $validProjectIds = SolarProject::where('solar_site_id', $siteId)
                ->whereIn('id', $validated['project_ids'])
                ->pluck('id')
                ->all();

            if (empty($validProjectIds)) {
                return response()->json(['message' => 'Please select at least one valid project belonging to the selected site.'], 422);
            }

            $uploadLink->projects()->sync($validProjectIds);
        }

        $updateFields = collect($validated)->except('project_ids')->toArray();
        if (isset($updateFields['name'])) {
            $updateFields['name'] = trim($updateFields['name']);
        }
        $uploadLink->update($updateFields);

        return response()->json([
            'message' => 'Sub-contractor upload link updated successfully.',
            'data'    => $uploadLink->fresh(['site:id,name,location,is_active', 'projects:id,solar_site_id,name,client_name,status'])->loadCount('batches'),
        ]);
    }

    public function destroy(SolarUploadLink $uploadLink)
    {
        $uploadLink->delete();
        return response()->json(['message' => 'Sub-contractor upload link deleted.']);
    }

    public function regenerateToken(SolarUploadLink $uploadLink)
    {
        $uploadLink->update(['token' => SolarUploadLink::generateToken()]);
        return response()->json([
            'message' => 'Sub-contractor upload link regenerated. Share the new URL with the contractor.',
            'token'   => $uploadLink->token,
        ]);
    }
}
