<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OmPmTemplateItem extends Model
{
    protected $table = 'om_pm_template_items';

    protected $fillable = [
        'om_pm_template_id', 'sort_order', 'title', 'description',
        'input_type', 'unit', 'min_value', 'max_value',
        'is_photo_required', 'is_mandatory',
    ];

    protected $casts = [
        'sort_order'        => 'integer',
        'min_value'         => 'float',
        'max_value'         => 'float',
        'is_photo_required' => 'boolean',
        'is_mandatory'      => 'boolean',
    ];

    public function template(): BelongsTo
    {
        return $this->belongsTo(OmPmTemplate::class, 'om_pm_template_id');
    }
}
