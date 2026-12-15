<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OmInspectionFinding extends Model
{
    protected $table = 'om_inspection_findings';

    protected $fillable = [
        'om_inspection_id', 'om_asset_id', 'finding_type', 'severity',
        'location_ref', 'measured_value', 'measured_unit', 'delta_temp_c',
        'description', 'photo_path', 'linked_work_order_id', 'status',
    ];

    protected $casts = [
        'measured_value' => 'float',
        'delta_temp_c'   => 'float',
    ];

    protected $appends = ['photo_url'];

    public function getPhotoUrlAttribute(): ?string
    {
        return $this->photo_path ? asset('storage/' . ltrim($this->photo_path, '/')) : null;
    }

    public function inspection(): BelongsTo
    {
        return $this->belongsTo(OmInspection::class, 'om_inspection_id');
    }

    public function asset(): BelongsTo
    {
        return $this->belongsTo(OmAsset::class, 'om_asset_id');
    }

    public function linkedWorkOrder(): BelongsTo
    {
        return $this->belongsTo(OmWorkOrder::class, 'linked_work_order_id');
    }
}
