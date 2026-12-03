<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('solar_upload_links', function (Blueprint $table) {
            $table->id();
            $table->foreignId('solar_site_id')->constrained('solar_sites')->cascadeOnDelete();
            $table->string('name');
            $table->string('contact_name')->nullable();
            $table->string('contact_phone')->nullable();
            $table->string('token', 64)->unique();
            $table->boolean('is_active')->default(true);
            $table->text('notes')->nullable();
            $table->timestamps();
        });

        Schema::create('solar_upload_link_projects', function (Blueprint $table) {
            $table->id();
            $table->foreignId('solar_upload_link_id')->constrained('solar_upload_links')->cascadeOnDelete();
            $table->foreignId('solar_project_id')->constrained('solar_projects')->cascadeOnDelete();
            $table->timestamps();

            $table->unique(['solar_upload_link_id', 'solar_project_id'], 'solar_link_project_unique');
        });

        Schema::table('solar_upload_batches', function (Blueprint $table) {
            if (!Schema::hasColumn('solar_upload_batches', 'solar_upload_link_id')) {
                $table->foreignId('solar_upload_link_id')
                    ->nullable()
                    ->after('solar_section_id')
                    ->constrained('solar_upload_links')
                    ->nullOnDelete();
            }
        });
    }

    public function down(): void
    {
        Schema::table('solar_upload_batches', function (Blueprint $table) {
            if (Schema::hasColumn('solar_upload_batches', 'solar_upload_link_id')) {
                $table->dropForeign(['solar_upload_link_id']);
                $table->dropColumn('solar_upload_link_id');
            }
        });

        Schema::dropIfExists('solar_upload_link_projects');
        Schema::dropIfExists('solar_upload_links');
    }
};
