<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OmPlantDocument extends Model
{
    protected $table = 'om_plant_documents';

    protected $fillable = [
        'om_plant_id',
        'category',
        'title',
        'checklist_key',
        'is_verified',
        'file_path',
        'file_name',
        'file_size',
        'uploaded_by',
        'notes',
    ];

    protected $casts = [
        'is_verified' => 'boolean',
        'file_size'   => 'integer',
    ];

    protected $appends = ['file_url'];

    public function getFileUrlAttribute(): ?string
    {
        return $this->file_path ? asset('storage/' . ltrim($this->file_path, '/')) : null;
    }

    public function plant(): BelongsTo
    {
        return $this->belongsTo(OmPlant::class, 'om_plant_id');
    }

    public function uploader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }
}
