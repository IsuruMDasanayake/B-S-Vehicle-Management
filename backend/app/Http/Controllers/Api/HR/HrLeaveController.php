<?php

namespace App\Http\Controllers\Api\HR;

use App\Http\Controllers\Controller;
use App\Models\HrAttendance;
use App\Models\HrLeave;
use App\Models\HrEmployee;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

class HrLeaveController extends Controller
{
    public static function isLeaveApprovalManager(?object $user): bool
    {
        return HrSettingController::isApprovalManager($user);
    }

    // ── Employee: Get my leave balance ─────────────────────────────────────────
    public function myBalance(Request $request)
    {
        $employee = HrEmployee::where('user_id', $request->user()->id)->first();
        if (!$employee) return response()->json([]);

        $year = Carbon::now()->year;
        $balances = $this->calculateLeaveBalances($employee, $year);

        return response()->json($balances);
    }

    private function calculateLeaveBalances(HrEmployee $employee, int $targetYear, ?int $targetMonth = null)
    {
        $targetMonth = $targetMonth ?? Carbon::now()->month;
        $joinDate = Carbon::parse($employee->joined_date);
        $joinYear = $joinDate->year;
        $joinQuarter = $joinDate->quarter;
        
        $yearsOfService = $targetYear - $joinYear;

        // Calculate Entitlements
        $entitlements = [
            'annual' => 0,
            'casual' => 0,
            'medical' => 0,
            'short' => 4, // 4 hours per month, but we return the monthly limit here
        ];

        if ($yearsOfService < 0) {
            $entitlements['annual'] = 0;
            $entitlements['casual'] = 0;
            $entitlements['medical'] = 0;
        } elseif ($yearsOfService == 0) {
            // First calendar year (Joining Year)
            $entitlements['annual'] = 0;

            // Policy 1.5.2: Casual Leave in first calendar year = 0.5 day for each completed month of service
            $asOfDate = $targetYear < Carbon::now()->year
                ? Carbon::create($targetYear, 12, 31)->endOfDay()
                : Carbon::now();
            $completedMonths = $joinDate->greaterThan($asOfDate)
                ? 0
                : (int) floor($joinDate->copy()->startOfDay()->diffInMonths($asOfDate->copy()->startOfDay()));
            $entitlements['casual'] = min(12, $completedMonths) * 0.5;
            
            if ($joinQuarter == 1) $entitlements['medical'] = 14;
            elseif ($joinQuarter == 2) $entitlements['medical'] = 10;
            elseif ($joinQuarter == 3) $entitlements['medical'] = 7;
            else $entitlements['medical'] = 4;
            
        } elseif ($yearsOfService == 1) {
            // Second Year
            if ($joinQuarter == 1) $entitlements['annual'] = 14;
            elseif ($joinQuarter == 2) $entitlements['annual'] = 10;
            elseif ($joinQuarter == 3) $entitlements['annual'] = 7;
            else $entitlements['annual'] = 4;
            
            $entitlements['casual'] = 7;
            $entitlements['medical'] = 14;
            
        } else {
            // Third Year Onwards
            $entitlements['annual'] = 14;
            $entitlements['casual'] = 7;
            $entitlements['medical'] = 14;
        }

        $balances = [];
        foreach ($entitlements as $type => $total) {
            if ($type === 'short') {
                $usedHours = HrLeave::where('employee_id', $employee->id)
                    ->where('leave_type', 'short')
                    ->whereIn('status', ['approved', 'pending', 'manager_approved'])
                    ->whereYear('start_date', $targetYear)
                    ->whereMonth('start_date', $targetMonth)
                    ->sum('hours_count');
                    
                $balances[] = [
                    'type'      => 'Short Leave (Monthly)',
                    'key'       => $type,
                    'total'     => $total,
                    'used'      => (int) $usedHours,
                    'remaining' => max(0, $total - (int) $usedHours),
                    'unit'      => 'hours'
                ];
                continue;
            }

            $used = HrLeave::where('employee_id', $employee->id)
                ->where('leave_type', $type)
                ->whereIn('status', ['approved', 'pending', 'manager_approved'])
                ->whereYear('start_date', $targetYear)
                ->sum('days_count');

            $balances[] = [
                'type'      => ucfirst($type) . ' Leave',
                'key'       => $type,
                'total'     => $total,
                'used'      => (float) $used,
                'remaining' => max(0, $total - (float) $used),
                'unit'      => 'days'
            ];
        }

        // Roster Leave Balance (for Site / Roster employees: 10 working days = 3 Roster days)
        if ($employee->is_roster_employee) {
            $fullWorkedDays = HrAttendance::where('employee_id', $employee->id)
                ->whereYear('date', $targetYear)
                ->whereIn('status', ['present', 'late', 'short_leave'])
                ->count();

            $halfWorkedDays = HrAttendance::where('employee_id', $employee->id)
                ->whereYear('date', $targetYear)
                ->where('status', 'half_day')
                ->count();

            $workedDays = round($fullWorkedDays + ($halfWorkedDays * 0.5), 1);
            $completedCycles = (int) floor($workedDays / 10);
            $earnedRosterDays = (float) ($completedCycles * 3);
            $nextCycleProgress = round($workedDays - ($completedCycles * 10), 1);

            $usedRoster = (float) HrLeave::where('employee_id', $employee->id)
                ->where('leave_type', 'roster')
                ->whereIn('status', ['approved', 'pending', 'manager_approved'])
                ->whereYear('start_date', $targetYear)
                ->sum('days_count');

            $balances[] = [
                'type'                => 'Roster Leave',
                'key'                 => 'roster',
                'total'               => $earnedRosterDays,
                'used'                => $usedRoster,
                'remaining'           => max(0, round($earnedRosterDays - $usedRoster, 2)),
                'unit'                => 'days',
                'worked_days'         => $workedDays,
                'next_cycle_progress' => $nextCycleProgress,
                'cycle_work_days'     => 10,
                'cycle_roster_days'   => 3,
            ];
        }

        return $balances;
    }

