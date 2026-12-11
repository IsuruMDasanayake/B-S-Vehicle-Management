<?php

namespace App\Http\Controllers\Api\Solar\OM;

use App\Http\Controllers\Controller;
use App\Models\OmPlant;
use App\Models\OmPlantDocument;
use App\Models\SolarProject;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class OmPlantController extends Controller
{
    public function index(Request $request)
    {
        $query = OmPlant::with(['solarProject:id,name,status', 'solarSite:id,name,location'])
            ->withCount([
                'assets',
                'documents as verified_docs_count' => fn ($q) => $q->where('is_verified', true),
                'documents as total_docs_count',
                'workOrders as open_work_orders_count' => fn ($q) => $q->whereNotIn('status', ['resolved', 'closed']),
                'workOrders as critical_work_orders_count' => fn ($q) => $q->whereNotIn('status', ['resolved', 'closed'])->where('severity', 'P1'),
            ]);

        if ($request->filled('search')) {
            $s = $request->search;
            $query->where(function ($q) use ($s) {
                $q->where('name', 'like', "%{$s}%")
                  ->orWhere('plant_code', 'like', "%{$s}%")
                  ->orWhere('client_name', 'like', "%{$s}%")
                  ->orWhere('district', 'like', "%{$s}%")
                  ->orWhere('inverter_brand', 'like', "%{$s}%");
            });
        }

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        if ($request->filled('ownership_type')) {
            $query->where('ownership_type', $request->ownership_type);
        }

        return response()->json($query->orderByDesc('created_at')->get());
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'name'                        => 'required|string|max:255',
            'plant_code'                  => 'nullable|string|max:40|unique:om_plants,plant_code',
            'ownership_type'              => 'nullable|in:in_house,third_party',
            'solar_project_id'            => 'nullable|exists:solar_projects,id',
            'solar_site_id'               => 'nullable|exists:solar_sites,id',
            'client_name'                 => 'nullable|string|max:255',
            'client_contact_name'         => 'nullable|string|max:255',
            'client_contact_phone'        => 'nullable|string|max:40',
            'client_contact_email'        => 'nullable|email|max:255',
            'plant_type'                  => 'nullable|string|max:30',
            'location_address'            => 'nullable|string|max:255',
            'district'                    => 'nullable|string|max:80',
            'latitude'                    => 'nullable|numeric|between:-90,90',
            'longitude'                   => 'nullable|numeric|between:-180,180',
            'dc_capacity_kwp'             => 'required|numeric|min:0',
            'ac_capacity_kw'              => 'nullable|numeric|min:0',
            'grid_utility'                => 'nullable|string|max:40',
            'grid_connection_type'        => 'nullable|string|max:60',
            'tariff_lkr_per_kwh'          => 'nullable|numeric|min:0',
            'cod_date'                    => 'nullable|date',
            'handover_date'               => 'nullable|date',
            'design_pr'                   => 'nullable|numeric|min:0|max:100',
            'expected_annual_yield_mwh'   => 'nullable|numeric|min:0',
            'inverter_brand'              => 'nullable|string|max:80',
            'monitoring_portal_type'      => 'nullable|string|max:60',
            'monitoring_portal_url'       => 'nullable|string|max:255',
            'monitoring_station_id'       => 'nullable|string|max:100',
            'has_weather_station'         => 'nullable|boolean',
            'has_pyranometer'             => 'nullable|boolean',
            'irradiance_source'           => 'nullable|in:pyranometer,satellite,manual',
            'contract_type'               => 'nullable|in:none,full_scope_amc,preventive_only,on_call',
            'guaranteed_availability_pct' => 'nullable|numeric|min:0|max:100',
            'annual_om_fee_lkr'           => 'nullable|numeric|min:0',
            'sla_config'                  => 'nullable|array',
            'status'                      => 'nullable|in:commissioning,in_om,suspended,decommissioned',
            'notes'                       => 'nullable|string',
        ]);

        $plant = DB::transaction(function () use ($data, $request) {
            $data['plant_code'] = $data['plant_code'] ?? OmPlant::generatePlantCode();
            $data['ownership_type'] = $data['ownership_type'] ?? ($data['solar_project_id'] ?? null ? 'in_house' : 'third_party');
            $data['plant_type'] = $data['plant_type'] ?? 'ground_mount';
            $data['status'] = $data['status'] ?? 'in_om';
            $data['created_by'] = $request->user()?->id;

            $plant = OmPlant::create($data);
            $this->seedDefaultHandoverChecklist($plant);
            return $plant;
        });

        return response()->json($plant->load(['solarProject', 'solarSite', 'documents']), 201);
    }

    public function show(OmPlant $omPlant)
    {
        $omPlant->load([
            'solarProject:id,name,client_name,status,start_date,expected_completion',
            'solarSite:id,name,location',
            'documents' => fn ($q) => $q->orderBy('id'),
            'technicianLinks',
        ])->loadCount([
            'assets',
            'workOrders as open_work_orders_count' => fn ($q) => $q->whereNotIn('status', ['resolved', 'closed']),
            'workOrders as total_work_orders_count',
        ]);

        return response()->json($omPlant);
    }

    public function update(Request $request, OmPlant $omPlant)
    {
        $data = $request->validate([
            'name'                        => 'sometimes|required|string|max:255',
            'plant_code'                  => 'sometimes|required|string|max:40|unique:om_plants,plant_code,' . $omPlant->id,
            'ownership_type'              => 'nullable|in:in_house,third_party',
            'solar_project_id'            => 'nullable|exists:solar_projects,id',
            'solar_site_id'               => 'nullable|exists:solar_sites,id',
            'client_name'                 => 'nullable|string|max:255',
            'client_contact_name'         => 'nullable|string|max:255',
            'client_contact_phone'        => 'nullable|string|max:40',
            'client_contact_email'        => 'nullable|email|max:255',
            'location_address'            => 'nullable|string|max:255',
            'district'                    => 'nullable|string|max:80',
            'latitude'                    => 'nullable|numeric|between:-90,90',
            'longitude'                   => 'nullable|numeric|between:-180,180',
            'dc_capacity_kwp'             => 'sometimes|numeric|min:0',
            'ac_capacity_kw'              => 'nullable|numeric|min:0',
            'grid_utility'                => 'nullable|string|max:40',
            'grid_connection_type'        => 'nullable|string|max:60',
            'tariff_lkr_per_kwh'          => 'nullable|numeric|min:0',
            'cod_date'                    => 'nullable|date',
            'handover_date'               => 'nullable|date',
            'design_pr'                   => 'nullable|numeric|min:0|max:100',
            'expected_annual_yield_mwh'   => 'nullable|numeric|min:0',
            'inverter_brand'              => 'nullable|string|max:80',
            'monitoring_portal_type'      => 'nullable|string|max:60',
            'monitoring_portal_url'       => 'nullable|string|max:255',
            'monitoring_station_id'       => 'nullable|string|max:100',
            'has_weather_station'         => 'nullable|boolean',
            'has_pyranometer'             => 'nullable|boolean',
            'irradiance_source'           => 'nullable|in:pyranometer,satellite,manual',
            'contract_type'               => 'nullable|in:none,full_scope_amc,preventive_only,on_call',
            'guaranteed_availability_pct' => 'nullable|numeric|min:0|max:100',
            'annual_om_fee_lkr'           => 'nullable|numeric|min:0',
            'sla_config'                  => 'nullable|array',
            'status'                      => 'nullable|in:commissioning,in_om,suspended,decommissioned',
            'notes'                       => 'nullable|string',
        ]);

        $omPlant->update($data);

        return response()->json($omPlant->fresh(['solarProject', 'solarSite', 'documents']));
    }

    public function destroy(OmPlant $omPlant)
    {
        $omPlant->delete();
        return response()->json(['message' => 'O&M Plant deleted successfully']);
    }

    /**
     * List Solar construction projects available for handover to O&M.
     */
    public function handoverCandidates()
    {
        $handedOverIds = OmPlant::whereNotNull('solar_project_id')->pluck('solar_project_id')->toArray();

        $projects = SolarProject::with('site:id,name,location')
            ->whereNotIn('id', $handedOverIds)
            ->orderByRaw("CASE WHEN status = 'completed' THEN 0 ELSE 1 END")
            ->orderByDesc('updated_at')
            ->get();

        return response()->json($projects);
    }

    /**
     * Hand over a construction SolarProject to O&M (creates OmPlant + IEC 62446-1 checklist).
     */
    public function handoverFromProject(Request $request, SolarProject $project)
    {
        if (OmPlant::where('solar_project_id', $project->id)->exists()) {
            return response()->json(['message' => 'This project has already been handed over to O&M.'], 422);
        }

        $data = $request->validate([
            'name'                   => 'nullable|string|max:255',
            'dc_capacity_kwp'        => 'required|numeric|min:0',
            'ac_capacity_kw'         => 'nullable|numeric|min:0',
            'district'               => 'nullable|string|max:80',
            'latitude'               => 'nullable|numeric|between:-90,90',
            'longitude'              => 'nullable|numeric|between:-180,180',
            'grid_utility'           => 'nullable|string|max:40',
            'grid_connection_type'   => 'nullable|string|max:60',
            'tariff_lkr_per_kwh'     => 'nullable|numeric|min:0',
            'cod_date'               => 'nullable|date',
            'handover_date'          => 'nullable|date',
            'inverter_brand'         => 'nullable|string|max:80',
            'monitoring_portal_type' => 'nullable|string|max:60',
            'has_weather_station'    => 'nullable|boolean',
            'has_pyranometer'        => 'nullable|boolean',
            'irradiance_source'      => 'nullable|in:pyranometer,satellite,manual',
            'notes'                  => 'nullable|string',
        ]);

        $project->load('site');

        $plant = DB::transaction(function () use ($data, $project, $request) {
            $plant = OmPlant::create([
                'plant_code'             => OmPlant::generatePlantCode(),
                'name'                   => $data['name'] ?? $project->name,
                'ownership_type'         => 'in_house',
                'solar_project_id'       => $project->id,
                'solar_site_id'          => $project->solar_site_id,
                'client_name'            => $project->client_name,
                'plant_type'             => 'ground_mount',
                'location_address'       => $project->site?->location,
                'district'               => $data['district'] ?? null,
                'latitude'               => $data['latitude'] ?? null,
                'longitude'              => $data['longitude'] ?? null,
                'dc_capacity_kwp'        => $data['dc_capacity_kwp'],
                'ac_capacity_kw'         => $data['ac_capacity_kw'] ?? round($data['dc_capacity_kwp'] * 0.85, 2),
                'grid_utility'           => $data['grid_utility'] ?? 'CEB',
                'grid_connection_type'   => $data['grid_connection_type'] ?? '33kV',
                'tariff_lkr_per_kwh'     => $data['tariff_lkr_per_kwh'] ?? 0,
                'cod_date'               => $data['cod_date'] ?? now()->toDateString(),
                'handover_date'          => $data['handover_date'] ?? now()->toDateString(),
                'inverter_brand'         => $data['inverter_brand'] ?? null,
                'monitoring_portal_type' => $data['monitoring_portal_type'] ?? null,
                'has_weather_station'    => $data['has_weather_station'] ?? false,
                'has_pyranometer'        => $data['has_pyranometer'] ?? false,
                'irradiance_source'      => $data['irradiance_source'] ?? (($data['has_pyranometer'] ?? false) ? 'pyranometer' : 'satellite'),
                'status'                 => 'in_om',
                'notes'                  => $data['notes'] ?? $project->notes,
                'created_by'             => $request->user()?->id,
            ]);

            $this->seedDefaultHandoverChecklist($plant);
            return $plant;
        });

        return response()->json($plant->load(['solarProject', 'solarSite', 'documents']), 201);
    }

    /**
     * Upload or add a handover / plant document.
     */
    public function storeDocument(Request $request, OmPlant $omPlant)
    {
        $request->validate([
            'title'       => 'required|string|max:255',
            'category'    => 'nullable|string|max:50',
            'document_id' => 'nullable|exists:om_plant_documents,id',
            'is_verified' => 'nullable|boolean',
            'notes'       => 'nullable|string',
            'file'        => 'nullable|file|max:20480',
        ]);

        $filePath = null;
        $fileName = null;
        $fileSize = null;

        if ($request->hasFile('file')) {
            $file = $request->file('file');
            $filePath = $file->store("solar/om/plants/{$omPlant->id}/documents", 'public');
            $fileName = $file->getClientOriginalName();
            $fileSize = $file->getSize();
        }

        if ($request->filled('document_id')) {
            $doc = OmPlantDocument::where('om_plant_id', $omPlant->id)->findOrFail($request->document_id);
            if ($filePath && $doc->file_path) {
                Storage::disk('public')->delete($doc->file_path);
            }
            $doc->update([
                'title'       => $request->title,
                'category'    => $request->category ?? $doc->category,
                'is_verified' => $request->has('is_verified') ? $request->boolean('is_verified') : ($filePath ? true : $doc->is_verified),
                'file_path'   => $filePath ?? $doc->file_path,
                'file_name'   => $fileName ?? $doc->file_name,
                'file_size'   => $fileSize ?? $doc->file_size,
                'uploaded_by' => $request->user()?->id,
                'notes'       => $request->notes ?? $doc->notes,
            ]);
            return response()->json($doc->fresh());
        }

        $doc = OmPlantDocument::create([
            'om_plant_id' => $omPlant->id,
            'category'    => $request->category ?? 'other',
            'title'       => $request->title,
            'is_verified' => $request->has('is_verified') ? $request->boolean('is_verified') : (bool) $filePath,
            'file_path'   => $filePath,
            'file_name'   => $fileName,
            'file_size'   => $fileSize,
            'uploaded_by' => $request->user()?->id,
            'notes'       => $request->notes,
        ]);

        return response()->json($doc, 201);
    }

    public function toggleDocumentVerify(Request $request, OmPlantDocument $document)
    {
        $document->update([
            'is_verified' => !$document->is_verified,
        ]);
        return response()->json($document);
    }

    public function destroyDocument(OmPlantDocument $document)
    {
        if ($document->file_path) {
            Storage::disk('public')->delete($document->file_path);
        }
        $document->delete();
        return response()->json(['message' => 'Document deleted']);
    }

    private function seedDefaultHandoverChecklist(OmPlant $plant): void
    {
        foreach (OmPlant::HANDOVER_CHECKLIST as $item) {
            OmPlantDocument::create([
                'om_plant_id'   => $plant->id,
                'category'      => $item['category'],
                'title'         => $item['title'],
                'checklist_key' => $item['key'],
                'is_verified'   => false,
            ]);
        }
    }
}
