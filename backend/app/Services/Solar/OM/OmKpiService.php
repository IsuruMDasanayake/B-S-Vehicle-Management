<?php

namespace App\Services\Solar\OM;

use App\Models\OmAlert;
use App\Models\OmGenerationLog;
use App\Models\OmPlant;
use Carbon\Carbon;
use Illuminate\Support\Facades\Http;

class OmKpiService
{
    /**
     * Compute IEC 61724-1 daily KPIs for a plant generation log.
     */
    public function computeGenerationKpis(OmPlant $plant, array $input): array
    {
        $dcKwp = (float) ($plant->dc_capacity_kwp ?? 0);
        $designPr = (float) ($plant->design_pr ?? 80.0);
        $tariff = (float) ($plant->tariff_lkr_per_kwh ?? 0);

        $exportedKwh = (float) ($input['exported_kwh'] ?? 0);
        $poa = isset($input['poa_irradiance_kwh_m2']) && $input['poa_irradiance_kwh_m2'] !== '' && $input['poa_irradiance_kwh_m2'] !== null
            ? (float) $input['poa_irradiance_kwh_m2']
            : null;

        $daylightHours = max(1.0, (float) ($input['daylight_hours'] ?? 12.0));
        $gridOutageHours = max(0.0, (float) ($input['grid_outage_hours'] ?? 0));
        $plantDowntimeHours = max(0.0, (float) ($input['plant_downtime_hours'] ?? 0));

        // 1. Specific Yield (kWh / kWp)
        $specificYield = $dcKwp > 0 ? round($exportedKwh / $dcKwp, 3) : 0;

        // 2. Expected Generation & Performance Ratio (PR %)
        $expectedKwh = isset($input['expected_kwh']) && $input['expected_kwh'] !== '' && $input['expected_kwh'] !== null
            ? (float) $input['expected_kwh']
            : null;

        $pr = null;
        if ($poa !== null && $poa > 0 && $dcKwp > 0) {
            // Theoretical STC energy = P_dc * (H_poa / G_stc) where G_stc = 1 kW/m²
            $theoreticalKwh = $dcKwp * $poa;
            $pr = round(min(115.0, ($exportedKwh / $theoreticalKwh) * 100), 2);
            if ($expectedKwh === null) {
                $expectedKwh = round($theoreticalKwh * ($designPr / 100), 2);
            }
        }

        // 3. Budget (P50) daily kWh fallback from expected_annual_yield_mwh
        $budgetKwh = isset($input['budget_kwh']) && $input['budget_kwh'] !== '' && $input['budget_kwh'] !== null
            ? (float) $input['budget_kwh']
            : ($plant->expected_annual_yield_mwh ? round(((float) $plant->expected_annual_yield_mwh * 1000) / 365, 2) : null);

        // 4. Technical & Contractual Availability (%)
        $totalDowntime = min($daylightHours, $gridOutageHours + $plantDowntimeHours);
        $contractualDowntime = min($daylightHours, $plantDowntimeHours); // Excludes grid outage

        $techAvail = round(max(0, (($daylightHours - $totalDowntime) / $daylightHours) * 100), 2);
        $contractAvail = round(max(0, (($daylightHours - $contractualDowntime) / $daylightHours) * 100), 2);

        // 5. Lost Energy (kWh) & Lost Revenue (LKR)
        $lostKwh = 0.0;
        if ($expectedKwh !== null && $expectedKwh > $exportedKwh) {
            $lostKwh = round($expectedKwh - $exportedKwh, 2);
        } elseif ($totalDowntime > 0 && $dcKwp > 0) {
            $lostKwh = round($dcKwp * $totalDowntime * 0.45, 2);
        }
        $lostLkr = round($lostKwh * $tariff, 2);

        return [
            'exported_kwh'             => $exportedKwh,
            'expected_kwh'             => $expectedKwh,
            'budget_kwh'               => $budgetKwh,
            'poa_irradiance_kwh_m2'    => $poa,
            'daylight_hours'           => $daylightHours,
            'grid_outage_hours'        => $gridOutageHours,
            'plant_downtime_hours'     => $plantDowntimeHours,
            'specific_yield'           => $specificYield,
            'performance_ratio'        => $pr,
            'technical_availability'   => $techAvail,
            'contractual_availability' => $contractAvail,
            'lost_kwh'                 => $lostKwh,
            'lost_lkr'                 => $lostLkr,
        ];
    }