    // ── Employee: Get my leaves ────────────────────────────────────────────────
    public function myLeaves(Request $request)
    {
        $employee = HrEmployee::where('user_id', $request->user()->id)->first();
        if (!$employee) return response()->json([]);

        $leaves = HrLeave::where('employee_id', $employee->id)
            ->orderByDesc('created_at')
            ->get();

        return response()->json($leaves);
    }

    public function store(Request $request)
    {
        $employee = HrEmployee::where('user_id', $request->user()->id)->first();
        if (!$employee) return response()->json(['message' => 'Employee not found'], 404);

        $validated = $request->validate([
            'leave_type' => 'required|in:annual,casual,medical,short,roster',
            'start_date' => 'required|date',
            'end_date'   => 'required_unless:leave_type,short|date|after_or_equal:start_date|nullable',
            'days_count' => 'exclude_if:leave_type,short|required_unless:leave_type,short|numeric|min:0.5',
            'hours_count'=> 'required_if:leave_type,short|integer|min:1|max:2|nullable',
            'reason'     => 'nullable|string|max:500',
        ]);

        if ($validated['leave_type'] === 'roster' && !$employee->is_roster_employee) {
            return response()->json(['message' => 'Roster leave is only available for Roster / Site employees.'], 403);
        }

        $startDate = Carbon::parse($validated['start_date']);
        $year = $startDate->year;
        $month = $startDate->month;
        $balances = $this->calculateLeaveBalances($employee, $year, $month);
        $typeStr = $validated['leave_type'];
        
        $balanceRecord = collect($balances)->firstWhere('key', $typeStr);
        if (!$balanceRecord) {
            return response()->json(['message' => 'Invalid leave type'], 400);
        }

        if ($typeStr === 'short') {
            // Check monthly constraints for short leave
            $currentMonth = Carbon::parse($validated['start_date'])->month;
            
            $occurrences = HrLeave::where('employee_id', $employee->id)
                ->where('leave_type', 'short')
                ->whereIn('status', ['approved', 'pending', 'manager_approved'])
                ->whereYear('start_date', $year)
                ->whereMonth('start_date', $currentMonth)
                ->count();
                
            if ($occurrences >= 4) {
                return response()->json(['message' => 'Maximum 4 short leave occurrences per month exceeded.'], 422);
            }

            if (($balanceRecord['used'] + $validated['hours_count']) > $balanceRecord['total']) {
                return response()->json(['message' => "Insufficient short leave balance. You have {$balanceRecord['remaining']} hours remaining this month."], 422);
            }
            
            $validated['end_date'] = $validated['start_date'];
            $validated['days_count'] = 0;
            
        } else {
            if (($balanceRecord['used'] + $validated['days_count']) > $balanceRecord['total']) {
                if ($typeStr === 'roster') {
                    $worked = $balanceRecord['worked_days'] ?? 0;
                    return response()->json([
                        'message' => "Insufficient roster leave balance. You have {$balanceRecord['remaining']} day(s) remaining ({$worked} working days logged; 3 Roster days are earned per 10 working days).",
                    ], 422);
                }
                return response()->json(['message' => "Insufficient {$typeStr} leave balance. You have {$balanceRecord['remaining']} days remaining."], 422);
            }
            $validated['hours_count'] = null;
        }

        $leave = HrLeave::create([
            'employee_id' => $employee->id,
            'leave_type'  => $typeStr,
            'start_date'  => $validated['start_date'],
            'end_date'    => $validated['end_date'],
            'days_count'  => $validated['days_count'],
            'hours_count' => $validated['hours_count'],
            'reason'      => $validated['reason'] ?? null,
            'status'      => 'pending',
        ]);

        try {
            $mgrSettings = HrSettingController::getApprovalManagerSettings();
            $mgrIds = $mgrSettings['manager_user_ids'] ?? [];
            $mgrEmails = $mgrSettings['manager_emails'] ?? [];

            $adminUsers = \App\Models\User::where(function($q) use ($mgrIds, $mgrEmails) {
                $q->whereIn('role', ['super_admin', 'solar_hr_admin'])
                  ->orWhereHas('roles', fn($r) => $r->whereIn('name', ['super_admin', 'solar_hr_admin']))
                  ->orWhereIn('id', $mgrIds)
                  ->orWhereIn('email', $mgrEmails);
            })->get();

            foreach ($adminUsers as $adminUser) {
                $isPortalMgr = self::isLeaveApprovalManager($adminUser);
                $targetLink = $isPortalMgr ? '/solar/hr/portal/leaves?tab=approvals' : '/solar/hr/admin/leave';
                $adminUser->notify(new \App\Notifications\HrNotification([
                    'division'   => 'hr',
                    'category'   => 'leave',
                    'severity'   => 'warning',
                    'title'      => 'New Leave Request',
                    'message'    => "{$employee->full_name} applied for " . ($typeStr === 'short' ? "{$validated['hours_count']} hour(s) short leave" : "{$validated['days_count']} day(s) {$typeStr} leave") . ".",
                    'link'       => $targetLink,
                    'source_id'  => $leave->id,
                ]));
            }
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::error('HR Notification error on leave store: ' . $e->getMessage());
        }

        return response()->json(['message' => 'Leave request submitted', 'data' => $leave], 201);
    }

