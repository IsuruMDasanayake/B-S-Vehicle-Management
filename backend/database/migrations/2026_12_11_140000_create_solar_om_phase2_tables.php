<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 1. PM Template Library
        Schema::create('om_pm_templates', function (Blueprint $table) {
            $table->id();
            $table->string('code', 40)->unique();
            $table->string('name');
            $table->string('component_type', 50); // pv_modules, cleaning, mounting, combiner_box, inverter, transformer, earthing, weather_station, thermography, civil_security
            $table->string('default_frequency', 20)->default('quarterly'); // weekly | monthly | quarterly | semi_annual | annual
            $table->decimal('estimated_duration_hours', 5, 2)->default(2.00);
            $table->text('description')->nullable();
            $table->boolean('is_active')->default(true);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        // 2. PM Template Checklist Items (supports Pass/Fail/NA + Measured Numeric Values with Min/Max)
        Schema::create('om_pm_template_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('om_pm_template_id')->constrained('om_pm_templates')->cascadeOnDelete();
            $table->unsignedInteger('sort_order')->default(1);
            $table->string('title');
            $table->text('description')->nullable();
            $table->string('input_type', 20)->default('pass_fail_na'); // pass_fail_na | numeric | text
            $table->string('unit', 30)->nullable(); // e.g. Ω, Nm, MΩ, ppm, °C, W/m²
            $table->decimal('min_value', 12, 3)->nullable();
            $table->decimal('max_value', 12, 3)->nullable();
            $table->boolean('is_photo_required')->default(false);
            $table->boolean('is_mandatory')->default(true);
            $table->timestamps();

            $table->index(['om_pm_template_id', 'sort_order']);
        });

        // 3. Recurring PM Schedules per Plant
        Schema::create('om_pm_schedules', function (Blueprint $table) {
            $table->id();
            $table->foreignId('om_plant_id')->constrained('om_plants')->cascadeOnDelete();
            $table->foreignId('om_pm_template_id')->constrained('om_pm_templates')->cascadeOnDelete();
            $table->foreignId('om_asset_id')->nullable()->constrained('om_assets')->nullOnDelete();
            $table->string('title');
            $table->string('frequency', 20)->default('quarterly'); // weekly | monthly | quarterly | semi_annual | annual
            $table->date('next_due_date');
            $table->date('last_generated_date')->nullable();
            $table->timestamp('last_completed_at')->nullable();
            $table->unsignedInteger('lead_days')->default(7);
            $table->foreignId('assigned_technician_link_id')->nullable()->constrained('om_technician_links')->nullOnDelete();
            $table->boolean('is_active')->default(true);
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->index(['om_plant_id', 'next_due_date']);
        });

        // 4. Add PM Schedule & Due Date columns to om_work_orders
        Schema::table('om_work_orders', function (Blueprint $table) {
            $table->foreignId('om_pm_schedule_id')->nullable()->after('om_asset_id')->constrained('om_pm_schedules')->nullOnDelete();
            $table->date('due_date')->nullable()->after('reported_at');
        });

        // 5. Work Order Checklist Execution Results
        Schema::create('om_work_order_checklist', function (Blueprint $table) {
            $table->id();
            $table->foreignId('om_work_order_id')->constrained('om_work_orders')->cascadeOnDelete();
            $table->foreignId('om_pm_template_item_id')->nullable()->constrained('om_pm_template_items')->nullOnDelete();
            $table->unsignedInteger('sort_order')->default(1);
            $table->string('title');
            $table->string('input_type', 20)->default('pass_fail_na');
            $table->string('unit', 30)->nullable();
            $table->decimal('min_value', 12, 3)->nullable();
            $table->decimal('max_value', 12, 3)->nullable();
            $table->boolean('is_photo_required')->default(false);
            $table->string('result', 20)->default('pending'); // pending | pass | fail | na
            $table->decimal('measured_value', 12, 3)->nullable();
            $table->boolean('is_out_of_range')->default(false);
            $table->text('remarks')->nullable();
            $table->string('photo_path')->nullable();
            $table->foreignId('linked_corrective_wo_id')->nullable()->constrained('om_work_orders')->nullOnDelete();
            $table->string('checked_by_name')->nullable();
            $table->timestamp('checked_at')->nullable();
            $table->timestamps();

            $table->index(['om_work_order_id', 'sort_order']);
        });

        // 6. Daily Generation & Performance Monitoring Logs (IEC 61724-1)
        Schema::create('om_generation_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('om_plant_id')->constrained('om_plants')->cascadeOnDelete();
            $table->date('log_date');
            $table->decimal('exported_kwh', 14, 2)->default(0);
            $table->decimal('expected_kwh', 14, 2)->nullable();
            $table->decimal('budget_kwh', 14, 2)->nullable();
            $table->decimal('poa_irradiance_kwh_m2', 8, 3)->nullable(); // H_POA (kWh/m²)
            $table->string('irradiance_source', 20)->default('manual'); // pyranometer | satellite | manual
            $table->decimal('ambient_temp_c', 5, 2)->nullable();
            $table->decimal('module_temp_c', 5, 2)->nullable();
            $table->decimal('daylight_hours', 5, 2)->default(12.00);
            $table->decimal('grid_outage_hours', 5, 2)->default(0);
            $table->decimal('plant_downtime_hours', 5, 2)->default(0);

            // Calculated KPIs
            $table->decimal('specific_yield', 8, 3)->default(0); // kWh/kWp
            $table->decimal('performance_ratio', 6, 2)->nullable(); // PR %
            $table->decimal('technical_availability', 6, 2)->default(100.00); // %
            $table->decimal('contractual_availability', 6, 2)->default(100.00); // %
            $table->decimal('lost_kwh', 12, 2)->default(0);
            $table->decimal('lost_lkr', 14, 2)->default(0);

            $table->json('inverter_breakdown')->nullable();
            $table->text('notes')->nullable();
            $table->foreignId('logged_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('logged_by_name')->nullable();
            $table->timestamps();

            $table->unique(['om_plant_id', 'log_date']);
            $table->index(['log_date', 'om_plant_id']);
        });

        // 7. Cleaning & Soiling Logs
        Schema::create('om_cleaning_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('om_plant_id')->constrained('om_plants')->cascadeOnDelete();
            $table->date('cleaning_date');
            $table->string('blocks_cleaned')->nullable();
            $table->decimal('coverage_pct', 5, 2)->default(100.00);
            $table->string('method', 30)->default('manual_water'); // manual_water | dry_brush | robot | rain_assisted
            $table->decimal('water_used_litres', 12, 2)->nullable();
            $table->decimal('water_tds_ppm', 8, 2)->nullable(); // Best practice < 200 ppm
            $table->string('crew_name')->nullable();
            $table->unsignedInteger('crew_size')->nullable();
            $table->decimal('cost_lkr', 12, 2)->default(0);
            $table->decimal('pre_cleaning_pr', 5, 2)->nullable();
            $table->decimal('post_cleaning_pr', 5, 2)->nullable();
            $table->decimal('soiling_loss_pct', 5, 2)->nullable();
            $table->string('before_photo_path')->nullable();
            $table->string('after_photo_path')->nullable();
            $table->text('notes')->nullable();
            $table->foreignId('logged_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['om_plant_id', 'cleaning_date']);
        });

        // 8. Underperformance & Operational Alerts
        Schema::create('om_alerts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('om_plant_id')->constrained('om_plants')->cascadeOnDelete();
            $table->string('alert_type', 40); // low_pr | zero_generation | availability_drop | pm_overdue | soiling_high
            $table->string('severity', 20)->default('warning'); // warning | critical
            $table->date('alert_date');
            $table->string('title');
            $table->text('message')->nullable();
            $table->decimal('metric_value', 12, 2)->nullable();
            $table->decimal('threshold_value', 12, 2)->nullable();
            $table->string('status', 20)->default('open'); // open | acknowledged | resolved | dismissed
            $table->foreignId('linked_work_order_id')->nullable()->constrained('om_work_orders')->nullOnDelete();
            $table->timestamps();

            $table->index(['om_plant_id', 'status']);
            $table->index(['alert_date', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('om_alerts');
        Schema::dropIfExists('om_cleaning_logs');
        Schema::dropIfExists('om_generation_logs');
        Schema::dropIfExists('om_work_order_checklist');
        Schema::table('om_work_orders', function (Blueprint $table) {
            $table->dropForeign(['om_pm_schedule_id']);
            $table->dropColumn(['om_pm_schedule_id', 'due_date']);
        });
        Schema::dropIfExists('om_pm_schedules');
        Schema::dropIfExists('om_pm_template_items');
        Schema::dropIfExists('om_pm_templates');
    }
};