    /**
     * Fetch free daily satellite irradiance (kWh/m²) from Open-Meteo for a plant's coordinates & date.
     */
    public function fetchSatelliteIrradiance(OmPlant $plant, string $date): ?array
    {
        if (!$plant->latitude || !$plant->longitude) {
            return null;
        }

        $targetDate = Carbon::parse($date)->toDateString();
        $isHistorical = Carbon::parse($targetDate)->lt(now()->subDays(2));

        $endpoint = $isHistorical
            ? 'https://archive-api.open-meteo.com/v1/archive'
            : 'https://api.open-meteo.com/v1/forecast';

        try {
            $resp = Http::timeout(8)->get($endpoint, [
                'latitude'   => $plant->latitude,
                'longitude'  => $plant->longitude,
                'start_date' => $targetDate,
                'end_date'   => $targetDate,
                'daily'      => 'shortwave_radiation_sum,temperature_2m_max',
                'timezone'   => 'Asia/Colombo',
            ]);

            if (!$resp->successful()) {
                return null;
            }

            $daily = $resp->json('daily');
            $mjPerM2 = $daily['shortwave_radiation_sum'][0] ?? null;
            $tempMax = $daily['temperature_2m_max'][0] ?? null;

            if ($mjPerM2 === null) {
                return null;
            }

            // 1 kWh/m² = 3.6 MJ/m²
            $kwhPerM2 = round(((float) $mjPerM2) / 3.6, 3);

            return [
                'poa_irradiance_kwh_m2' => $kwhPerM2,
                'ambient_temp_c'        => $tempMax !== null ? round((float) $tempMax, 1) : null,
                'irradiance_source'     => 'satellite',
            ];
        } catch (\Throwable $e) {
            return null;
        }
    }

    /**
     * Evaluate underperformance rules after saving a generation log.
     */
    public function evaluateUnderperformanceAlerts(OmPlant $plant, OmGenerationLog $log): void
    {
        $logDate = Carbon::parse($log->log_date)->toDateString();

        // Rule 1: Zero generation on a sunny day (POA >= 2.0 kWh/m²)
        if ($log->exported_kwh <= 0 && ($log->poa_irradiance_kwh_m2 === null || $log->poa_irradiance_kwh_m2 >= 2.0)) {
            OmAlert::updateOrCreate(
                [
                    'om_plant_id' => $plant->id,
                    'alert_type'  => 'zero_generation',
                    'alert_date'  => $logDate,
                ],
                [
                    'severity'        => 'critical',
                    'title'           => "{$plant->name}: Zero Generation Recorded",
                    'message'         => "Exported energy was 0 kWh on {$logDate} despite available irradiance.",
                    'metric_value'    => 0,
                    'threshold_value' => 1,
                    'status'          => 'open',
                ]
            );
        }

        // Rule 2: Low PR (< 70%) for 2 consecutive days
        if ($log->performance_ratio !== null && $log->performance_ratio < 70.0) {
            $prevDate = Carbon::parse($logDate)->subDay()->toDateString();
            $prevLog = OmGenerationLog::where('om_plant_id', $plant->id)
                ->where('log_date', $prevDate)
                ->first();

            if ($prevLog && $prevLog->performance_ratio !== null && $prevLog->performance_ratio < 70.0) {
                OmAlert::updateOrCreate(
                    [
                        'om_plant_id' => $plant->id,
                        'alert_type'  => 'low_pr',
                        'alert_date'  => $logDate,
                    ],
                    [
                        'severity'        => $log->performance_ratio < 55.0 ? 'critical' : 'warning',
                        'title'           => "{$plant->name}: Low Performance Ratio ({$log->performance_ratio}%)",
                        'message'         => "PR has been below 70% for 2 consecutive days ({$prevDate}: {$prevLog->performance_ratio}%, {$logDate}: {$log->performance_ratio}%).",
                        'metric_value'    => $log->performance_ratio,
                        'threshold_value' => 70.0,
                        'status'          => 'open',
                    ]
                );
            }
        }

        // Rule 3: Contractual Availability below plant guarantee
        $guaranteed = (float) ($plant->guaranteed_availability_pct ?? 98.0);
        if ($log->contractual_availability < $guaranteed) {
            OmAlert::updateOrCreate(
                [
                    'om_plant_id' => $plant->id,
                    'alert_type'  => 'availability_drop',
                    'alert_date'  => $logDate,
                ],
                [
                    'severity'        => $log->contractual_availability < ($guaranteed - 5) ? 'critical' : 'warning',
                    'title'           => "{$plant->name}: Contractual Availability Drop ({$log->contractual_availability}%)",
                    'message'         => "Contractual availability ({$log->contractual_availability}%) fell below target ({$guaranteed}%) on {$logDate}.",
                    'metric_value'    => $log->contractual_availability,
                    'threshold_value' => $guaranteed,
                    'status'          => 'open',
                ]
            );
        }
    }
}
