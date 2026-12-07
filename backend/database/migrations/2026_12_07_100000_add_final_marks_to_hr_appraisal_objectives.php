<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('hr_appraisal_objectives', 'final_marks')) {
            Schema::table('hr_appraisal_objectives', function (Blueprint $table) {
                $table->decimal('final_marks', 5, 2)->nullable()->after('actual_marks');
            });
        }

        // Preserve historical finalized appraisals by copying actual_marks into final_marks
        DB::statement("
            UPDATE hr_appraisal_objectives o
            INNER JOIN hr_appraisals a ON a.id = o.appraisal_id
            SET o.final_marks = o.actual_marks
            WHERE a.status = 'finalized'
              AND o.final_marks IS NULL
              AND o.actual_marks IS NOT NULL
        ");
    }

    public function down(): void
    {
        if (Schema::hasColumn('hr_appraisal_objectives', 'final_marks')) {
            Schema::table('hr_appraisal_objectives', function (Blueprint $table) {
                $table->dropColumn('final_marks');
            });
        }
    }
};
