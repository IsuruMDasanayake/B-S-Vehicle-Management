<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class OmPlant extends Model
{
    protected $table = 'om_plants';

    protected $fillable = [
        'plant_code',
        'name',
        'ownership_type',
        'solar_project_id',
        'solar_site_id',
        'client_name',
        'client_contact_name',
        'client_contact_phone',
        'client_contact_email',
        'client_user_id',
        'plant_type',
        'location_address',
        'district',
        'latitude',
        'longitude',
        'dc_capacity_kwp',
        'ac_capacity_kw',
        'grid_utility',
        'grid_connection_type',
        'tariff_lkr_per_kwh',
        'cod_date',
        'handover_date',
        'design_pr',
        'expected_annual_yield_mwh',
        'inverter_brand',
        'monitoring_portal_type',
        'monitoring_portal_url',
        'monitoring_station_id',
        'has_weather_station',
        'has_pyranometer',
        'irradiance_source',
        'contract_type',
        'guaranteed_availability_pct',
        'annual_om_fee_lkr',
        'sla_config',
        'status',
        'notes',
        'created_by',
    ];

    protected $casts = [
        'latitude'                    => 'float',
        'longitude'                   => 'float',
        'dc_capacity_kwp'             => 'float',
        'ac_capacity_kw'              => 'float',
        'tariff_lkr_per_kwh'          => 'float',
        'design_pr'                   => 'float',
        'expected_annual_yield_mwh'   => 'float',
        'guaranteed_availability_pct' => 'float',
        'annual_om_fee_lkr'           => 'float',
        'has_weather_station'         => 'boolean',
        'has_pyranometer'             => 'boolean',
        'sla_config'                  => 'array',
        'cod_date'                    => 'date:Y-m-d',
        'handover_date'               => 'date:Y-m-d',
    ];

    public const DEFAULT_SLA = [
        'P1' => ['response_hours' => 4,  'resolution_hours' => 24],
        'P2' => ['response_hours' => 24, 'resolution_hours' => 72],
        'P3' => ['response_hours' => 48, 'resolution_hours' => 168],
        'P4' => ['response_hours' => 168, 'resolution_hours' => 720],
    ];

    public const HANDOVER_CHECKLIST = [
        ['key' => 'as_built_drawing', 'category' => 'as_built_drawing', 'title' => 'As-Built Civil & Mechanical Drawings'],
        ['key' => 'sld',              'category' => 'sld',              'title' => 'Single Line Diagrams (DC & AC / MV)'],
        ['key' => 'string_layout',    'category' => 'string_layout',    'title' => 'PV Array & String Layout Map'],
        ['key' => 'insulation_test',  'category' => 'test_report',      'title' => 'Insulation Resistance & Polarity Test Reports'],
        ['key' => 'voc_isc_test',     'category' => 'test_report',      'title' => 'String Voc / Isc Commissioning Test Sheets'],
        ['key' => 'iv_curve',         'category' => 'iv_curve',         'title' => 'Baseline I-V Curve Commissioning Traces'],
        ['key' => 'oem_manuals',      'category' => 'oem_manual',       'title' => 'OEM Operation & Maintenance Manuals (Inverter / Transformer / Modules)'],
        ['key' => 'warranty_certs',   'category' => 'warranty_cert',    'title' => 'Equipment Warranty Certificates (Modules, Inverters, Transformers)'],
        ['key' => 'utility_approval', 'category' => 'utility_approval', 'title' => 'CEB / LECO Grid Connection & Commissioning Approval'],
        ['key' => 'handover_cert',    'category' => 'handover_cert',    'title' => 'Signed Commissioning & O&M Handover Certificate'],
    ];

    public function getSlaForSeverity(string $severity): array
    {
        $custom = $this->sla_config[$severity] ?? null;
        $default = self::DEFAULT_SLA[$severity] ?? self::DEFAULT_SLA['P3'];

        return [
            'response_hours'   => (int) ($custom['response_hours'] ?? $default['response_hours']),
            'resolution_hours' => (int) ($custom['resolution_hours'] ?? $default['resolution_hours']),
        ];
    }

    public static function generatePlantCode(): string
    {
        $lastId = (int) (self::max('id') ?? 0) + 1;
        $code = 'OM-' . str_pad((string) $lastId, 3, '0', STR_PAD_LEFT);
        while (self::where('plant_code', $code)->exists()) {
            $lastId++;
            $code = 'OM-' . str_pad((string) $lastId, 3, '0', STR_PAD_LEFT);
        }
        return $code;
    }

    public function solarProject(): BelongsTo
    {
        return $this->belongsTo(SolarProject::class, 'solar_project_id');
    }

    public function solarSite(): BelongsTo
    {
        return $this->belongsTo(SolarSite::class, 'solar_site_id');
    }

    public function clientUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'client_user_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function assets(): HasMany
    {
        return $this->hasMany(OmAsset::class, 'om_plant_id');
    }

    public function documents(): HasMany
    {
        return $this->hasMany(OmPlantDocument::class, 'om_plant_id');
    }

    public function workOrders(): HasMany
    {
        return $this->hasMany(OmWorkOrder::class, 'om_plant_id');
    }

    public function pmSchedules(): HasMany
    {
        return $this->hasMany(OmPmSchedule::class, 'om_plant_id');
    }

    public function generationLogs(): HasMany
    {
        return $this->hasMany(OmGenerationLog::class, 'om_plant_id')->orderByDesc('log_date');
    }

    public function cleaningLogs(): HasMany
    {
        return $this->hasMany(OmCleaningLog::class, 'om_plant_id')->orderByDesc('cleaning_date');
    }

    public function alerts(): HasMany
    {
        return $this->hasMany(OmAlert::class, 'om_plant_id')->orderByDesc('alert_date');
    }

    public function technicianLinks(): BelongsToMany
    {
        return $this->belongsToMany(
            OmTechnicianLink::class,
            'om_technician_link_plants',
            'om_plant_id',
            'om_technician_link_id'
        )->withTimestamps();
    }
}
