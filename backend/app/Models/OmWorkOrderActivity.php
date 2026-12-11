<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OmWorkOrderActivity extends Model
{
    protected $table = 'om_work_order_activities';

    protected $fillable = [
        'om_work_order_id',
        'actor_name',
        'actor_type',
        'actor_id',
        'action',
        'from_status',
        'to_status',
        'note',
        'meta',
    ];

    protected $casts = [
        'meta' => 'array',
    ];

    public function workOrder(): BelongsTo
    {
        return $this->belongsTo(OmWorkOrder::class, 'om_work_order_id');
    }
}