    // ── Employee: Cancel a pending request ────────────────────────────────────
    public function cancel(Request $request, $id)
    {
        $employee = HrEmployee::where('user_id', $request->user()->id)->first();
        if (!$employee) return response()->json(['message' => 'Unauthorized'], 403);

        $leave = HrLeave::where('id', $id)->where('employee_id', $employee->id)->firstOrFail();

        if ($leave->status !== 'pending') {
            return response()->json(['message' => 'Only pending requests can be cancelled.'], 422);
        }

        $leave->update(['status' => 'cancelled']);

        try {
            $adminUsers = \App\Models\User::where(function($q) {
                $q->whereIn('role', ['super_admin', 'solar_hr_admin'])
                  ->orWhereHas('roles', fn($r) => $r->whereIn('name', ['super_admin', 'solar_hr_admin']));
            })->get();

            \Illuminate\Support\Facades\Notification::send($adminUsers, new \App\Notifications\HrNotification([
                'division'   => 'hr',
                'category'   => 'leave',
                'severity'   => 'info',
                'title'      => 'Leave Request Cancelled',
                'message'    => "{$employee->full_name} cancelled their {$leave->leave_type} leave request.",
                'link'       => '/solar/hr/admin/leave',
                'source_id'  => $leave->id,
            ]));
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::error('HR Notification error on leave cancel: ' . $e->getMessage());
        }

        return response()->json(['message' => 'Leave request cancelled']);
    }

