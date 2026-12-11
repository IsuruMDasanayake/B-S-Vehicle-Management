<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OmWorkOrderPhoto extends Model
{
    protected $table = 'om_work_order_photos';

    protected $fillable = [
        'om_work_order_id',
        'stage',
        'file_path',
        'caption',
        'uploaded_by_name',
    ];

    protected $appends = ['url'];

    public function getUrlAttribute(): string
    {
        return asset('storage/' . ltrim($this->file_path, '/'));
    }

    public function workOrder(): BelongsTo
    {
        return $this->belongsTo(OmWorkOrder::class, 'om_work_order_id');
    }
}
