<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OmWorkOrderChecklist extends Model
{
    protected $table = 'om_work_order_checklist';

    protected $fillable = [
        'om_work_order_id', 'om_pm_template_item_id', 'sort_order', 'title',
        'input_type', 'unit', 'min_value', 'max_value', 'is_photo_required',
        'result', 'measured_value', 'is_out_of_range', 'remarks', 'photo_path',
        'linked_corrective_wo_id', 'checked_by_name', 'checked_at',
    ];

    protected $casts = [
        'sort_order'        => 'integer',
        'min_value'         => 'float',
        'max_value'         => 'float',
        'measured_value'    => 'float',
        'is_photo_required' => 'boolean',
        'is_out_of_range'   => 'boolean',
        'checked_at'        => 'datetime',
    ];

    protected $appends = ['photo_url'];

    public function getPhotoUrlAttribute(): ?string
    {
        return $this->photo_path ? asset('storage/' . ltrim($this->photo_path, '/')) : null;
    }

    public function workOrder(): BelongsTo
    {
        return $this->belongsTo(OmWorkOrder::class, 'om_work_order_id');
    }

    public function linkedCorrectiveWorkOrder(): BelongsTo
    {
        return $this->belongsTo(OmWorkOrder::class, 'linked_corrective_wo_id');
    }
}
