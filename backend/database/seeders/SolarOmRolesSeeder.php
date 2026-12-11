<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Spatie\Permission\Models\Role;

class SolarOmRolesSeeder extends Seeder
{
    public function run(): void
    {
        $roles = [
            'solar_om_manager',  // Full O&M access across all plants
            'solar_om_engineer', // Manage work orders, assets, checklists & documents
            'solar_om_viewer',   // Read-only management dashboard & reports
            'solar_om_client',   // Future Phase 4: Client plant performance portal
        ];

        foreach ($roles as $role) {
            Role::firstOrCreate(['name' => $role]);
        }

        if ($this->command) {
            $this->command->info('Solar O&M roles created: ' . implode(', ', $roles));
        }
    }
}
