<?php

namespace App\Http\Controllers\Api\Solar\OM;

use App\Http\Controllers\Controller;
use App\Models\OmGenerationLog;
use App\Models\OmPlant;
use App\Services\Solar\OM\OmKpiService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use PhpOffice\PhpSpreadsheet\IOFactory;

class OmGenerationController extends Controller
{
    public function index(Request $request)
    {
        $query = OmGenerationLog::with('plant:id,plant_code,name,dc_capacity_kwp,tariff_lkr_per_kwh');

        if ($request->filled('om_plant_id')) {
            $query->where('om_plant_id', $request->om_plant_id);
        }
        if ($request->filled('from_date')) {
            $query->where('log_date', '>=', $request->from_date);
        }
        if ($request->filled('to_date')) {
            $query->where('log_date', '<=', $request->to_date);
        }

        $logs = $query->orderByDesc('log_date')->limit(365)->get();

        $totalKwh = round((float) $logs->sum('exported_kwh'), 2);
        $totalExpected = round((float) $logs->sum('expected_kwh'), 2);
        $prLogs = $logs->filter(fn ($l) => $l->performance_ratio !== null);
        $avgPr = $prLogs->count() > 0 ? round((float) $prLogs->avg('performance_ratio'), 2) : null;
        $avgContractAvail = $logs->count() > 0 ? round((float) $logs->avg('contractual_availability'), 2) : 100.0;
        $totalLostKwh = round((float) $logs->sum('lost_kwh'), 2);
        $totalLostLkr = round((float) $logs->sum('lost_lkr'), 2);

        return response()->json([
            'summary' => [
                'total_exported_kwh'       => $totalKwh,
                'total_expected_kwh'       => $totalExpected,
                'avg_pr'                   => $avgPr,
                'avg_contractual_avail'    => $avgContractAvail,
                'total_lost_kwh'           => $totalLostKwh,
                'total_lost_lkr'           => $totalLostLkr,
                'days_logged'              => $logs->count(),
            ],
            'logs' => $logs,
        ]);
    }

    public function store(Request $request, OmKpiService $kpiService)
    {
        $data = $request->validate([
            'om_plant_id'             => 'required|exists:om_plants,id',
            'log_date'                => 'required|date',
            'exported_kwh'            => 'required|numeric|min:0',
            'expected_kwh'            => 'nullable|numeric|min:0',
            'budget_kwh'              => 'nullable|numeric|min:0',
            'poa_irradiance_kwh_m2'   => 'nullable|numeric|min:0|max:15',
            'irradiance_source'       => 'nullable|in:pyranometer,satellite,manual',
            'fetch_satellite'         => 'nullable|boolean',
            'ambient_temp_c'          => 'nullable|numeric',
            'module_temp_c'           => 'nullable|numeric',
            'daylight_hours'          => 'nullable|numeric|min:1|max:24',
            'grid_outage_hours'       => 'nullable|numeric|min:0|max:24',
            'plant_downtime_hours'    => 'nullable|numeric|min:0|max:24',
            'inverter_breakdown'      => 'nullable|array',
            'notes'                   => 'nullable|string',
        ]);

        $plant = OmPlant::findOrFail($data['om_plant_id']);

        // Optionally fetch free Open-Meteo satellite irradiance if POA not manually entered
        if (empty($data['poa_irradiance_kwh_m2']) && !empty($data['fetch_satellite'])) {
            $sat = $kpiService->fetchSatelliteIrradiance($plant, $data['log_date']);
            if ($sat) {
                $data['poa_irradiance_kwh_m2'] = $sat['poa_irradiance_kwh_m2'];
                $data['irradiance_source'] = 'satellite';
                if (empty($data['ambient_temp_c']) && $sat['ambient_temp_c'] !== null) {
                    $data['ambient_temp_c'] = $sat['ambient_temp_c'];
                }
            }
        }

        $computed = $kpiService->computeGenerationKpis($plant, $data);
        $user = $request->user();

        $log = OmGenerationLog::updateOrCreate(
            [
                'om_plant_id' => $plant->id,
                'log_date'    => $data['log_date'],
            ],
            array_merge($computed, [
                'irradiance_source'  => $data['irradiance_source'] ?? $plant->irradiance_source ?? 'manual',
                'ambient_temp_c'     => $data['ambient_temp_c'] ?? null,
                'module_temp_c'      => $data['module_temp_c'] ?? null,
                'inverter_breakdown' => $data['inverter_breakdown'] ?? null,
                'notes'              => $data['notes'] ?? null,
                'logged_by'          => $user?->id,
                'logged_by_name'     => $user?->name ?? 'O&M Admin',
            ])
        );

        $kpiService->evaluateUnderperformanceAlerts($plant, $log);

        return response()->json($log->load('plant:id,plant_code,name'), 201);
    }

