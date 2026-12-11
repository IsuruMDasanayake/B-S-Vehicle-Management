<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class OmAsset extends Model
{
    protected $table = 'om_assets';

    protected $fillable = [
        'om_plant_id',
        'parent_id',
        'asset_code',
        'name',
        'asset_type',
        'make',
        'model',
        'serial_number',
        'rated_capacity_kw',
        'install_date',
        'warranty_start_date',
        'warranty_end_date',
        'supplier',
        'qr_token',
        'status',
        'specs',
        'notes',
    ];

    protected $casts = [
        'rated_capacity_kw'   => 'float',
        'install_date'        => 'date:Y-m-d',
        'warranty_start_date' => 'date:Y-m-d',
        'warranty_end_date'   => 'date:Y-m-d',
        'specs'               => 'array',
    ];

    public const ASSET_TYPES = [
        'block'           => 'Block / Array Block',
        'zone'            => 'Zone / Sub-Array',
        'inverter'        => 'Inverter',
        'combiner_box'    => 'DC Combiner Box',
        'mppt'            => 'MPPT Input',
        'string'          => 'PV String',
        'transformer'     => 'Transformer',
        'mv_switchgear'   => 'MV Switchgear',
        'weather_station' => 'Weather Station',
        'pyranometer'     => 'Pyranometer',
        'meter'           => 'Energy Meter',
        'cctv'            => 'CCTV / Security',
        'fence'           => 'Perimeter Fence / Civil',
        'bop_other'       => 'BOP / Other Equipment',
    ];

    protected static function booted(): void
    {
        static::creating(function (OmAsset $asset) {
            if (empty($asset->qr_token)) {
                $asset->qr_token = 'AST-' . strtoupper(Str::random(16));
            }
        });
    }

    public function plant(): BelongsTo
    {
        return $this->belongsTo(OmPlant::class, 'om_plant_id');
    }

    public function parent(): BelongsTo
    {
        return $this->belongsTo(OmAsset::class, 'parent_id');
    }

    public function children(): HasMany
    {
        return $this->hasMany(OmAsset::class, 'parent_id')->orderBy('asset_code');
    }

    public function workOrders(): HasMany
    {
        return $this->hasMany(OmWorkOrder::class, 'om_asset_id')->orderByDesc('reported_at');
    }
}
