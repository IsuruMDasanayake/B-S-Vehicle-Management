<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Spare Parts Catalogue & Stock
        Schema::create('om_spare_parts', function (Blueprint $table) {
            $table->id();
            $table->string('part_code', 50)->unique();
            $table->string('name');
            $table->string('category', 40)->default('other'); // fuse, mc4_connector, spd, inverter_part, module, cable, breaker_switchgear, sensor, consumable, other
            $table->foreignId('om_plant_id')->nullable()->constrained('om_plants')->nullOnDelete();
            $table->string('location', 30)->default('main_store'); // main_store | plant_store | vehicle
            $table->string('unit', 20)->default('pcs');
            $table->decimal('stock_qty', 12, 2)->default(0);
            $table->decimal('min_stock_qty', 12, 2)->default(5);
            $table->decimal('max_stock_qty', 12, 2)->nullable();
            $table->decimal('unit_cost_lkr', 12, 2)->default(0);
            $table->boolean('is_critical')->default(false);
            $table->string('supplier')->nullable();
            $table->string('part_number', 100)->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();

            $table->index(['om_plant_id', 'category']);
        });

        // 2. Spare Parts Movements (In / Out / Issue to Work Order / Transfer)
        Schema::create('om_spare_movements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('om_spare_part_id')->constrained('om_spare_parts')->cascadeOnDelete();
            $table->foreignId('om_plant_id')->nullable()->constrained('om_plants')->nullOnDelete();
            $table->foreignId('om_work_order_id')->nullable()->constrained('om_work_orders')->nullOnDelete();
            $table->string('movement_type', 20); // in | out | transfer | adjustment
            $table->decimal('quantity', 12, 2);
            $table->decimal('unit_cost_lkr', 12, 2)->default(0);
            $table->decimal('total_cost_lkr', 14, 2)->default(0);
            $table->string('reference', 100)->nullable();
            $table->text('notes')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['om_spare_part_id', 'movement_type']);
            $table->index('om_work_order_id');
        });

        // 3. Warranty & OEM RMA Cases
        Schema::create('om_rma_cases', function (Blueprint $table) {
            $table->id();
            $table->string('rma_number', 40)->unique();
            $table->foreignId('om_plant_id')->constrained('om_plants')->cascadeOnDelete();
            $table->foreignId('om_asset_id')->nullable()->constrained('om_assets')->nullOnDelete();
            $table->foreignId('om_work_order_id')->nullable()->constrained('om_work_orders')->nullOnDelete();
            $table->string('oem_name');
            $table->string('claim_number', 100)->nullable();
            $table->string('faulty_serial', 120)->nullable();
            $table->string('replacement_serial', 120)->nullable();
            $table->text('failure_description')->nullable();
            $table->string('status', 30)->default('opened'); // opened | approved | dispatched | replacement_received | installed | closed | rejected
            $table->boolean('pause_sla')->default(true);
            $table->date('claimed_at')->nullable();
            $table->date('dispatched_at')->nullable();
            $table->date('returned_at')->nullable();
            $table->text('notes')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['om_plant_id', 'status']);
        });

        // 4. Predictive Inspections & Testing (IR Thermography, I-V Curve, Earth, Insulation, Transformer Oil)
        Schema::create('om_inspections', function (Blueprint $table) {
            $table->id();
            $table->string('inspection_number', 40)->unique();
            $table->foreignId('om_plant_id')->constrained('om_plants')->cascadeOnDelete();
            $table->string('inspection_type', 40); // ir_thermography | iv_curve | earth_resistance | insulation_resistance | transformer_oil
            $table->date('inspection_date');
            $table->string('inspector_name')->nullable();
            $table->decimal('irradiance_w_m2', 8, 2)->nullable();
            $table->decimal('ambient_temp_c', 5, 2)->nullable();
            $table->decimal('summary_metric', 10, 3)->nullable();
            $table->string('summary_unit', 30)->nullable();
            $table->string('overall_result', 20)->default('pass'); // pass | warning | fail
            $table->string('report_file_path')->nullable();
            $table->text('notes')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['om_plant_id', 'inspection_type']);
        });

        // 5. Inspection Findings / Anomalies (convertible to Corrective Work Orders)
        Schema::create('om_inspection_findings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('om_inspection_id')->constrained('om_inspections')->cascadeOnDelete();
            $table->foreignId('om_asset_id')->nullable()->constrained('om_assets')->nullOnDelete();
            $table->string('finding_type', 40)->default('hotspot'); // hotspot | bypass_diode | connector | string_degradation | earth_high | insulation_low | oil_moisture | other
            $table->string('severity', 30)->default('class_2_major'); // class_1_minor | class_2_major | class_3_critical
            $table->string('location_ref')->nullable();
            $table->decimal('measured_value', 10, 3)->nullable();
            $table->string('measured_unit', 30)->nullable();
            $table->decimal('delta_temp_c', 6, 2)->nullable();
            $table->text('description')->nullable();
            $table->string('photo_path')->nullable();
            $table->foreignId('linked_work_order_id')->nullable()->constrained('om_work_orders')->nullOnDelete();
            $table->string('status', 20)->default('open'); // open | resolved
            $table->timestamps();

            $table->index('om_inspection_id');
        });

        // 6. O&M Contracts & SLA Guarantees
        Schema::create('om_contracts', function (Blueprint $table) {
            $table->id();
            $table->string('contract_number', 40)->unique();
            $table->foreignId('om_plant_id')->constrained('om_plants')->cascadeOnDelete();
            $table->string('client_name');
            $table->string('contract_type', 30)->default('full_scope_amc'); // full_scope_amc | preventive_only | on_call
            $table->date('start_date');
            $table->date('end_date');
            $table->decimal('annual_fee_lkr', 14, 2)->default(0);
            $table->string('billing_cycle', 20)->default('monthly'); // monthly | quarterly | semi_annual | annual
            $table->decimal('guaranteed_availability_pct', 5, 2)->default(98.00);
            $table->decimal('penalty_rate_per_pct_lkr', 12, 2)->default(0);
            $table->decimal('bonus_rate_per_pct_lkr', 12, 2)->default(0);
            $table->json('sla_matrix')->nullable();
            $table->text('exclusions')->nullable();
            $table->string('status', 20)->default('active'); // draft | active | expiring | expired | terminated
            $table->text('notes')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['om_plant_id', 'status']);
        });

        // 7. AMC Billing & Invoicing
        Schema::create('om_amc_invoices', function (Blueprint $table) {
            $table->id();
            $table->string('invoice_number', 40)->unique();
            $table->foreignId('om_contract_id')->constrained('om_contracts')->cascadeOnDelete();
            $table->foreignId('om_plant_id')->constrained('om_plants')->cascadeOnDelete();
            $table->date('billing_period_start');
            $table->date('billing_period_end');
            $table->date('due_date');
            $table->decimal('base_amount_lkr', 14, 2)->default(0);
            $table->decimal('sla_adjustment_lkr', 14, 2)->default(0); // negative = penalty, positive = bonus
            $table->decimal('tax_amount_lkr', 14, 2)->default(0);
            $table->decimal('total_amount_lkr', 14, 2)->default(0);
            $table->decimal('achieved_availability_pct', 5, 2)->nullable();
            $table->string('status', 20)->default('draft'); // draft | sent | paid | overdue | cancelled
            $table->timestamp('paid_at')->nullable();
            $table->string('payment_reference', 100)->nullable();
            $table->text('notes')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['om_contract_id', 'status']);
            $table->index(['om_plant_id', 'due_date']);
        });

        // 8. Link Solar Finance Cash Requests to O&M Plants (optional nullable FK)
        if (Schema::hasTable('solar_cash_requests') && !Schema::hasColumn('solar_cash_requests', 'om_plant_id')) {
            Schema::table('solar_cash_requests', function (Blueprint $table) {
                $table->foreignId('om_plant_id')->nullable()->after('solar_project_id')->constrained('om_plants')->nullOnDelete();
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('solar_cash_requests') && Schema::hasColumn('solar_cash_requests', 'om_plant_id')) {
            Schema::table('solar_cash_requests', function (Blueprint $table) {
                $table->dropForeign(['om_plant_id']);
                $table->dropColumn('om_plant_id');
            });
        }
        Schema::dropIfExists('om_amc_invoices');
        Schema::dropIfExists('om_contracts');
        Schema::dropIfExists('om_inspection_findings');
        Schema::dropIfExists('om_inspections');
        Schema::dropIfExists('om_rma_cases');
        Schema::dropIfExists('om_spare_movements');
        Schema::dropIfExists('om_spare_parts');
    }
};
