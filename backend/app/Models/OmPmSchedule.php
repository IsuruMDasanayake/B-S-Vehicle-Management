<?php

namespace App\Models;

use Carbon\Carbon;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class OmPmSchedule extends Model
{
    protected $table = 'om_pm_schedules';

    protected $fillable = [
        'om_plant_id', 'om_pm_template_id', 'om_asset_id', 'title',
        'frequency', 'next_due_date', 'last_generated_date', 'last_completed_at',
        'lead_days', 'assigned_technician_link_id', 'is_active', 'notes',
    ];

    protected $casts = [
        'next_due_date'       => 'date:Y-m-d',
        'last_generated_date' => 'date:Y-m-d',
        'last_completed_at'   => 'datetime',
        'lead_days'           => 'integer',
        'is_active'           => 'boolean',
    ];

    public function calculateNextDate(?Carbon $from = null): Carbon
    {
        $base = $from ? $from->copy() : Carbon::parse($this->next_due_date);
        return match ($this->frequency) {
            'weekly'      => $base->addWeek(),
            'monthly'     => $base->addMonth(),
            'quarterly'   => $base->addMonths(3),
            'semi_annual' => $base->addMonths(6),
            'annual'      => $base->addYear(),
            default       => $base->addMonths(3),
        };
    }

    public function plant(): BelongsTo
    {
        return $this->belongsTo(OmPlant::class, 'om_plant_id');
    }

    public function template(): BelongsTo
    {
        return $this->belongsTo(OmPmTemplate::class, 'om_pm_template_id');
    }

    public function asset(): BelongsTo
    {
        return $this->belongsTo(OmAsset::class, 'om_asset_id');
    }

    public function assignedTechnicianLink(): BelongsTo
    {
        return $this->belongsTo(OmTechnicianLink::class, 'assigned_technician_link_id');
    }

    public function workOrders(): HasMany
    {
        return $this->hasMany(OmWorkOrder::class, 'om_pm_schedule_id');
    }
}
