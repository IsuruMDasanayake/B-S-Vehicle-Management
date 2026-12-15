<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class OmSparePart extends Model
{
    protected $table = 'om_spare_parts';

    protected $fillable = [
        'part_code', 'name', 'category', 'om_plant_id', 'location', 'unit',
        'stock_qty', 'min_stock_qty', 'max_stock_qty', 'unit_cost_lkr',
        'is_critical', 'supplier', 'part_number', 'notes',
    ];

    protected $casts = [
        'stock_qty'     => 'float',
        'min_stock_qty' => 'float',
        'max_stock_qty' => 'float',
        'unit_cost_lkr' => 'float',
        'is_critical'   => 'boolean',
    ];

    protected $appends = ['is_low_stock', 'stock_value_lkr'];

    public function getIsLowStockAttribute(): bool
    {
        return $this->stock_qty <= $this->min_stock_qty;
    }

    public function getStockValueLkrAttribute(): float
    {
        return round($this->stock_qty * $this->unit_cost_lkr, 2);
    }

    public function plant(): BelongsTo
    {
        return $this->belongsTo(OmPlant::class, 'om_plant_id');
    }

    public function movements(): HasMany
    {
        return $this->hasMany(OmSpareMovement::class, 'om_spare_part_id')->orderByDesc('created_at');
    }
}
