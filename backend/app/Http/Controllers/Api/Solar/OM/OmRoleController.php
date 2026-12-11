<?php

namespace App\Http\Controllers\Api\Solar\OM;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Spatie\Permission\Models\Role;

class OmRoleController extends Controller
{
    public const OM_ROLES = [
        'solar_om_manager',
        'solar_om_engineer',
        'solar_om_viewer',
        'solar_om_client',
    ];

    public function index()
    {
        foreach (self::OM_ROLES as $r) {
            Role::firstOrCreate(['name' => $r]);
        }

        $users = User::with('roles:id,name')
            ->select('id', 'name', 'email', 'role', 'status')
            ->orderBy('name')
            ->get()
            ->map(function (User $u) {
                $allRoles = $u->roles->pluck('name')->values()->toArray();
                $omRole = collect($allRoles)->first(fn ($r) => in_array($r, self::OM_ROLES, true));
                return [
                    'id'        => $u->id,
                    'name'      => $u->name,
                    'email'     => $u->email,
                    'base_role' => $u->role,
                    'status'    => $u->status,
                    'roles'     => $allRoles,
                    'om_role'   => $omRole,
                ];
            });

        return response()->json([
            'available_roles' => self::OM_ROLES,
            'users'           => $users,
        ]);
    }

    public function updateUserRole(Request $request, User $user)
    {
        $data = $request->validate([
            'om_role' => 'nullable|in:solar_om_manager,solar_om_engineer,solar_om_viewer,solar_om_client',
        ]);

        foreach (self::OM_ROLES as $r) {
            Role::firstOrCreate(['name' => $r]);
            if ($user->hasRole($r)) {
                $user->removeRole($r);
            }
        }

        if (!empty($data['om_role'])) {
            $user->assignRole($data['om_role']);
        }

        return response()->json([
            'message' => 'O&M role updated successfully.',
            'user_id' => $user->id,
            'om_role' => $data['om_role'] ?? null,
            'roles'   => $user->fresh()->getRoleNames(),
        ]);
    }
}
