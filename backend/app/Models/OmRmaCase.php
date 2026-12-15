<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OmRmaCase extends Model
{
    protected $table = 'om_rma_cases';

    protected $fillable = [
        'rma_number', 'om_plant_id', 'om_asset_id', 'om_work_order_id',
        'oem_name', 'claim_number', 'faulty_serial', 'replacement_serial',
        'failure_description', 'status', 'pause_sla',
        'claimed_at', 'dispatched_at', 'returned_at', 'notes', 'created_by',
    ];

    protected $casts = [
        'pause_sla'     => 'boolean',
        'claimed_at'    => 'date:Y-m-d',
        'dispatched_at' => 'date:Y-m-d',
        'returned_at'   => 'date:Y-m-d',
    ];

    public static function generateNumber(): string
    {
        $prefix = 'RMA-' . now()->format('Y') . '-';
        $n = self::where('rma_number', 'like', "{$prefix}%")->count() + 1;
        $num = $prefix . str_pad((string) $n, 4, '0', STR_PAD_LEFT);
        while (self::where('rma_number', $num)->exists()) {
            $n++;
            $num = $prefix . str_pad((string) $n, 4, '0', STR_PAD_LEFT);
        }
        return $num;
    }

    public function plant(): BelongsTo
    {
        return $this->belongsTo(OmPlant::class, 'om_plant_id');
    }

    public function asset(): BelongsTo
    {
        return $this->belongsTo(OmAsset::class, 'om_asset_id');
    }

    public function workOrder(): BelongsTo
    {
        return $this->belongsTo(OmWorkOrder::class, 'om_work_order_id');
    }
}
