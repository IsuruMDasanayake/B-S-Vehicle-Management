<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class OmPmTemplate extends Model
{
    protected $table = 'om_pm_templates';

    protected $fillable = [
        'code', 'name', 'component_type', 'default_frequency',
        'estimated_duration_hours', 'description', 'is_active', 'created_by',
    ];

    protected $casts = [
        'estimated_duration_hours' => 'float',
        'is_active'                => 'boolean',
    ];

    public function items(): HasMany
    {
        return $this->hasMany(OmPmTemplateItem::class, 'om_pm_template_id')->orderBy('sort_order');
    }

    public function schedules(): HasMany
    {
        return $this->hasMany(OmPmSchedule::class, 'om_pm_template_id');
    }
}