    // ── HR Admin: All leave requests ──────────────────────────────────────────
    public function index(Request $request)
    {
        $user = $request->user();
        if (!$user->hasRole('super_admin') && !$user->hasRole('solar_hr_admin') && !self::isLeaveApprovalManager($user)) {
            return response()->json(['message' => 'Unauthorized'], 403);
        }

        $query = HrLeave::with(['employee.department', 'employee.designation'])
            ->orderByDesc('created_at');

        if ($request->has('status') && $request->status !== '') {
            if ($request->status === 'approved') {
                $query->whereIn('status', ['approved', 'manager_approved']);
            } elseif ($request->status === 'rejected') {
                $query->whereIn('status', ['rejected', 'manager_rejected']);
            } else {
                $query->where('status', $request->status);
            }
        }
        if ($request->has('employee_id') && $request->employee_id !== '') $query->where('employee_id', $request->employee_id);
        if ($request->has('leave_type') && $request->leave_type !== '') $query->where('leave_type', $request->leave_type);
        if ($request->has('department_id') && $request->department_id !== '') {
            $query->whereHas('employee', fn($q) => $q->where('department_id', $request->department_id));
        }
        if ($request->has('month') && $request->month !== '') {
            $query->whereYear('created_at', substr($request->month, 0, 4))
                  ->whereMonth('created_at', substr($request->month, 5, 2));
        }

        return response()->json($query->paginate(20));
    }

    // ── HR Admin: Leave statistics summary ───────────────────────────────────
    public function stats(Request $request)
    {
        $user = $request->user();
        if (!$user->hasRole('super_admin') && !$user->hasRole('solar_hr_admin') && !self::isLeaveApprovalManager($user)) {
            return response()->json(['message' => 'Unauthorized'], 403);
        }

        $year = $request->get('year', Carbon::now()->year);
        $month = $request->get('month', Carbon::now()->month);

        $base = HrLeave::whereYear('created_at', $year);

        return response()->json([
            'pending'          => (clone $base)->where('status', 'pending')->count(),
            'manager_approved' => (clone $base)->whereIn('status', ['approved', 'manager_approved'])->count(),
            'awaiting_hr'      => 0,
            'approved'         => (clone $base)->whereIn('status', ['approved', 'manager_approved'])->count(),
            'rejected'         => (clone $base)->whereIn('status', ['rejected', 'manager_rejected'])->count(),
            'total_this_month' => (clone $base)->whereMonth('created_at', $month)->count(),
            'by_type'          => (clone $base)->whereIn('status', ['approved', 'pending', 'manager_approved'])
                ->selectRaw('leave_type, count(*) as count')
                ->groupBy('leave_type')
                ->pluck('count', 'leave_type'),
        ]);
    }

    // ── HR Admin / Super Admin: Unapproved leave counts for sidebar badge ─────
    public function unapprovedCounts(Request $request)
    {
        $user = $request->user();
        if (!$user->hasRole('super_admin') && !$user->hasRole('solar_hr_admin') && !self::isLeaveApprovalManager($user)) {
            return response()->json(['message' => 'Unauthorized'], 403);
        }

        $pendingCount = HrLeave::where('status', 'pending')->count();

        return response()->json([
            'pending'           => $pendingCount,
            'manager_approved'  => 0,
            'super_admin_count' => $pendingCount,
            'hr_admin_count'    => 0,
        ]);
    }

