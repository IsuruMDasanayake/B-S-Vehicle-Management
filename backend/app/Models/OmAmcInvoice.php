<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OmAmcInvoice extends Model
{
    protected $table = 'om_amc_invoices';

    protected $fillable = [
        'invoice_number', 'om_contract_id', 'om_plant_id',
        'billing_period_start', 'billing_period_end', 'due_date',
        'base_amount_lkr', 'sla_adjustment_lkr', 'tax_amount_lkr', 'total_amount_lkr',
        'achieved_availability_pct', 'status', 'paid_at', 'payment_reference',
        'notes', 'created_by',
    ];

    protected $casts = [
        'billing_period_start'      => 'date:Y-m-d',
        'billing_period_end'        => 'date:Y-m-d',
        'due_date'                  => 'date:Y-m-d',
        'base_amount_lkr'           => 'float',
        'sla_adjustment_lkr'        => 'float',
        'tax_amount_lkr'            => 'float',
        'total_amount_lkr'          => 'float',
        'achieved_availability_pct' => 'float',
        'paid_at'                   => 'datetime',
    ];

    public static function generateNumber(): string
    {
        $prefix = 'INV-OM-' . now()->format('Y') . '-';
        $n = self::where('invoice_number', 'like', "{$prefix}%")->count() + 1;
        $num = $prefix . str_pad((string) $n, 4, '0', STR_PAD_LEFT);
        while (self::where('invoice_number', $num)->exists()) {
            $n++;
            $num = $prefix . str_pad((string) $n, 4, '0', STR_PAD_LEFT);
        }
        return $num;
    }

    public function contract(): BelongsTo
    {
        return $this->belongsTo(OmContract::class, 'om_contract_id');
    }

    public function plant(): BelongsTo
    {
        return $this->belongsTo(OmPlant::class, 'om_plant_id');
    }
}
