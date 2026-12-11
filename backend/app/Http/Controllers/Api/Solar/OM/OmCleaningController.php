<?php

namespace App\Http\Controllers\Api\Solar\OM;

use App\Http\Controllers\Controller;
use App\Models\OmCleaningLog;
use App\Models\OmPlant;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class OmCleaningController extends Controller
{
    public function index(Request $request)
    {
        $query = OmCleaningLog::with('plant:id,plant_code,name,district,dc_capacity_kwp');
        if ($request->filled('om_plant_id')) {
            $query->where('om_plant_id', $request->om_plant_id);
        }
        $logs = $query->orderByDesc('cleaning_date')->limit(200)->get();

        // Cleaning due status per plant (30-day cycle baseline for dusty dry zones like Hambantota)
        $plants = OmPlant::where('status', 'in_om')->get();
        $recommendations = $plants->map(function (OmPlant $p) {
            $last = OmCleaningLog::where('om_plant_id', $p->id)->orderByDesc('cleaning_date')->first();
            $daysSince = $last ? Carbon::parse($last->cleaning_date)->diffInDays(now()) : null;
            $status = 'ok';
            if ($daysSince === null || $daysSince >= 30) {
                $status = 'due';
            } elseif ($daysSince >= 21) {
                $status = 'soon';
            }
            return [
                'om_plant_id'       => $p->id,
                'plant_code'        => $p->plant_code,
                'plant_name'        => $p->name,
                'district'          => $p->district,
                'last_cleaned_date' => $last?->cleaning_date?->toDateString(),
                'days_since_clean'  => $daysSince,
                'last_soiling_loss' => $last?->soiling_loss_pct,
                'status'            => $status,
            ];
        })->values();

        return response()->json([
            'logs'            => $logs,
            'recommendations' => $recommendations,
        ]);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'om_plant_id'       => 'required|exists:om_plants,id',
            'cleaning_date'     => 'required|date',
            'blocks_cleaned'    => 'nullable|string|max:255',
            'coverage_pct'      => 'nullable|numeric|min:0|max:100',
            'method'            => 'required|in:manual_water,dry_brush,robot,rain_assisted',
            'water_used_litres' => 'nullable|numeric|min:0',
            'water_tds_ppm'     => 'nullable|numeric|min:0',
            'crew_name'         => 'nullable|string|max:255',
            'crew_size'         => 'nullable|integer|min:1',
            'cost_lkr'          => 'nullable|numeric|min:0',
            'pre_cleaning_pr'   => 'nullable|numeric|min:0|max:100',
            'post_cleaning_pr'  => 'nullable|numeric|min:0|max:100',
            'soiling_loss_pct'  => 'nullable|numeric|min:0|max:100',
            'notes'             => 'nullable|string',
            'before_photo'      => 'nullable|image|max:10240',
            'after_photo'       => 'nullable|image|max:10240',
        ]);

        $beforePath = $request->hasFile('before_photo')
            ? $request->file('before_photo')->store("solar/om/cleaning/{$data['om_plant_id']}", 'public')
            : null;
        $afterPath = $request->hasFile('after_photo')
            ? $request->file('after_photo')->store("solar/om/cleaning/{$data['om_plant_id']}", 'public')
            : null;

        $soilingLoss = $data['soiling_loss_pct'] ?? null;
        if ($soilingLoss === null && isset($data['pre_cleaning_pr'], $data['post_cleaning_pr'])) {
            $soilingLoss = round(max(0, (float) $data['post_cleaning_pr'] - (float) $data['pre_cleaning_pr']), 2);
        }

        $log = OmCleaningLog::create([
            'om_plant_id'       => $data['om_plant_id'],
            'cleaning_date'     => $data['cleaning_date'],
            'blocks_cleaned'    => $data['blocks_cleaned'] ?? null,
            'coverage_pct'      => $data['coverage_pct'] ?? 100,
            'method'            => $data['method'],
            'water_used_litres' => $data['water_used_litres'] ?? null,
            'water_tds_ppm'     => $data['water_tds_ppm'] ?? null,
            'crew_name'         => $data['crew_name'] ?? null,
            'crew_size'         => $data['crew_size'] ?? null,
            'cost_lkr'          => $data['cost_lkr'] ?? 0,
            'pre_cleaning_pr'   => $data['pre_cleaning_pr'] ?? null,
            'post_cleaning_pr'  => $data['post_cleaning_pr'] ?? null,
            'soiling_loss_pct'  => $soilingLoss,
            'before_photo_path' => $beforePath,
            'after_photo_path'  => $afterPath,
            'notes'             => $data['notes'] ?? null,
            'logged_by'         => $request->user()?->id,
        ]);

        return response()->json($log->load('plant:id,plant_code,name'), 201);
    }

    public function destroy(OmCleaningLog $omCleaningLog)
    {
        if ($omCleaningLog->before_photo_path) {
            Storage::disk('public')->delete($omCleaningLog->before_photo_path);
        }
        if ($omCleaningLog->after_photo_path) {
            Storage::disk('public')->delete($omCleaningLog->after_photo_path);
        }
        $omCleaningLog->delete();
        return response()->json(['message' => 'Cleaning log deleted']);
    }
}
