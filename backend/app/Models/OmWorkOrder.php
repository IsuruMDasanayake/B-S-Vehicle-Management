<?php

namespace App\Models;

use Carbon\Carbon;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class OmWorkOrder extends Model
{
    protected $table = 'om_work_orders';

    protected $fillable = [
        'wo_number',
        'om_plant_id',
        'om_asset_id',
        'om_pm_schedule_id',
        'type',
        'severity',
        'status',
        'title',
        'description',
        'fault_category',
        'root_cause',
        'resolution_summary',
        'affected_capacity_kwp',
        'is_grid_outage',
        'is_excluded_from_sla',
        'assigned_technician_link_id',
        'assigned_user_id',
        'reported_by_user_id',
        'reported_by_name',
        'reported_at',
        'due_date',
        'acknowledged_at',
        'assigned_at',
        'checked_in_at',
        'on_hold_at',
        'resolved_at',
        'closed_at',
        'sla_response_hours',
        'sla_resolution_hours',
        'sla_response_due_at',
        'sla_resolution_due_at',
        'sla_response_breached',
        'sla_resolution_breached',
        'downtime_minutes',
        'estimated_lost_kwh',
        'estimated_lost_lkr',
        'requires_loto',
        'loto_confirmed',
        'loto_confirmed_at',
        'ppe_confirmed',
        'checkin_lat',
        'checkin_lng',
        'checkout_lat',
        'checkout_lng',
        'client_signoff_name',
        'client_signoff_at',
    ];

    protected $casts = [
        'affected_capacity_kwp'   => 'float',
        'is_grid_outage'          => 'boolean',
        'is_excluded_from_sla'    => 'boolean',
        'sla_response_hours'      => 'integer',
        'sla_resolution_hours'    => 'integer',
        'sla_response_breached'   => 'boolean',
        'sla_resolution_breached' => 'boolean',
        'downtime_minutes'        => 'integer',
        'estimated_lost_kwh'      => 'float',
        'estimated_lost_lkr'      => 'float',
        'requires_loto'           => 'boolean',
        'loto_confirmed'          => 'boolean',
        'ppe_confirmed'           => 'boolean',
        'checkin_lat'             => 'float',
        'checkin_lng'             => 'float',
        'checkout_lat'            => 'float',
        'checkout_lng'            => 'float',
        'reported_at'             => 'datetime',
        'due_date'                => 'date:Y-m-d',
        'acknowledged_at'         => 'datetime',
        'assigned_at'             => 'datetime',
        'checked_in_at'           => 'datetime',
        'on_hold_at'              => 'datetime',
        'resolved_at'             => 'datetime',
        'closed_at'               => 'datetime',
        'sla_response_due_at'     => 'datetime',
        'sla_resolution_due_at'   => 'datetime',
        'loto_confirmed_at'       => 'datetime',
        'client_signoff_at'       => 'datetime',
    ];

    protected $appends = [
        'is_sla_response_overdue',
        'is_sla_resolution_overdue',
        'response_time_minutes',
        'resolution_time_minutes',
    ];

    public const VALID_TRANSITIONS = [
        'open'         => ['acknowledged', 'assigned', 'on_site'],
        'acknowledged' => ['assigned', 'on_site', 'on_hold'],
        'assigned'     => ['on_site', 'on_hold', 'acknowledged'],
        'on_site'      => ['on_hold', 'resolved'],
        'on_hold'      => ['on_site', 'assigned', 'resolved'],
        'resolved'     => ['closed', 'on_site'],
        'closed'       => [],
    ];

    public static function generateWoNumber(): string
    {
        $year = now()->format('Y');
        $prefix = "WO-{$year}-";
        $count = self::where('wo_number', 'like', "{$prefix}%")->count() + 1;
        $num = $prefix . str_pad((string) $count, 4, '0', STR_PAD_LEFT);
        while (self::where('wo_number', $num)->exists()) {
            $count++;
            $num = $prefix . str_pad((string) $count, 4, '0', STR_PAD_LEFT);
        }
        return $num;
    }

    public function getIsSlaResponseOverdueAttribute(): bool
    {
        if ($this->is_excluded_from_sla || !$this->sla_response_due_at) {
            return false;
        }
        if ($this->sla_response_breached) {
            return true;
        }
        if ($this->acknowledged_at) {
            return $this->acknowledged_at->gt($this->sla_response_due_at);
        }
        return now()->gt($this->sla_response_due_at);
    }

    public function getIsSlaResolutionOverdueAttribute(): bool
    {
        if ($this->is_excluded_from_sla || !$this->sla_resolution_due_at) {
            return false;
        }
        if ($this->sla_resolution_breached) {
            return true;
        }
        if ($this->resolved_at) {
            return $this->resolved_at->gt($this->sla_resolution_due_at);
        }
        if ($this->status === 'closed') {
            return false;
        }
        return now()->gt($this->sla_resolution_due_at);
    }

    public function getResponseTimeMinutesAttribute(): ?int
    {
        if (!$this->reported_at || !$this->acknowledged_at) {
            return null;
        }
        return (int) $this->reported_at->diffInMinutes($this->acknowledged_at);
    }

    public function getResolutionTimeMinutesAttribute(): ?int
    {
        if (!$this->reported_at || !$this->resolved_at) {
            return null;
        }
        return (int) $this->reported_at->diffInMinutes($this->resolved_at);
    }

    /**
     * Recompute downtime, lost kWh, and lost LKR using plant tariff and affected kWp.
     * Uses average Sri Lanka utility solar daylight factor (~4.8 peak sun hours / 24h = 0.20 kWh/kWp/hr).
     */
    public function recalculateImpact(?OmPlant $plant = null): void
    {
        $plant = $plant ?: $this->plant;
        $endTime = $this->resolved_at ?: ($this->closed_at ?: now());
        $startTime = $this->reported_at ?: $this->created_at ?: now();

        $minutes = max(0, (int) Carbon::parse($startTime)->diffInMinutes(Carbon::parse($endTime)));
        $this->downtime_minutes = $minutes;

        $hours = $minutes / 60;
        $affectedKwp = (float) ($this->affected_capacity_kwp ?? 0);
        // Daylight-averaged yield factor (~0.20 kWh per kWp per elapsed clock hour, or 4.8 PSH/day)
        $lostKwh = round($affectedKwp * $hours * 0.20, 2);
        $tariff = (float) ($plant ? $plant->tariff_lkr_per_kwh : 0);

        $this->estimated_lost_kwh = $lostKwh;
        $this->estimated_lost_lkr = round($lostKwh * $tariff, 2);
    }

    public function plant(): BelongsTo
    {
        return $this->belongsTo(OmPlant::class, 'om_plant_id');
    }

    public function asset(): BelongsTo
    {
        return $this->belongsTo(OmAsset::class, 'om_asset_id');
    }

    public function assignedTechnicianLink(): BelongsTo
    {
        return $this->belongsTo(OmTechnicianLink::class, 'assigned_technician_link_id');
    }

    public function assignedUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_user_id');
    }

    public function reportedByUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reported_by_user_id');
    }

    public function activities(): HasMany
    {
        return $this->hasMany(OmWorkOrderActivity::class, 'om_work_order_id')->orderByDesc('created_at');
    }

    public function photos(): HasMany
    {
        return $this->hasMany(OmWorkOrderPhoto::class, 'om_work_order_id')->orderByDesc('created_at');
    }

    public function pmSchedule(): BelongsTo
    {
        return $this->belongsTo(OmPmSchedule::class, 'om_pm_schedule_id');
    }

    public function checklist(): HasMany
    {
        return $this->hasMany(OmWorkOrderChecklist::class, 'om_work_order_id')->orderBy('sort_order');
    }

    public function spareMovements(): HasMany
    {
        return $this->hasMany(OmSpareMovement::class, 'om_work_order_id')->orderByDesc('created_at');
    }
}
