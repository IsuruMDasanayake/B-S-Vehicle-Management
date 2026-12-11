<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OmGenerationLog extends Model
{
    protected $table = 'om_generation_logs';

    protected $fillable = [
        'om_plant_id', 'log_date', 'exported_kwh', 'expected_kwh', 'budget_kwh',
        'poa_irradiance_kwh_m2', 'irradiance_source', 'ambient_temp_c', 'module_temp_c',
        'daylight_hours', 'grid_outage_hours', 'plant_downtime_hours',
        'specific_yield', 'performance_ratio', 'technical_availability',
        'contractual_availability', 'lost_kwh', 'lost_lkr',
        'inverter_breakdown', 'notes', 'logged_by', 'logged_by_name',
    ];

    protected $casts = [
        'log_date'                 => 'date:Y-m-d',
        'exported_kwh'             => 'float',
        'expected_kwh'             => 'float',
        'budget_kwh'               => 'float',
        'poa_irradiance_kwh_m2'    => 'float',
        'ambient_temp_c'           => 'float',
        'module_temp_c'            => 'float',
        'daylight_hours'           => 'float',
        'grid_outage_hours'        => 'float',
        'plant_downtime_hours'     => 'float',
        'specific_yield'           => 'float',
        'performance_ratio'        => 'float',
        'technical_availability'   => 'float',
        'contractual_availability' => 'float',
        'lost_kwh'                 => 'float',
        'lost_lkr'                 => 'float',
        'inverter_breakdown'       => 'array',
    ];

    public function plant(): BelongsTo
    {
        return $this->belongsTo(OmPlant::class, 'om_plant_id');
    }
}
