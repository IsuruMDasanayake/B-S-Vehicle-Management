<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OmAlert extends Model
{
    protected $table = 'om_alerts';

    protected $fillable = [
        'om_plant_id', 'alert_type', 'severity', 'alert_date',
        'title', 'message', 'metric_value', 'threshold_value',
        'status', 'linked_work_order_id',
    ];

    protected $casts = [
        'alert_date'      => 'date:Y-m-d',
        'metric_value'    => 'float',
        'threshold_value' => 'float',
    ];

    public function plant(): BelongsTo
    {
        return $this->belongsTo(OmPlant::class, 'om_plant_id');
    }

    public function linkedWorkOrder(): BelongsTo
    {
        return $this->belongsTo(OmWorkOrder::class, 'linked_work_order_id');
    }
}
