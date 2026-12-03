<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Str;

class SolarUploadLink extends Model
{
    use Notifiable;

    protected $fillable = [
        'solar_site_id',
        'name',
        'contact_name',
        'contact_phone',
        'token',
        'is_active',
        'notes',
    ];

    protected $casts = [
        'is_active' => 'boolean',
    ];

    public static function generateToken(): string
    {
        return Str::random(48);
    }

    public function site(): BelongsTo
    {
        return $this->belongsTo(SolarSite::class, 'solar_site_id');
    }

    public function projects(): BelongsToMany
    {
        return $this->belongsToMany(SolarProject::class, 'solar_upload_link_projects', 'solar_upload_link_id', 'solar_project_id')
            ->withTimestamps();
    }

    public function batches(): HasMany
    {
        return $this->hasMany(SolarUploadBatch::class, 'solar_upload_link_id');
    }
}
