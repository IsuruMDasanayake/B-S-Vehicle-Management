<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 1. O&M Plants (supports both in-house handovers and future third-party plants)
        Schema::create('om_plants', function (Blueprint $table) {
            $table->id();
            $table->string('plant_code', 40)->unique();
            $table->string('name');
            $table->string('ownership_type', 20)->default('in_house'); // in_house | third_party
            $table->foreignId('solar_project_id')->nullable()->constrained('solar_projects')->nullOnDelete();
            $table->foreignId('solar_site_id')->nullable()->constrained('solar_sites')->nullOnDelete();

            // Client info (future-ready for client portal & invoicing)
            $table->string('client_name')->nullable();
            $table->string('client_contact_name')->nullable();
            $table->string('client_contact_phone', 40)->nullable();
            $table->string('client_contact_email')->nullable();
            $table->foreignId('client_user_id')->nullable()->constrained('users')->nullOnDelete();

            // Technical profile (utility-scale ground-mount)
            $table->string('plant_type', 30)->default('ground_mount');
            $table->string('location_address')->nullable();
            $table->string('district', 80)->nullable();
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->decimal('dc_capacity_kwp', 12, 2)->default(0);
            $table->decimal('ac_capacity_kw', 12, 2)->default(0);
            $table->string('grid_utility', 40)->nullable(); // CEB, LECO, etc.
            $table->string('grid_connection_type', 60)->nullable(); // e.g. 33kV, 132kV
            $table->decimal('tariff_lkr_per_kwh', 10, 4)->default(0);
            $table->date('cod_date')->nullable();
            $table->date('handover_date')->nullable();
            $table->decimal('design_pr', 5, 2)->default(80.00);
            $table->decimal('expected_annual_yield_mwh', 12, 2)->nullable();

            // Brand-agnostic monitoring & weather metadata
            $table->string('inverter_brand', 80)->nullable(); // e.g. Sungrow, Huawei, SMA
            $table->string('monitoring_portal_type', 60)->nullable(); // iSolarCloud, FusionSolar, manual, other
            $table->string('monitoring_portal_url')->nullable();
            $table->string('monitoring_station_id', 100)->nullable();
            $table->boolean('has_weather_station')->default(false);
            $table->boolean('has_pyranometer')->default(false);
            $table->string('irradiance_source', 30)->default('manual'); // pyranometer | satellite | manual

            // Commercial / SLA defaults (future-ready for Phase 3 AMC & Billing)
            $table->string('contract_type', 30)->default('none'); // none | full_scope_amc | preventive_only | on_call
            $table->decimal('guaranteed_availability_pct', 5, 2)->default(98.00);
            $table->decimal('annual_om_fee_lkr', 14, 2)->nullable();
            $table->json('sla_config')->nullable();

            $table->string('status', 30)->default('in_om'); // commissioning | in_om | suspended | decommissioned
            $table->text('notes')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['status', 'ownership_type']);
        });

        // 2. O&M Assets (Utility-Scale Equipment Hierarchy)
        Schema::create('om_assets', function (Blueprint $table) {
            $table->id();
            $table->foreignId('om_plant_id')->constrained('om_plants')->cascadeOnDelete();
            $table->foreignId('parent_id')->nullable()->constrained('om_assets')->nullOnDelete();
            $table->string('asset_code', 60);
            $table->string('name');
            $table->string('asset_type', 40); // block, zone, inverter, combiner_box, mppt, string, transformer, mv_switchgear, weather_station, pyranometer, meter, cctv, fence, bop_other
            $table->string('make', 80)->nullable();
            $table->string('model', 100)->nullable();
            $table->string('serial_number', 120)->nullable();
            $table->decimal('rated_capacity_kw', 10, 2)->nullable();
            $table->date('install_date')->nullable();
            $table->date('warranty_start_date')->nullable();
            $table->date('warranty_end_date')->nullable();
            $table->string('supplier', 120)->nullable();
            $table->string('qr_token', 64)->unique();
            $table->string('status', 30)->default('operational'); // operational | degraded | faulty | under_maintenance | decommissioned
            $table->json('specs')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->unique(['om_plant_id', 'asset_code']);
            $table->index(['om_plant_id', 'asset_type']);
            $table->index(['om_plant_id', 'status']);
        });

        // 3. Plant Handover Checklist & Documents (IEC 62446-1)
        Schema::create('om_plant_documents', function (Blueprint $table) {
            $table->id();
            $table->foreignId('om_plant_id')->constrained('om_plants')->cascadeOnDelete();
            $table->string('category', 50)->default('other');
            $table->string('title');
            $table->string('checklist_key', 60)->nullable();
            $table->boolean('is_verified')->default(false);
            $table->string('file_path')->nullable();
            $table->string('file_name')->nullable();
            $table->unsignedBigInteger('file_size')->nullable();
            $table->foreignId('uploaded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->index(['om_plant_id', 'category']);
        });

        // 4. Technician & O&M Sub-Contractor Mobile Links (Tokenized, isolated per assigned plants)
        Schema::create('om_technician_links', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('assignee_type', 20)->default('in_house'); // in_house | sub_contractor
            $table->string('company_name')->nullable();
            $table->string('contact_name')->nullable();
            $table->string('contact_phone', 40)->nullable();
            $table->string('contact_email')->nullable();
            $table->string('specialization', 80)->nullable();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('token', 64)->unique();
            $table->boolean('is_active')->default(true);
            $table->timestamp('last_accessed_at')->nullable();
            $table->text('notes')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('om_technician_link_plants', function (Blueprint $table) {
            $table->id();
            $table->foreignId('om_technician_link_id')->constrained('om_technician_links')->cascadeOnDelete();
            $table->foreignId('om_plant_id')->constrained('om_plants')->cascadeOnDelete();
            $table->timestamps();

            $table->unique(['om_technician_link_id', 'om_plant_id'], 'om_tech_link_plant_unique');
        });

        // 5. Work Orders (CMMS Core)
        Schema::create('om_work_orders', function (Blueprint $table) {
            $table->id();
            $table->string('wo_number', 40)->unique();
            $table->foreignId('om_plant_id')->constrained('om_plants')->cascadeOnDelete();
            $table->foreignId('om_asset_id')->nullable()->constrained('om_assets')->nullOnDelete();
            $table->string('type', 30)->default('corrective'); // corrective | preventive | cleaning | inspection | vegetation_civil
            $table->string('severity', 10)->default('P3'); // P1 | P2 | P3 | P4
            $table->string('status', 20)->default('open'); // open | acknowledged | assigned | on_site | on_hold | resolved | closed

            $table->string('title');
            $table->text('description')->nullable();
            $table->string('fault_category', 50)->nullable();
            $table->text('root_cause')->nullable();
            $table->text('resolution_summary')->nullable();

            $table->decimal('affected_capacity_kwp', 10, 2)->default(0);
            $table->boolean('is_grid_outage')->default(false);
            $table->boolean('is_excluded_from_sla')->default(false);

            $table->foreignId('assigned_technician_link_id')->nullable()->constrained('om_technician_links')->nullOnDelete();
            $table->foreignId('assigned_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('reported_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('reported_by_name')->nullable();

            // Lifecycle timestamps
            $table->timestamp('reported_at')->useCurrent();
            $table->timestamp('acknowledged_at')->nullable();
            $table->timestamp('assigned_at')->nullable();
            $table->timestamp('checked_in_at')->nullable();
            $table->timestamp('on_hold_at')->nullable();
            $table->timestamp('resolved_at')->nullable();
            $table->timestamp('closed_at')->nullable();

            // SLA tracking
            $table->unsignedInteger('sla_response_hours')->default(48);
            $table->unsignedInteger('sla_resolution_hours')->default(168);
            $table->timestamp('sla_response_due_at')->nullable();
            $table->timestamp('sla_resolution_due_at')->nullable();
            $table->boolean('sla_response_breached')->default(false);
            $table->boolean('sla_resolution_breached')->default(false);

            // Impact metrics
            $table->unsignedInteger('downtime_minutes')->default(0);
            $table->decimal('estimated_lost_kwh', 12, 2)->default(0);
            $table->decimal('estimated_lost_lkr', 14, 2)->default(0);

            // Safety (LOTO & PPE)
            $table->boolean('requires_loto')->default(false);
            $table->boolean('loto_confirmed')->default(false);
            $table->timestamp('loto_confirmed_at')->nullable();
            $table->boolean('ppe_confirmed')->default(false);

            // Field check-in / check-out GPS & client sign-off
            $table->decimal('checkin_lat', 10, 7)->nullable();
            $table->decimal('checkin_lng', 10, 7)->nullable();
            $table->decimal('checkout_lat', 10, 7)->nullable();
            $table->decimal('checkout_lng', 10, 7)->nullable();
            $table->string('client_signoff_name')->nullable();
            $table->timestamp('client_signoff_at')->nullable();

            $table->timestamps();

            $table->index(['om_plant_id', 'status']);
            $table->index(['severity', 'status']);
            $table->index('assigned_technician_link_id');
        });

        // 6. Work Order Activity Timeline
        Schema::create('om_work_order_activities', function (Blueprint $table) {
            $table->id();
            $table->foreignId('om_work_order_id')->constrained('om_work_orders')->cascadeOnDelete();
            $table->string('actor_name')->default('System');
            $table->string('actor_type', 20)->default('user'); // user | technician | system
            $table->unsignedBigInteger('actor_id')->nullable();
            $table->string('action', 40);
            $table->string('from_status', 20)->nullable();
            $table->string('to_status', 20)->nullable();
            $table->text('note')->nullable();
            $table->json('meta')->nullable();
            $table->timestamps();

            $table->index('om_work_order_id');
        });

        // 7. Work Order Photos (before / during / after / safety)
        Schema::create('om_work_order_photos', function (Blueprint $table) {
            $table->id();
            $table->foreignId('om_work_order_id')->constrained('om_work_orders')->cascadeOnDelete();
            $table->string('stage', 20)->default('before'); // before | during | after | safety
            $table->string('file_path');
            $table->string('caption')->nullable();
            $table->string('uploaded_by_name')->nullable();
            $table->timestamps();

            $table->index(['om_work_order_id', 'stage']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('om_work_order_photos');
        Schema::dropIfExists('om_work_order_activities');
        Schema::dropIfExists('om_work_orders');
        Schema::dropIfExists('om_technician_link_plants');
        Schema::dropIfExists('om_technician_links');
        Schema::dropIfExists('om_plant_documents');
        Schema::dropIfExists('om_assets');
        Schema::dropIfExists('om_plants');
    }
};