    // ── HR Admin: All employees' leave balances ───────────────────────────────
    public function allBalances(Request $request)
    {
        if (!$request->user()->hasRole('super_admin') && !$request->user()->hasRole('solar_hr_admin')) {
            return response()->json(['message' => 'Unauthorized'], 403);
        }

        $year = $request->get('year', Carbon::now()->year);
        $employees = HrEmployee::with(['department', 'designation'])
            ->whereNotIn('status', ['resigned', 'terminated'])
            ->orderBy('full_name')
            ->get();

        return response()->json($employees->map(fn($emp) => [
            'id'                 => $emp->id,
            'name'               => $emp->full_name,
            'department'         => $emp->department?->name,
            'designation'        => $emp->designation?->name,
            'joined_date'        => $emp->joined_date,
            'is_roster_employee' => (bool) $emp->is_roster_employee,
            'balances'           => $this->calculateLeaveBalances($emp, $year),
        ]));
    }

    public function employeeBalances(Request $request, $employeeId)
    {
        if (!$request->user()->hasRole('super_admin') && !$request->user()->hasRole('solar_hr_admin')) {
            return response()->json(['message' => 'Unauthorized'], 403);
        }

        $year = $request->get('year', Carbon::now()->year);
        $emp = HrEmployee::findOrFail($employeeId);
        
        return response()->json([
            'balances' => $this->calculateLeaveBalances($emp, $year)
        ]);
    }

    // ── GM / Approval Manager: Final Approve / Reject (Single-Stage) ──────────
    public function updateStatus(Request $request, $id)
    {
        $user = $request->user();

        $isManager = $user->hasRole('super_admin') || self::isLeaveApprovalManager($user);

        if (!$isManager) {
            return response()->json(['message' => 'Unauthorized. GM / Approval Manager authorization is required.'], 403);
        }

        $validated = $request->validate([
            'status' => 'required|in:manager_approved,manager_rejected,approved,rejected',
            'notes'  => 'nullable|string',
        ]);

        $leave = HrLeave::findOrFail($id);

        if (!in_array($leave->status, ['pending', 'manager_approved'], true)) {
            return response()->json(['message' => 'This leave request has already been finalized.'], 422);
        }

        $isApproved  = in_array($validated['status'], ['approved', 'manager_approved'], true);
        $finalStatus = $isApproved ? 'approved' : 'rejected';

        $updateData = [
            'status'              => $finalStatus,
            'manager_approved_by' => $user->id,
            'manager_approved_at' => Carbon::now(),
            'approved_by'         => $user->id,
        ];

        if (!empty($validated['notes'])) {
            $updateData['manager_notes'] = $validated['notes'];
        }

        $leave->update($updateData);

        try {
            $emp = $leave->employee;
            $info = $isApproved
                ? ['title' => 'Leave Approved', 'msg' => "{$user->name} approved {$emp?->full_name}'s leave request.", 'sev' => 'success']
                : ['title' => 'Leave Rejected', 'msg' => "{$user->name} rejected {$emp?->full_name}'s leave request.", 'sev' => 'danger'];

            $adminUsers = \App\Models\User::where(function($q) {
                $q->whereIn('role', ['super_admin', 'solar_hr_admin'])
                  ->orWhereHas('roles', fn($r) => $r->whereIn('name', ['super_admin', 'solar_hr_admin']));
            })->where('id', '!=', $user->id)->get();

            if ($adminUsers->isNotEmpty()) {
                \Illuminate\Support\Facades\Notification::send($adminUsers, new \App\Notifications\HrNotification([
                    'division'   => 'hr',
                    'category'   => 'leave',
                    'severity'   => $info['sev'],
                    'title'      => $info['title'],
                    'message'    => $info['msg'],
                    'link'       => '/solar/hr/admin/leave',
                    'source_id'  => $leave->id,
                ]));
            }

            if ($emp && $emp->user) {
                $empMsg = $isApproved
                    ? 'Your leave request has been approved!'
                    : 'Your leave request has been rejected.' . (!empty($validated['notes']) ? " Note: {$validated['notes']}" : '');

                $emp->user->notify(new \App\Notifications\HrNotification([
                    'division'   => 'hr',
                    'category'   => 'leave',
                    'severity'   => $info['sev'],
                    'title'      => $info['title'],
                    'message'    => $empMsg,
                    'link'       => '/solar/hr/portal/leaves',
                    'source_id'  => $leave->id,
                ]));
            }
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::error('HR Notification error on status update: ' . $e->getMessage());
        }

        return response()->json(['message' => "Leave request {$finalStatus} successfully.", 'data' => $leave]);
    }
}
