<?php

namespace App\Http\Controllers\Api\Solar\OM;

use App\Http\Controllers\Controller;
use App\Models\OmAsset;
use App\Models\OmPlant;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use PhpOffice\PhpSpreadsheet\IOFactory;

class OmAssetController extends Controller
{
    public function index(Request $request)
    {
        $query = OmAsset::with(['plant:id,name,plant_code', 'parent:id,asset_code,name,asset_type'])
            ->withCount([
                'children',
                'workOrders',
                'workOrders as open_work_orders_count' => fn ($q) => $q->whereNotIn('status', ['resolved', 'closed']),
            ]);

        if ($request->filled('om_plant_id')) {
            $query->where('om_plant_id', $request->om_plant_id);
        }
        if ($request->filled('asset_type')) {
            $query->where('asset_type', $request->asset_type);
        }
        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }
        if ($request->filled('search')) {
            $s = $request->search;
            $query->where(function ($q) use ($s) {
                $q->where('name', 'like', "%{$s}%")
                  ->orWhere('asset_code', 'like', "%{$s}%")
                  ->orWhere('serial_number', 'like', "%{$s}%")
                  ->orWhere('make', 'like', "%{$s}%")
                  ->orWhere('model', 'like', "%{$s}%");
            });
        }

        return response()->json($query->orderBy('om_plant_id')->orderBy('asset_code')->get());
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'om_plant_id'         => 'required|exists:om_plants,id',
            'parent_id'           => 'nullable|exists:om_assets,id',
            'asset_code'          => 'required|string|max:60',
            'name'                => 'required|string|max:255',
            'asset_type'          => 'required|string|max:40',
            'make'                => 'nullable|string|max:80',
            'model'               => 'nullable|string|max:100',
            'serial_number'       => 'nullable|string|max:120',
            'rated_capacity_kw'   => 'nullable|numeric|min:0',
            'install_date'        => 'nullable|date',
            'warranty_start_date' => 'nullable|date',
            'warranty_end_date'   => 'nullable|date',
            'supplier'            => 'nullable|string|max:120',
            'status'              => 'nullable|in:operational,degraded,faulty,under_maintenance,decommissioned',
            'specs'               => 'nullable|array',
            'notes'               => 'nullable|string',
        ]);

        if (OmAsset::where('om_plant_id', $data['om_plant_id'])->where('asset_code', $data['asset_code'])->exists()) {
            return response()->json(['message' => 'Asset code already exists in this plant.'], 422);
        }

        $asset = OmAsset::create($data);

        return response()->json($asset->load(['plant:id,name,plant_code', 'parent:id,asset_code,name']), 201);
    }

    public function show(OmAsset $omAsset)
    {
        $omAsset->load([
            'plant:id,name,plant_code',
            'parent:id,asset_code,name,asset_type',
            'children',
            'workOrders' => fn ($q) => $q->with('assignedTechnicianLink:id,name')->limit(30),
        ]);

        return response()->json($omAsset);
    }

    public function update(Request $request, OmAsset $omAsset)
    {
        $data = $request->validate([
            'parent_id'           => 'nullable|exists:om_assets,id',
            'asset_code'          => 'sometimes|required|string|max:60',
            'name'                => 'sometimes|required|string|max:255',
            'asset_type'          => 'sometimes|required|string|max:40',
            'make'                => 'nullable|string|max:80',
            'model'               => 'nullable|string|max:100',
            'serial_number'       => 'nullable|string|max:120',
            'rated_capacity_kw'   => 'nullable|numeric|min:0',
            'install_date'        => 'nullable|date',
            'warranty_start_date' => 'nullable|date',
            'warranty_end_date'   => 'nullable|date',
            'supplier'            => 'nullable|string|max:120',
            'status'              => 'nullable|in:operational,degraded,faulty,under_maintenance,decommissioned',
            'specs'               => 'nullable|array',
            'notes'               => 'nullable|string',
        ]);

        if (isset($data['parent_id']) && (int) $data['parent_id'] === $omAsset->id) {
            return response()->json(['message' => 'An asset cannot be its own parent.'], 422);
        }

        if (
            isset($data['asset_code']) &&
            OmAsset::where('om_plant_id', $omAsset->om_plant_id)
                ->where('asset_code', $data['asset_code'])
                ->where('id', '!=', $omAsset->id)
                ->exists()
        ) {
            return response()->json(['message' => 'Asset code already exists in this plant.'], 422);
        }

        $omAsset->update($data);

        return response()->json($omAsset->fresh(['plant:id,name,plant_code', 'parent:id,asset_code,name']));
    }

    public function destroy(OmAsset $omAsset)
    {
        $omAsset->delete();
        return response()->json(['message' => 'Asset deleted']);
    }

    /**
     * Bulk import assets from CSV or Excel (.xlsx / .xls / .csv) for a given plant.
     * Expected headers: asset_code, name, asset_type, parent_code, make, model, serial_number,
     * rated_capacity_kw, install_date, warranty_start_date, warranty_end_date, supplier, status, notes
     */
    public function bulkImport(Request $request)
    {
        $request->validate([
            'om_plant_id' => 'required|exists:om_plants,id',
            'file'        => 'required|file|mimes:csv,txt,xlsx,xls|max:10240',
        ]);

        $plant = OmPlant::findOrFail($request->om_plant_id);
        $file = $request->file('file');
        $ext = strtolower($file->getClientOriginalExtension());

        $rows = [];
        if (in_array($ext, ['xlsx', 'xls']) && class_exists(IOFactory::class)) {
            $spreadsheet = IOFactory::load($file->getRealPath());
            $sheet = $spreadsheet->getActiveSheet();
            $rows = $sheet->toArray(null, true, true, false);
        } else {
            if (($handle = fopen($file->getRealPath(), 'r')) !== false) {
                while (($data = fgetcsv($handle, 4096, ',')) !== false) {
                    $rows[] = $data;
                }
                fclose($handle);
            }
        }

        if (count($rows) < 2) {
            return response()->json(['message' => 'File must contain a header row and at least one data row.'], 422);
        }

        $headers = array_map(fn ($h) => strtolower(trim((string) $h)), $rows[0]);
        $validTypes = array_keys(OmAsset::ASSET_TYPES);

        $created = 0;
        $updated = 0;
        $errors = [];

        DB::transaction(function () use ($rows, $headers, $plant, $validTypes, &$created, &$updated, &$errors) {
            $pendingParentLinks = [];

            foreach (array_slice($rows, 1) as $idx => $rawRow) {
                $lineNo = $idx + 2;
                $row = [];
                foreach ($headers as $colIndex => $colName) {
                    $row[$colName] = isset($rawRow[$colIndex]) ? trim((string) $rawRow[$colIndex]) : '';
                }

                if (empty($row['asset_code']) && empty($row['name'])) {
                    continue;
                }

                if (empty($row['asset_code']) || empty($row['name'])) {
                    $errors[] = "Row {$lineNo}: asset_code and name are required.";
                    continue;
                }

                $assetType = strtolower($row['asset_type'] ?? 'bop_other');
                if (!in_array($assetType, $validTypes, true)) {
                    $assetType = 'bop_other';
                }

                $status = strtolower($row['status'] ?? 'operational');
                if (!in_array($status, ['operational', 'degraded', 'faulty', 'under_maintenance', 'decommissioned'], true)) {
                    $status = 'operational';
                }

                $payload = [
                    'name'                => $row['name'],
                    'asset_type'          => $assetType,
                    'make'                => $row['make'] ?: null,
                    'model'               => $row['model'] ?: null,
                    'serial_number'       => $row['serial_number'] ?: null,
                    'rated_capacity_kw'   => is_numeric($row['rated_capacity_kw'] ?? null) ? (float) $row['rated_capacity_kw'] : null,
                    'install_date'        => !empty($row['install_date']) ? $row['install_date'] : null,
                    'warranty_start_date' => !empty($row['warranty_start_date']) ? $row['warranty_start_date'] : null,
                    'warranty_end_date'   => !empty($row['warranty_end_date']) ? $row['warranty_end_date'] : null,
                    'supplier'            => $row['supplier'] ?: null,
                    'status'              => $status,
                    'notes'               => $row['notes'] ?: null,
                ];

                $existing = OmAsset::where('om_plant_id', $plant->id)
                    ->where('asset_code', $row['asset_code'])
                    ->first();

                if ($existing) {
                    $existing->update($payload);
                    $asset = $existing;
                    $updated++;
                } else {
                    $asset = OmAsset::create(array_merge($payload, [
                        'om_plant_id' => $plant->id,
                        'asset_code'  => $row['asset_code'],
                    ]));
                    $created++;
                }

                if (!empty($row['parent_code'])) {
                    $pendingParentLinks[] = [$asset->id, $row['parent_code']];
                }
            }

            // Second pass: resolve parent_code links
            foreach ($pendingParentLinks as [$assetId, $parentCode]) {
                $parent = OmAsset::where('om_plant_id', $plant->id)
                    ->where('asset_code', $parentCode)
                    ->first();
                if ($parent && $parent->id !== $assetId) {
                    OmAsset::where('id', $assetId)->update(['parent_id' => $parent->id]);
                }
            }
        });

        return response()->json([
            'message' => "Import completed: {$created} created, {$updated} updated.",
            'created' => $created,
            'updated' => $updated,
            'errors'  => $errors,
        ]);
    }

    public function downloadTemplate()
    {
        $headers = [
            'asset_code', 'name', 'asset_type', 'parent_code', 'make', 'model',
            'serial_number', 'rated_capacity_kw', 'install_date',
            'warranty_start_date', 'warranty_end_date', 'supplier', 'status', 'notes',
        ];
        $sample = [
            ['BLK-01', 'Block 01', 'block', '', '', '', '', '2500', '2026-01-15', '', '', '', 'operational', 'Main array block 1'],
            ['INV-01', 'Inverter 01', 'inverter', 'BLK-01', 'Sungrow', 'SG250HX', 'SG-2026-0001', '250', '2026-01-20', '2026-02-01', '2031-02-01', 'Sungrow LK', 'operational', 'String inverter'],
            ['STR-01-01', 'String 01-01', 'string', 'INV-01', 'LONGi', 'Hi-MO 7 580W', '', '16.24', '2026-01-20', '2026-02-01', '2051-02-01', 'LONGi', 'operational', '28 modules'],
            ['WS-01', 'Weather Station 01', 'weather_station', '', 'Kipp & Zonen', 'SMP10', 'KZ-10021', '', '2026-01-25', '2026-02-01', '2028-02-01', 'OEM', 'operational', 'POA pyranometer included'],
        ];

        $csv = implode(',', $headers) . "\n";
        foreach ($sample as $row) {
            $csv .= implode(',', array_map(fn ($v) => '"' . str_replace('"', '""', $v) . '"', $row)) . "\n";
        }

        return response($csv, 200, [
            'Content-Type'        => 'text/csv',
            'Content-Disposition' => 'attachment; filename="om_assets_import_template.csv"',
        ]);
    }
}
