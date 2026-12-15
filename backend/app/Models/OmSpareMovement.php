<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OmSpareMovement extends Model
{
    protected $table = 'om_spare_movements';

    protected $fillable = [
        'om_spare_part_id', 'om_plant_id', 'om_work_order_id', 'movement_type',
        'quantity', 'unit_cost_lkr', 'total_cost_lkr', 'reference', 'notes', 'created_by',
    ];

    protected $casts = [
        'quantity'       => 'float',
        'unit_cost_lkr'  => 'float',
        'total_cost_lkr' => 'float',
    ];

    public function sparePart(): BelongsTo
    {
        return $this->belongsTo(OmSparePart::class, 'om_spare_part_id');
    }

    public function plant(): BelongsTo
    {
        return $this->belongsTo(OmPlant::class, 'om_plant_id');
    }

    public function workOrder(): BelongsTo
    {
        return $this->belongsTo(OmWorkOrder::class, 'om_work_order_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
