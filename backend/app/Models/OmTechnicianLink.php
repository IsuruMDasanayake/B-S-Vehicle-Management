<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class OmTechnicianLink extends Model
{
    protected $table = 'om_technician_links';

    protected $fillable = [
        'name',
        'assignee_type',
        'company_name',
        'contact_name',
        'contact_phone',
        'contact_email',
        'specialization',
        'user_id',
        'token',
        'is_active',
        'last_accessed_at',
        'notes',
        'created_by',
    ];

    protected $casts = [
        'is_active'        => 'boolean',
        'last_accessed_at' => 'datetime',
    ];

    public static function generateToken(): string
    {
        return Str::random(48);
    }

    public function plants(): BelongsToMany
    {
        return $this->belongsToMany(
            OmPlant::class,
            'om_technician_link_plants',
            'om_technician_link_id',
            'om_plant_id'
        )->withTimestamps();
    }

    public function workOrders(): HasMany
    {
        return $this->hasMany(OmWorkOrder::class, 'assigned_technician_link_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
