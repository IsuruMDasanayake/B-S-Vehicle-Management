<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OmCleaningLog extends Model
{
    protected $table = 'om_cleaning_logs';

    protected $fillable = [
        'om_plant_id', 'cleaning_date', 'blocks_cleaned', 'coverage_pct',
        'method', 'water_used_litres', 'water_tds_ppm', 'crew_name', 'crew_size',
        'cost_lkr', 'pre_cleaning_pr', 'post_cleaning_pr', 'soiling_loss_pct',
        'before_photo_path', 'after_photo_path', 'notes', 'logged_by',
    ];

    protected $casts = [
        'cleaning_date'     => 'date:Y-m-d',
        'coverage_pct'      => 'float',
        'water_used_litres' => 'float',
        'water_tds_ppm'     => 'float',
        'crew_size'         => 'integer',
        'cost_lkr'          => 'float',
        'pre_cleaning_pr'   => 'float',
        'post_cleaning_pr'  => 'float',
        'soiling_loss_pct'  => 'float',
    ];

    protected $appends = ['before_photo_url', 'after_photo_url'];

    public function getBeforePhotoUrlAttribute(): ?string
    {
        return $this->before_photo_path ? asset('storage/' . ltrim($this->before_photo_path, '/')) : null;
    }

    public function getAfterPhotoUrlAttribute(): ?string
    {
        return $this->after_photo_path ? asset('storage/' . ltrim($this->after_photo_path, '/')) : null;
    }

    public function plant(): BelongsTo
    {
        return $this->belongsTo(OmPlant::class, 'om_plant_id');
    }
}
