<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('hr_employees', 'is_roster_employee')) {
            Schema::table('hr_employees', function (Blueprint $table) {
                $table->boolean('is_roster_employee')->default(false)->after('work_location');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('hr_employees', 'is_roster_employee')) {
            Schema::table('hr_employees', function (Blueprint $table) {
                $table->dropColumn('is_roster_employee');
            });
        }
    }
};
