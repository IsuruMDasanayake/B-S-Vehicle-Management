<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class OmContract extends Model
{
    protected $table = 'om_contracts';

    protected $fillable = [
        'contract_number', 'om_plant_id', 'client_name', 'contract_type',
        'start_date', 'end_date', 'annual_fee_lkr', 'billing_cycle',
        'guaranteed_availability_pct', 'penalty_rate_per_pct_lkr',
        'bonus_rate_per_pct_lkr', 'sla_matrix', 'exclusions',
        'status', 'notes', 'created_by',
    ];

    protected $casts = [
        'start_date'                  => 'date:Y-m-d',
        'end_date'                    => 'date:Y-m-d',
        'annual_fee_lkr'              => 'float',
        'guaranteed_availability_pct' => 'float',
        'penalty_rate_per_pct_lkr'    => 'float',
        'bonus_rate_per_pct_lkr'      => 'float',
        'sla_matrix'                  => 'array',
    ];

    public static function generateNumber(): string
    {
        $prefix = 'AMC-' . now()->format('Y') . '-';
        $n = self::where('contract_number', 'like', "{$prefix}%")->count() + 1;
        $num = $prefix . str_pad((string) $n, 4, '0', STR_PAD_LEFT);
        while (self::where('contract_number', $num)->exists()) {
            $n++;
            $num = $prefix . str_pad((string) $n, 4, '0', STR_PAD_LEFT);
        }
        return $num;
    }

    public function periodFeeLkr(): float
    {
        $divisor = match ($this->billing_cycle) {
            'monthly'     => 12,
            'quarterly'   => 4,
            'semi_annual' => 2,
            'annual'      => 1,
            default       => 12,
        };
        return round($this->annual_fee_lkr / $divisor, 2);
    }

    public function plant(): BelongsTo
    {
        return $this->belongsTo(OmPlant::class, 'om_plant_id');
    }

    public function invoices(): HasMany
    {
        return $this->hasMany(OmAmcInvoice::class, 'om_contract_id')->orderByDesc('billing_period_start');
    }
}