    public function fetchSatellitePreview(Request $request, OmKpiService $kpiService)
    {
        $request->validate([
            'om_plant_id' => 'required|exists:om_plants,id',
            'log_date'    => 'required|date',
        ]);

        $plant = OmPlant::findOrFail($request->om_plant_id);
        if (!$plant->latitude || !$plant->longitude) {
            return response()->json(['message' => 'Plant latitude/longitude is not configured.'], 422);
        }

        $sat = $kpiService->fetchSatelliteIrradiance($plant, $request->log_date);
        if (!$sat) {
            return response()->json(['message' => 'Could not fetch satellite irradiance from Open-Meteo.'], 502);
        }

        return response()->json($sat);
    }

    public function bulkImport(Request $request, OmKpiService $kpiService)
    {
        $request->validate([
            'om_plant_id' => 'required|exists:om_plants,id',
            'file'        => 'required|file|mimes:csv,txt,xlsx,xls|max:10240',
        ]);

        $plant = OmPlant::findOrFail($request->om_plant_id);
        $file = $request->file('file');
        $ext = strtolower($file->getClientOriginalExtension());

        $rows = [];
        if (in_array($ext, ['xlsx', 'xls'], true) && class_exists(IOFactory::class)) {
            $rows = IOFactory::load($file->getRealPath())->getActiveSheet()->toArray(null, true, true, false);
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
        $imported = 0;
        $user = $request->user();

        DB::transaction(function () use ($rows, $headers, $plant, $kpiService, $user, &$imported) {
            foreach (array_slice($rows, 1) as $raw) {
                $row = [];
                foreach ($headers as $i => $col) {
                    $row[$col] = isset($raw[$i]) ? trim((string) $raw[$i]) : '';
                }
                if (empty($row['log_date']) || $row['exported_kwh'] === '') {
                    continue;
                }

                $computed = $kpiService->computeGenerationKpis($plant, [
                    'exported_kwh'          => (float) $row['exported_kwh'],
                    'expected_kwh'          => isset($row['expected_kwh']) && $row['expected_kwh'] !== '' ? (float) $row['expected_kwh'] : null,
                    'budget_kwh'            => isset($row['budget_kwh']) && $row['budget_kwh'] !== '' ? (float) $row['budget_kwh'] : null,
                    'poa_irradiance_kwh_m2' => isset($row['poa_irradiance_kwh_m2']) && $row['poa_irradiance_kwh_m2'] !== '' ? (float) $row['poa_irradiance_kwh_m2'] : null,
                    'daylight_hours'        => isset($row['daylight_hours']) && $row['daylight_hours'] !== '' ? (float) $row['daylight_hours'] : 12.0,
                    'grid_outage_hours'     => isset($row['grid_outage_hours']) && $row['grid_outage_hours'] !== '' ? (float) $row['grid_outage_hours'] : 0,
                    'plant_downtime_hours'  => isset($row['plant_downtime_hours']) && $row['plant_downtime_hours'] !== '' ? (float) $row['plant_downtime_hours'] : 0,
                ]);

                $log = OmGenerationLog::updateOrCreate(
                    ['om_plant_id' => $plant->id, 'log_date' => $row['log_date']],
                    array_merge($computed, [
                        'irradiance_source' => $row['irradiance_source'] ?: ($plant->irradiance_source ?? 'manual'),
                        'ambient_temp_c'    => isset($row['ambient_temp_c']) && $row['ambient_temp_c'] !== '' ? (float) $row['ambient_temp_c'] : null,
                        'notes'             => $row['notes'] ?? null,
                        'logged_by'         => $user?->id,
                        'logged_by_name'    => $user?->name ?? 'CSV Import',
                    ])
                );

                $kpiService->evaluateUnderperformanceAlerts($plant, $log);
                $imported++;
            }
        });

        return response()->json(['message' => "Imported {$imported} daily generation log(s).", 'imported' => $imported]);
    }

    public function downloadTemplate()
    {
        $headers = [
            'log_date', 'exported_kwh', 'poa_irradiance_kwh_m2', 'irradiance_source',
            'daylight_hours', 'grid_outage_hours', 'plant_downtime_hours', 'ambient_temp_c', 'notes',
        ];
        $sample = [
            [now()->subDays(2)->toDateString(), '215000', '5.45', 'pyranometer', '12', '0', '0', '31.5', 'Clear sky'],
            [now()->subDay()->toDateString(), '198400', '5.10', 'pyranometer', '12', '0.5', '0', '32.0', 'Brief CEB grid dip'],
        ];
        $csv = implode(',', $headers) . "\n";
        foreach ($sample as $r) {
            $csv .= implode(',', $r) . "\n";
        }
        return response($csv, 200, [
            'Content-Type'        => 'text/csv',
            'Content-Disposition' => 'attachment; filename="om_generation_import_template.csv"',
        ]);
    }

    public function destroy(OmGenerationLog $omGenerationLog)
    {
        $omGenerationLog->delete();
        return response()->json(['message' => 'Generation log deleted']);
    }
}
