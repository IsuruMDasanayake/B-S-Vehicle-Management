<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class OmInspection extends Model
{
    protected $table = 'om_inspections';

    protected $fillable = [
        'inspection_number', 'om_plant_id', 'inspection_type', 'inspection_date',
        'inspector_name', 'irradiance_w_m2', 'ambient_temp_c', 'summary_metric',
        'summary_unit', 'overall_result', 'report_file_path', 'notes', 'created_by',
    ];

    protected $casts = [
        'inspection_date' => 'date:Y-m-d',
        'irradiance_w_m2' => 'float',
        'ambient_temp_c'  => 'float',
        'summary_metric'  => 'float',
    ];

    protected $appends = ['report_file_url'];

    public function getReportFileUrlAttribute(): ?string
    {
        return $this->report_file_path ? asset('storage/' . ltrim($this->report_file_path, '/')) : null;
    }

    public static function generateNumber(): string
    {
        $prefix = 'INS-' . now()->format('Y') . '-';
        $n = self::where('inspection_number', 'like', "{$prefix}%")->count() + 1;
        $num = $prefix . str_pad((string) $n, 4, '0', STR_PAD_LEFT);
        while (self::where('inspection_number', $num)->exists()) {
            $n++;
            $num = $prefix . str_pad((string) $n, 4, '0', STR_PAD_LEFT);
        }
        return $num;
    }

    public function plant(): BelongsTo
    {
        return $this->belongsTo(OmPlant::class, 'om_plant_id');
    }

    public function findings(): HasMany
    {
        return $this->hasMany(OmInspectionFinding::class, 'om_inspection_id')->orderByDesc('id');
    }
}
