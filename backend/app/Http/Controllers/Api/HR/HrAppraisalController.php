<?php

namespace App\Http\Controllers\Api\HR;

use App\Http\Controllers\Controller;
use App\Models\HrAppraisal;
use App\Models\HrAppraisalObjective;
use App\Models\HrAppraisalObjectiveRevision;
use App\Models\HrAttendance;
use App\Models\HrEmployee;
use App\Models\HrLeave;
use App\Models\User;
use App\Notifications\HrNotification;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * Monthly Performance Appraisal — 3-Stage Single Appraisal Sheet.
 *
 * One sheet per employee per month. Role-based cells:
 *  ┌──────────────────────────────┬───────────────┬──────────────┬──────────┬─────┐
 *  │ Cell                         │ Reporting Mgr │ Final Appr.  │ Employee │ HR  │
 *  ├──────────────────────────────┼───────────────┼──────────────┼──────────┼─────┤
 *  │ Objective / Weight / Deadline│ edit (< GM)   │ edit         │ view     │ view│
 *  │ Achievement / Status         │ view          │ view         │ edit     │ view│
 *  │ Actual Marks / Comments      │ edit (< GM)   │ edit         │ view     │ view│
 *  │ Attendance / Misconduct      │ view          │ view         │ view     │ edit│
 *  │ Submit to GM                 │ yes           │ -            │ -        │ -   │
 *  │ Finalize / Reopen            │ -             │ yes          │ -        │ -   │
 *  └──────────────────────────────┴───────────────┴──────────────┴──────────┴─────┘
 *
 * Workflow: open -> submitted -> manager_reviewed -> finalized
 * (Direct reports of the Final Appraiser / employees with no Reporting Manager can go straight to finalized.)
 */
class HrAppraisalController extends Controller
{
    public const GM_EMAIL  = 'hasintha@circlegroup.lk';
    public const CEO_EMAIL = 'eranda@circlegroup.lk';

    /** Appraisers (Hasintha = GM / Project Director, Eranda = CEO as backup). */
    public static array $directorEmails = [
        self::GM_EMAIL,
        self::CEO_EMAIL,
    ];

    private const OBJ_STATUSES = ['not_started', 'in_progress', 'completed'];

    private ?HrEmployee $cachedGmEmployee = null;
    private bool $gmEmployeeLoaded = false;
    private ?HrEmployee $cachedCeoEmployee = null;
    private bool $ceoEmployeeLoaded = false;

    // ═════════════════════════════════════════════════════════════════════════
    //  Role helpers
    // ═════════════════════════════════════════════════════════════════════════

    private static function isSuperAdmin(?object $user): bool
    {
        if (!$user) return false;
        return $user->role === 'super_admin'
            || (method_exists($user, 'hasRole') && $user->hasRole('super_admin'));
    }

    /**
     * Check if user is an Approval Manager (Hasintha = GM/PD, Eranda = CEO, or assigned via HR Settings).
     */
    public static function isApprovalManager(?object $user): bool
    {
        if (!$user) return false;
        if (self::isSuperAdmin($user)) return true;
        if (HrSettingController::isApprovalManager($user)) return true;
        return in_array(strtolower(trim($user->email ?? '')), self::$directorEmails, true);
    }

    /** Legacy helper kept for compatibility */
    public static function isProjectDirector(?object $user): bool
    {
        if (!$user || empty($user->email)) return false;
        return self::isApprovalManager($user);
    }

    private static function isHr(?object $user): bool
    {
        if (!$user) return false;
        return $user->role === 'solar_hr_admin'
            || (method_exists($user, 'hasRole') && $user->hasRole('solar_hr_admin'))
            || self::isSuperAdmin($user);
    }

    private function resolveEmployee(Request $request): ?HrEmployee
    {
        $user = $request->user();
        if (!$user) return null;

        $employee = HrEmployee::where('user_id', $user->id)->first();
        if (!$employee && !empty($user->email)) {
            $employee = HrEmployee::where('company_email', $user->email)
                ->orWhere('personal_email', $user->email)
                ->first();
        }
        return $employee;
    }

    /** Check whether the employee is a Reporting Manager for at least one employee */
    private function isReportingManager(?HrEmployee $me): bool
    {
        if (!$me) return false;
        return HrEmployee::where('manager_id', $me->id)
            ->whereIn('status', ['active', 'probation', 'on_leave'])
            ->exists();
    }

    /** Resolve GM (Hasintha) employee profile — final appraiser for all employees except GM himself. */
    private function getGmEmployee(): ?HrEmployee
    {
        if ($this->gmEmployeeLoaded) {
            return $this->cachedGmEmployee;
        }
        $this->gmEmployeeLoaded = true;

        $emp = HrEmployee::with(['designation', 'user'])
            ->where(function ($q) {
                $q->whereRaw('LOWER(company_email) = ?', [self::GM_EMAIL])
                  ->orWhereRaw('LOWER(personal_email) = ?', [self::GM_EMAIL])
                  ->orWhereHas('user', fn($u) => $u->whereRaw('LOWER(email) = ?', [self::GM_EMAIL]));
            })
            ->first();

        if (!$emp) {
            $emp = HrEmployee::with(['designation', 'user'])
                ->whereIn('status', ['active', 'probation', 'on_leave'])
                ->whereHas('designation', fn($d) => $d->whereRaw('LOWER(title) LIKE ?', ['%general manager%']))
                ->first();
        }

        $this->cachedGmEmployee = $emp;
        return $this->cachedGmEmployee;
    }

    /** Resolve CEO (Eranda) employee profile — final appraiser for GM Hasintha's own appraisal. */
    private function getCeoEmployee(): ?HrEmployee
    {
        if ($this->ceoEmployeeLoaded) {
            return $this->cachedCeoEmployee;
        }
        $this->ceoEmployeeLoaded = true;

        $emp = HrEmployee::with(['designation', 'user'])
            ->where(function ($q) {
                $q->whereRaw('LOWER(company_email) = ?', [self::CEO_EMAIL])
                  ->orWhereRaw('LOWER(personal_email) = ?', [self::CEO_EMAIL])
                  ->orWhereHas('user', fn($u) => $u->whereRaw('LOWER(email) = ?', [self::CEO_EMAIL]));
            })
            ->first();

        if (!$emp) {
            $emp = HrEmployee::with(['designation', 'user'])
                ->whereIn('status', ['active', 'probation', 'on_leave'])
                ->whereHas('designation', function ($d) {
                    $d->whereRaw('LOWER(title) LIKE ?', ['%chief executive%'])
                      ->orWhereRaw('LOWER(title) = ?', ['ceo']);
                })
                ->first();
        }

        $this->cachedCeoEmployee = $emp;
        return $this->cachedCeoEmployee;
    }

    /** Check whether the target employee is the GM (Hasintha). */
    private function isGmEmployee(HrEmployee $employee): bool
    {
        $gm = $this->getGmEmployee();
        if ($gm && (int) $gm->id === (int) $employee->id) {
            return true;
        }

        $emails = array_filter([
            strtolower(trim((string) ($employee->company_email ?? ''))),
            strtolower(trim((string) ($employee->personal_email ?? ''))),
            strtolower(trim((string) ($employee->user?->email ?? ''))),
        ]);

        return in_array(self::GM_EMAIL, $emails, true);
    }

    /**
     * Resolve the designated Final Appraiser for an employee:
     * - For GM (Hasintha): CEO (Eranda)
     * - For all other employees: GM (Hasintha)
     */
    private function resolveFinalAppraiserFor(HrEmployee $employee): ?HrEmployee
    {
        if ($this->isGmEmployee($employee)) {
            return $this->getCeoEmployee() ?? $employee->manager;
        }

        return $this->getGmEmployee() ?? $this->getCeoEmployee();
    }

    /** Check whether the employee has a direct Reporting Manager distinct from their Final Appraiser. */
    private function hasDistinctReportingManager(HrEmployee $employee): bool
    {
        if (!$employee->manager_id) {
            return false;
        }
        $finalAppraiser = $this->resolveFinalAppraiserFor($employee);
        return !$finalAppraiser || (int) $employee->manager_id !== (int) $finalAppraiser->id;
    }

    /** Check if current user is the employee's direct Reporting Manager (and not appraising themselves). */
    private function isReportingManagerFor(Request $request, HrEmployee $employee): bool
    {
        $user = $request->user();
        if (!$user) return false;

        $me = $this->resolveEmployee($request);
        if (!$me || (int) $me->id === (int) $employee->id) {
            return false;
        }

        return $employee->manager_id && (int) $employee->manager_id === (int) $me->id;
    }

    /**
     * Check if current user is the designated Final Appraiser for a target employee:
     * - Super Admin always has override.
     * - Nobody can finalize their own sheet (unless Super Admin).
     * - For GM's own sheet: CEO (Eranda).
     * - For all other employees: GM (Hasintha).
     */
    private function isFinalAppraiserFor(Request $request, HrEmployee $employee): bool
    {
        $user = $request->user();
        if (!$user) return false;

        if (self::isSuperAdmin($user)) {
            return true;
        }

        $me = $this->resolveEmployee($request);
        if ($me && (int) $me->id === (int) $employee->id) {
            return false;
        }

        $finalAppraiser = $this->resolveFinalAppraiserFor($employee);
        if ($finalAppraiser) {
            if ($me && (int) $me->id === (int) $finalAppraiser->id) {
                return true;
            }
            if ($finalAppraiser->user_id && (int) $finalAppraiser->user_id === (int) $user->id) {
                return true;
            }
        }

        $userEmail = strtolower(trim((string) ($user->email ?? '')));
        if ($this->isGmEmployee($employee)) {
            return $userEmail === self::CEO_EMAIL;
        }

        return $userEmail === self::GM_EMAIL;
    }

    /**
     * Dynamic Appraiser check for a target employee:
     * Either the employee's Reporting Manager or their designated Final Appraiser (GM / CEO for GM / Super Admin).
     * HR Admin does NOT have appraiser/finalizer rights (HR only handles deductions & printing).
     */
    private function isAppraiserFor(Request $request, HrEmployee $employee): bool
    {
        return $this->isFinalAppraiserFor($request, $employee)
            || $this->isReportingManagerFor($request, $employee);
    }

    /** Can the current user view this employee's appraisal? */
    private function canView(Request $request, int $employeeId): bool
    {
        $user = $request->user();
        if (!$user) return false;
        if (self::isSuperAdmin($user) || self::isHr($user)) return true;

        $me = $this->resolveEmployee($request);
        if ($me && (int) $me->id === (int) $employeeId) return true;

        // Approval Managers (Hasintha, Eranda, etc.) can view all employee appraisals
        if (self::isApprovalManager($user)) {
            return true;
        }

        if (!$me) return false;

        $target = HrEmployee::find($employeeId);
        if ($target && (int) $target->manager_id === (int) $me->id) {
            return true;
        }

        return false;
    }

    private function sheetRelations(): array
    {
        return [
            'objectives',
            'evaluator.designation',
            'employee.department',
            'employee.designation',
            'employee.manager.designation',
            'directorApprovedBy:id,name',
            'finalizedBy:id,name',
        ];
    }

    /** Default final appraiser profile (GM Hasintha for all staff; CEO Eranda for GM). */
    private function defaultAppraiser(?HrEmployee $employee = null): ?HrEmployee
    {
        if ($employee) {
            $finalAppraiser = $this->resolveFinalAppraiserFor($employee);
            if ($finalAppraiser) {
                $finalAppraiser->loadMissing('designation');
                return $finalAppraiser;
            }
        }

        return $this->getGmEmployee() ?? $this->getCeoEmployee();
    }

    /** Helper to load active Approval Managers (Hasintha, Eranda, etc.) as employee objects */
    private function getApprovalManagersList(): array
    {
        $approvalSettings = HrSettingController::getApprovalManagerSettings();
        $mgrUserIds = array_map('intval', $approvalSettings['manager_user_ids'] ?? []);
        $mgrEmails = array_map(fn($e) => strtolower(trim((string) $e)), $approvalSettings['manager_emails'] ?? []);

        $users = User::where(function($q) use ($mgrUserIds, $mgrEmails) {
            if (!empty($mgrUserIds)) $q->whereIn('id', $mgrUserIds);
            if (!empty($mgrEmails)) $q->orWhereIn('email', $mgrEmails);
            $q->orWhereIn('email', self::$directorEmails);
        })->get();

        $userIds = $users->pluck('id')->filter()->all();
        $userEmails = $users->pluck('email')->filter()->map(fn($e) => strtolower(trim($e)))->all();

        $employees = HrEmployee::with('designation')
            ->where(function($q) use ($userIds, $userEmails) {
                if (!empty($userIds)) $q->whereIn('user_id', $userIds);
                if (!empty($userEmails)) {
                    $q->orWhereIn('company_email', $userEmails)
                      ->orWhereIn('personal_email', $userEmails);
                }
            })
            ->where('status', '!=', 'inactive')
            ->get();

        return $employees->map(fn($e) => [
            'id'          => $e->id,
            'full_name'   => $e->full_name,
            'designation' => $e->designation?->title,
        ])->values()->all();
    }

    /** Role permissions for a given sheet (null = not yet created). */
    private function permissionsFor(Request $request, ?HrAppraisal $sheet, HrEmployee $employee): array
    {
        $user = $request->user();
        $me = $this->resolveEmployee($request);

        $isSuperAdmin     = self::isSuperAdmin($user);
        $isReportingMgr   = $this->isReportingManagerFor($request, $employee);
        $isFinalAppraiser = $this->isFinalAppraiserFor($request, $employee);
        $isAppraiser      = $isReportingMgr || $isFinalAppraiser;
        $isHr             = self::isHr($user);
        $isSelf           = $me && (int) $me->id === (int) $employee->id;

        $status          = $sheet?->status;
        $notFinal        = $status !== HrAppraisal::STATUS_FINALIZED;
        $isMgrReviewed   = $status === HrAppraisal::STATUS_MANAGER_REVIEWED;
        $hasObjectives   = $sheet && $sheet->objectives->isNotEmpty();
        $allActualMarked = $hasObjectives && $sheet->objectives->every(fn($o) => $o->actual_marks !== null);
        $allFinalMarked  = $hasObjectives && $sheet->objectives->every(fn($o) => $o->final_marks !== null);

        // Reporting Manager can edit objectives, Actual Marks & Line Manager Comments ONLY before submitting to GM
        $mgrCanAct = $isReportingMgr && $notFinal && !$isMgrReviewed;

        // Actual Marks & Line Manager's Comments: editable by Reporting Manager (when distinct from GM, before GM submission) or Super Admin
        $canEditActualMarks = $hasObjectives && $notFinal && (
            ($isReportingMgr && !$isFinalAppraiser && !$isMgrReviewed)
            || ($isSuperAdmin && !$isMgrReviewed)
        );

        // Final Marks & Appraiser's Comments (GM): editable ONLY by Final Appraiser (GM / CEO for GM / Super Admin) before finalization
        $canEditFinalMarks = $hasObjectives && $notFinal && $isFinalAppraiser;

        return [
            'is_reporting_manager'   => $isReportingMgr,
            'is_final_appraiser'     => $isFinalAppraiser,
            'is_appraiser'           => $isAppraiser,
            'is_hr'                  => $isHr,
            'is_self'                => $isSelf,
            'can_edit_objectives'    => ($isFinalAppraiser && $notFinal) || $mgrCanAct,
            'can_edit_achievements'  => $isSelf && $hasObjectives && $status === HrAppraisal::STATUS_OPEN,
            'can_edit_actual_marks'  => $canEditActualMarks,
            'can_edit_final_marks'   => $canEditFinalMarks,
            'can_edit_marks'         => $canEditActualMarks || $canEditFinalMarks,
            // HR cannot set deductions on their own sheet (unless super admin)
            'can_edit_deductions'    => $isHr && $sheet && $notFinal && (!$isSelf || $isSuperAdmin),
            // Line Manager (who is NOT the Final Appraiser) submits their reviewed sheet to GM
            'can_submit_to_gm'       => $isReportingMgr && !$isFinalAppraiser && $hasObjectives && in_array($status, [HrAppraisal::STATUS_OPEN, HrAppraisal::STATUS_SUBMITTED], true),
            'can_submit_to_gm_ready' => $isReportingMgr && !$isFinalAppraiser && $allActualMarked && in_array($status, [HrAppraisal::STATUS_OPEN, HrAppraisal::STATUS_SUBMITTED], true),
            // ONLY Final Appraiser (GM / CEO for GM / Super Admin) can finalize once GM's Final Marks are entered
            'can_finalize'           => $isFinalAppraiser && $allFinalMarked && $notFinal,
            'can_return'             => ($isFinalAppraiser && in_array($status, [HrAppraisal::STATUS_SUBMITTED, HrAppraisal::STATUS_MANAGER_REVIEWED], true))
                                        || ($isReportingMgr && $status === HrAppraisal::STATUS_SUBMITTED),
            'can_reopen'             => $isFinalAppraiser && $status === HrAppraisal::STATUS_FINALIZED,
            'can_print'              => $isHr || $isFinalAppraiser || $isReportingMgr,
        ];
    }

    private function sheetResponse(Request $request, HrEmployee $employee, ?HrAppraisal $sheet, ?string $message = null)
    {
        $employee->loadMissing(['department', 'designation', 'manager.designation']);

        if ($sheet) {
            $sheet->load($this->sheetRelations());
            $sheet->loadCount('revisions');
        }

        $evaluator = $sheet?->evaluator;
        $finalAppraiser = $this->resolveFinalAppraiserFor($employee);
        $approvalManagersList = $this->getApprovalManagersList();

        $appraiserPayload = $finalAppraiser ? [
            'id'          => $finalAppraiser->id,
            'full_name'   => $finalAppraiser->full_name,
            'designation' => $finalAppraiser->designation?->title,
        ] : null;

        $payload = [
            'employee' => [
                'id'          => $employee->id,
                'full_name'   => $employee->full_name,
                'employee_id' => $employee->employee_id,
                'epf_no'      => $employee->epf_no,
                'department'  => $employee->department?->name,
                'designation' => $employee->designation?->title,
                'photo_url'   => $employee->photo_url,
                'manager_id'  => $employee->manager_id,
                'manager'     => $employee->manager ? [
                    'id'          => $employee->manager->id,
                    'full_name'   => $employee->manager->full_name,
                    'designation' => $employee->manager->designation?->title,
                ] : null,
            ],
            'evaluator' => $evaluator ? [
                'id'          => $evaluator->id,
                'full_name'   => $evaluator->full_name,
                'designation' => $evaluator->designation?->title,
            ] : null,
            'appraiser'         => $appraiserPayload,
            'final_appraiser'   => $appraiserPayload,
            'approval_managers' => $approvalManagersList,
            'sheet'       => $sheet,
            'permissions' => $this->permissionsFor($request, $sheet, $employee),
        ];

        if ($message) $payload['message'] = $message;

        return response()->json($payload);
    }

    // ═════════════════════════════════════════════════════════════════════════
    //  Notifications
    // ═════════════════════════════════════════════════════════════════════════

    private function userForEmployee(?HrEmployee $emp): ?User
    {
        if (!$emp) return null;
        if ($emp->user) return $emp->user;
        return !empty($emp->company_email) ? User::where('email', $emp->company_email)->first() : null;
    }

    private function notify(?User $user, string $title, string $message, string $link, $sourceId, string $severity = 'info'): void
    {
        if (!$user) return;
        try {
            $user->notify(new HrNotification([
                'division'  => 'hr',
                'category'  => 'appraisal',
                'severity'  => $severity,
                'title'     => $title,
                'message'   => $message,
                'link'      => $link,
                'source_id' => $sourceId,
            ]));
        } catch (\Throwable $e) {
            Log::error('Appraisal notification error: ' . $e->getMessage());
        }
    }

    private function notifyAppraisersForEmployee(HrEmployee $employee, string $title, string $message, $sourceId): void
    {
        $recipients = collect();

        // 1. If the employee has a distinct Reporting Manager, notify them first for Stage 1 review
        if ($this->hasDistinctReportingManager($employee)) {
            $manager = $employee->relationLoaded('manager')
                ? $employee->manager
                : HrEmployee::with('user')->find($employee->manager_id);
            $managerUser = $this->userForEmployee($manager);
            if ($managerUser) {
                $recipients->push($managerUser);
            }
        } else {
            // Otherwise, notify the Final Appraiser directly (GM / CEO for GM)
            $finalAppraiser = $this->resolveFinalAppraiserFor($employee);
            $finalUser = $this->userForEmployee($finalAppraiser);
            if ($finalUser) {
                $recipients->push($finalUser);
            }
        }

        // 2. HR Admins & Super Admins (for visibility & deductions)
        $hrUsers = User::whereIn('role', ['solar_hr_admin', 'super_admin'])
            ->orWhereHas('roles', fn($r) => $r->whereIn('name', ['solar_hr_admin', 'super_admin']))
            ->get();
        $recipients = $recipients->concat($hrUsers)->unique('id');

        // Do not notify employee themselves
        $recipients = $recipients->filter(fn($u) => (int) $u->id !== (int) $employee->user_id);

        foreach ($recipients as $u) {
            $link = (in_array($u->role, ['solar_hr_admin', 'super_admin'], true) || (method_exists($u, 'hasRole') && $u->hasRole('super_admin')))
                ? "/solar/hr/admin/appraisals"
                : "/solar/hr/portal/appraisals?tab=team";
            $this->notify($u, $title, $message, $link, $sourceId);
        }
    }

    // ═════════════════════════════════════════════════════════════════════════
    //  Read endpoints
    // ═════════════════════════════════════════════════════════════════════════

    /** GET appraisals/sheet?employee_id=&month= (employee_id omitted = my own sheet) */
    public function sheet(Request $request)
    {
        $this->ensureFinalMarksColumnExists();
        $month = $request->get('month', Carbon::now()->format('Y-m'));
        if (!preg_match('/^\d{4}-\d{2}$/', $month)) {
            return response()->json(['message' => 'Invalid month'], 422);
        }

        if ($request->filled('employee_id')) {
            $employee = HrEmployee::with(['department', 'designation', 'manager.designation'])->findOrFail($request->employee_id);
            if (!$this->canView($request, $employee->id)) {
                return response()->json(['message' => 'Unauthorized'], 403);
            }
        } else {
            $employee = $this->resolveEmployee($request);
            if (!$employee) {
                return response()->json(['message' => 'Employee profile not found'], 404);
            }
            $employee->load(['department', 'designation', 'manager.designation']);
        }

        $sheet = HrAppraisal::where('employee_id', $employee->id)
            ->where('period_month', $month)
            ->first();

        return $this->sheetResponse($request, $employee, $sheet);
    }

    /** GET appraisals/my — my appraisal history (for month quick-switch) */
    public function myAppraisals(Request $request)
    {
        $employee = $this->resolveEmployee($request);
        if (!$employee) return response()->json([]);

        return response()->json(
            HrAppraisal::where('employee_id', $employee->id)
                ->orderByDesc('period_month')
                ->get(['id', 'period_month', 'status', 'final_score', 'grade', 'performance_level'])
        );
    }

    /** GET appraisals/board?month=&search=&department_id= — Reporting Manager / Approval Managers / HR overview of employees */
    public function board(Request $request)
    {
        $user = $request->user();
        $me = $this->resolveEmployee($request);
        $isHr = self::isHr($user);
        $isApprovalMgr = self::isApprovalManager($user);
        $isManager = $this->isReportingManager($me);

        if (!$isHr && !$isApprovalMgr && !$isManager) {
            return response()->json(['message' => 'Unauthorized'], 403);
        }

        $month = $request->get('month', Carbon::now()->format('Y-m'));

        $empQuery = HrEmployee::with(['department', 'designation', 'manager.designation'])
            ->whereIn('status', ['active', 'probation', 'on_leave'])
            ->orderBy('full_name');

        // Line Managers who are NOT HR and NOT Approval Managers only see employees who report to them
        if (!$isHr && !$isApprovalMgr && $me) {
            $empQuery->where('manager_id', $me->id);
        }

        if ($request->filled('department_id')) {
            $empQuery->where('department_id', $request->department_id);
        }
        if ($request->filled('search')) {
            $s = $request->search;
            $empQuery->where(fn($q) => $q->where('full_name', 'like', "%{$s}%")->orWhere('employee_id', 'like', "%{$s}%"));
        }

        $employees = $empQuery->get();

        $this->ensureFinalMarksColumnExists();

        $sheets = HrAppraisal::with(['objectives:id,appraisal_id,weight,actual_marks,final_marks,status', 'evaluator.designation'])
            ->where('period_month', $month)
            ->whereIn('employee_id', $employees->pluck('id'))
            ->get()
            ->keyBy('employee_id');

        $approvalManagersList = $this->getApprovalManagersList();

        $summary = [
            'total'            => $employees->count(),
            'not_assigned'     => 0,
            'open'             => 0,
            'submitted'        => 0,
            'manager_reviewed' => 0,
            'finalized'        => 0,
            'hr_pending'       => 0,
        ];

        $rows = $employees->map(function ($emp) use ($sheets, &$summary, $approvalManagersList) {
            $sheet = $sheets->get($emp->id);
            $objCount = $sheet ? $sheet->objectives->count() : 0;

            if (!$sheet || $objCount === 0) {
                $summary['not_assigned']++;
            } else {
                $summary[$sheet->status] = ($summary[$sheet->status] ?? 0) + 1;
                if (!$sheet->hr_reviewed_at && $sheet->status !== HrAppraisal::STATUS_FINALIZED) {
                    $summary['hr_pending']++;
                }
            }

            $evaluator = $sheet?->evaluator;
            $finalAppraiser = $this->resolveFinalAppraiserFor($emp);

            return [
                'employee' => [
                    'id'          => $emp->id,
                    'full_name'   => $emp->full_name,
                    'employee_id' => $emp->employee_id,
                    'epf_no'      => $emp->epf_no,
                    'department'  => $emp->department?->name,
                    'designation' => $emp->designation?->title,
                    'photo_url'   => $emp->photo_url,
                    'manager_id'  => $emp->manager_id,
                    'manager'     => $emp->manager ? [
                        'id'          => $emp->manager->id,
                        'full_name'   => $emp->manager->full_name,
                        'designation' => $emp->manager->designation?->title,
                    ] : null,
                    'evaluator'   => $evaluator ? [
                        'id'          => $evaluator->id,
                        'full_name'   => $evaluator->full_name,
                        'designation' => $evaluator->designation?->title,
                    ] : null,
                    'appraiser'   => $finalAppraiser ? [
                        'id'          => $finalAppraiser->id,
                        'full_name'   => $finalAppraiser->full_name,
                        'designation' => $finalAppraiser->designation?->title,
                    ] : null,
                    'approval_managers' => $approvalManagersList,
                ],
                'sheet' => $sheet ? [
                    'id'                   => $sheet->id,
                    'status'               => $objCount === 0 ? 'not_assigned' : $sheet->status,
                    'objectives_count'     => $objCount,
                    'completed_count'      => $sheet->objectives->where('status', 'completed')->count(),
                    'actual_marks_entered' => $sheet->objectives->whereNotNull('actual_marks')->count(),
                    'final_marks_entered'  => $sheet->objectives->whereNotNull('final_marks')->count(),
                    'marks_entered'        => $sheet->objectives->whereNotNull('final_marks')->count(),
                    'objective_score'      => (float) $sheet->objective_score,
                    'attendance_deduction' => (float) $sheet->attendance_deduction,
                    'misconduct_deduction' => (float) $sheet->misconduct_deduction,
                    'final_score'          => (float) $sheet->final_score,
                    'grade'                => $sheet->grade,
                    'hr_reviewed'          => (bool) $sheet->hr_reviewed_at,
                    'submitted_at'         => $sheet->submitted_at,
                    'manager_evaluated_at' => $sheet->manager_evaluated_at,
                    'finalized_at'         => $sheet->finalized_at,
                ] : null,
            ];
        })->values();

        return response()->json([
            'month'             => $month,
            'summary'           => $summary,
            'rows'              => $rows,
            'approval_managers' => $approvalManagersList,
        ]);
    }

    /** GET appraisals/{id} — full sheet (printable scorecard) */
    public function show(Request $request, $id)
    {
        $appraisal = HrAppraisal::with($this->sheetRelations())->findOrFail($id);
        if (!$this->canView($request, $appraisal->employee_id)) {
            return response()->json(['message' => 'Unauthorized'], 403);
        }
        if (!$appraisal->evaluator) {
            $appraisal->setRelation('evaluator', $appraisal->employee?->manager ?? $this->defaultAppraiser($appraisal->employee));
        }
        $finalAppraiser = $appraisal->employee ? $this->resolveFinalAppraiserFor($appraisal->employee) : null;
        $data = $appraisal->toArray();
        $data['final_appraiser'] = $finalAppraiser ? [
            'id'          => $finalAppraiser->id,
            'full_name'   => $finalAppraiser->full_name,
            'designation' => $finalAppraiser->designation?->title,
        ] : null;
        return response()->json($data);
    }

    /** GET appraisals/{id}/revisions — objective change history */
    public function revisions(Request $request, $id)
    {
        $appraisal = HrAppraisal::findOrFail($id);
        if (!$this->canView($request, $appraisal->employee_id)) {
            return response()->json(['message' => 'Unauthorized'], 403);
        }

        return response()->json(
            HrAppraisalObjectiveRevision::with('changedBy:id,name')
                ->where('appraisal_id', $appraisal->id)
                ->latest()
                ->get()
        );
    }

    // ═════════════════════════════════════════════════════════════════════════
    //  Appraiser: Objectives (Objective / Weight / Deadline)
    // ═════════════════════════════════════════════════════════════════════════

    private static bool $subtasksColumnChecked = false;
    private function ensureSubtasksColumnExists(): void
    {
        if (self::$subtasksColumnChecked) return;
        self::$subtasksColumnChecked = true;
        try {
            if (!\Illuminate\Support\Facades\Schema::hasColumn('hr_appraisal_objectives', 'subtasks')) {
                \Illuminate\Support\Facades\Schema::table('hr_appraisal_objectives', function (\Illuminate\Database\Schema\Blueprint $table) {
                    $table->json('subtasks')->nullable()->after('description');
                });
            }
        } catch (\Throwable $e) {}
    }

    private static bool $finalMarksColumnChecked = false;
    private function ensureFinalMarksColumnExists(): void
    {
        if (self::$finalMarksColumnChecked) return;
        self::$finalMarksColumnChecked = true;
        try {
            if (!\Illuminate\Support\Facades\Schema::hasColumn('hr_appraisal_objectives', 'final_marks')) {
                \Illuminate\Support\Facades\Schema::table('hr_appraisal_objectives', function (\Illuminate\Database\Schema\Blueprint $table) {
                    $table->decimal('final_marks', 5, 2)->nullable()->after('actual_marks');
                });
            }
        } catch (\Throwable $e) {}
    }

    /** PUT appraisals/objectives — body: employee_id, month, objectives[], reason */
    public function saveObjectives(Request $request)
    {
        $this->ensureSubtasksColumnExists();
        $user = $request->user();

        $validated = $request->validate([
            'employee_id'               => 'required|exists:hr_employees,id',
            'month'                     => ['required', 'regex:/^\d{4}-\d{2}$/'],
            'objectives'                => 'required|array|min:1',
            'objectives.*.id'           => 'nullable|integer',
            'objectives.*.title'        => 'required|string|max:500',
            'objectives.*.description'  => 'nullable|string|max:5000',
            'objectives.*.weight'       => 'required|numeric|min:1|max:100',
            'objectives.*.deadline'     => 'nullable|date',
            'objectives.*.subtasks'     => 'nullable|array',
            'reason'                    => 'nullable|string|max:1000',
        ], [
            'objectives.*.title.required'  => 'Every objective needs a title.',
            'objectives.*.weight.required' => 'Every objective needs a weight.',
        ]);

        $employee = HrEmployee::findOrFail($validated['employee_id']);
        $existingSheet = HrAppraisal::with('objectives')
            ->where('employee_id', $employee->id)
            ->where('period_month', $validated['month'])
            ->first();
        $perms = $this->permissionsFor($request, $existingSheet, $employee);
        if (!$perms['can_edit_objectives']) {
            return response()->json(['message' => 'Only the employee\'s Reporting Manager (before GM submission) or Final Appraiser can set objectives.'], 403);
        }

        $totalWeight = round(array_sum(array_map(fn($o) => (float) $o['weight'], $validated['objectives'])), 2);
        if (abs($totalWeight - 100.0) > 0.01) {
            return response()->json(['message' => "Total weight must equal 100%. Current total: {$totalWeight}%"], 422);
        }

        $appraiserEmp = $this->resolveEmployee($request);

        $sheet = HrAppraisal::firstOrCreate(
            ['employee_id' => $employee->id, 'period_month' => $validated['month']],
            ['status' => HrAppraisal::STATUS_OPEN, 'evaluator_id' => $appraiserEmp?->id ?? $employee->manager_id]
        );

        if ($sheet->status === HrAppraisal::STATUS_FINALIZED) {
            return response()->json(['message' => 'This appraisal is finalized. Reopen it to change objectives.'], 422);
        }

        $existing = $sheet->objectives()->get()->keyBy('id');
        $wasAssigned = $existing->isNotEmpty();

        // ── Build change set ──
        $snapshot = fn($o) => [
            'title'       => $o['title'],
            'description' => $o['description'] ?? null,
            'subtasks'    => $o['subtasks'] ?? [],
            'weight'      => round((float) $o['weight'], 2),
            'deadline'    => !empty($o['deadline']) ? Carbon::parse($o['deadline'])->format('Y-m-d') : null,
        ];

        $changes = [];
        $keptIds = [];
        foreach ($validated['objectives'] as $idx => $incoming) {
            $new = $snapshot($incoming);
            $id = $incoming['id'] ?? null;

            if ($id && $existing->has($id)) {
                $keptIds[] = $id;
                $cur = $existing->get($id);
                $old = [
                    'title'       => $cur->title,
                    'description' => $cur->description,
                    'subtasks'    => $cur->subtasks ?? [],
                    'weight'      => round((float) $cur->weight, 2),
                    'deadline'    => $cur->deadline?->format('Y-m-d'),
                ];
                if ($old !== $new) {
                    $changes[] = ['action' => 'updated', 'id' => $id, 'old' => $old, 'new' => $new, 'order' => $idx + 1];
                } else {
                    $changes[] = ['action' => 'unchanged', 'id' => $id, 'order' => $idx + 1];
                }
            } else {
                $changes[] = ['action' => 'added', 'id' => null, 'old' => null, 'new' => $new, 'order' => $idx + 1];
            }
        }
        foreach ($existing as $id => $cur) {
            if (!in_array($id, $keptIds, true)) {
                $changes[] = [
                    'action' => 'removed', 'id' => $id, 'order' => null, 'new' => null,
                    'old' => [
                        'title'       => $cur->title,
                        'description' => $cur->description,
                        'subtasks'    => $cur->subtasks ?? [],
                        'weight'      => round((float) $cur->weight, 2),
                        'deadline'    => $cur->deadline?->format('Y-m-d'),
                    ],
                ];
            }
        }

        $realChanges = array_values(array_filter($changes, fn($c) => $c['action'] !== 'unchanged'));
        $reason = trim($validated['reason'] ?? '');

        if ($wasAssigned && empty($realChanges)) {
            return $this->sheetResponse($request, $employee, $sheet, 'No changes to save.');
        }
        if ($wasAssigned && $reason === '') {
            return response()->json(['message' => 'Please enter a reason for changing the objectives.'], 422);
        }

        DB::transaction(function () use ($sheet, $changes, $wasAssigned, $reason, $user) {
            foreach ($changes as $c) {
                if ($c['action'] === 'unchanged') {
                    HrAppraisalObjective::where('id', $c['id'])->update(['order_num' => $c['order']]);
                    continue;
                }

                if ($c['action'] === 'added') {
                    $obj = $sheet->objectives()->create([
                        'order_num'   => $c['order'],
                        'title'       => $c['new']['title'],
                        'description' => $c['new']['description'] ?? null,
                        'subtasks'    => $c['new']['subtasks'] ?? [],
                        'weight'      => $c['new']['weight'],
                        'deadline'    => $c['new']['deadline'],
                        'status'      => 'not_started',
                    ]);
                    $objectiveId = $obj->id;
                } elseif ($c['action'] === 'updated') {
                    $obj = HrAppraisalObjective::find($c['id']);
                    $obj->fill([
                        'order_num'   => $c['order'],
                        'title'       => $c['new']['title'],
                        'description' => $c['new']['description'] ?? null,
                        'subtasks'    => $c['new']['subtasks'] ?? [],
                        'weight'      => $c['new']['weight'],
                        'deadline'    => $c['new']['deadline'],
                    ]);
                    // Marks above the new weight are no longer valid
                    if ($obj->actual_marks !== null && (float) $obj->actual_marks > (float) $c['new']['weight']) {
                        $obj->actual_marks = null;
                    }
                    if ($obj->final_marks !== null && (float) $obj->final_marks > (float) $c['new']['weight']) {
                        $obj->final_marks = null;
                    }
                    $obj->save();
                    $objectiveId = $obj->id;
                } else { // removed
                    HrAppraisalObjective::where('id', $c['id'])->delete();
                    $objectiveId = $c['id'];
                }

                if ($wasAssigned) {
                    HrAppraisalObjectiveRevision::create([
                        'appraisal_id' => $sheet->id,
                        'objective_id' => $objectiveId,
                        'action'       => $c['action'],
                        'old_values'   => $c['old'],
                        'new_values'   => $c['new'],
                        'reason'       => $reason,
                        'changed_by'   => $user->id,
                    ]);
                }
            }

            // Objectives changed after the employee submitted -> back to Open for review
            if ($wasAssigned && $sheet->status === HrAppraisal::STATUS_SUBMITTED) {
                $sheet->status = HrAppraisal::STATUS_OPEN;
                $sheet->submitted_at = null;
            }

            $sheet->recalculateScores();
        });

        $monthLabel = Carbon::parse($sheet->period_month . '-01')->format('F Y');
        $empUser = $this->userForEmployee($employee);
        if ($wasAssigned) {
            $this->notify($empUser, 'Objectives Updated',
                "Your objectives for {$monthLabel} were updated. Reason: {$reason}",
                '/solar/hr/portal/appraisals', $sheet->id, 'warning');
        } else {
            $this->notify($empUser, 'Monthly Objectives Assigned',
                "Your objectives for {$monthLabel} have been assigned. Please review them.",
                '/solar/hr/portal/appraisals', $sheet->id);
        }

        return $this->sheetResponse($request, $employee, $sheet->fresh(),
            $wasAssigned ? 'Objectives updated and change recorded.' : 'Objectives assigned successfully.');
    }

    // ═════════════════════════════════════════════════════════════════════════
    //  Employee: Achievement & Status
    // ═════════════════════════════════════════════════════════════════════════

    /** PUT appraisals/{id}/achievements — body: objectives[{id, achievement, status}], employee_comments, submit */
    public function saveAchievements(Request $request, $id)
    {
        $sheet = HrAppraisal::with(['objectives', 'employee.manager.user'])->findOrFail($id);
        $me = $this->resolveEmployee($request);

        if (!$me || $sheet->employee_id !== $me->id) {
            return response()->json(['message' => 'Only the employee can fill achievements.'], 403);
        }
        if ($sheet->status !== HrAppraisal::STATUS_OPEN) {
            return response()->json(['message' => 'This appraisal has already been submitted.'], 422);
        }

        $this->ensureSubtasksColumnExists();
        $validated = $request->validate([
            'objectives'               => 'required|array',
            'objectives.*.id'          => 'required|integer',
            'objectives.*.achievement' => 'nullable|string|max:5000',
            'objectives.*.status'      => 'required|in:' . implode(',', self::OBJ_STATUSES),
            'objectives.*.subtasks'    => 'nullable|array',
            'employee_comments'        => 'nullable|string|max:5000',
            'submit'                   => 'nullable|boolean',
        ]);

        $submit = !empty($validated['submit']);
        $objectives = $sheet->objectives->keyBy('id');

        if ($submit) {
            foreach ($validated['objectives'] as $o) {
                $obj = $objectives->get($o['id']);
                if ($obj && $o['status'] !== 'not_started' && trim($o['achievement'] ?? '') === '') {
                    // Check if subtasks have achievements filled
                    $hasSubtaskAchievement = false;
                    if (!empty($o['subtasks']) && is_array($o['subtasks'])) {
                        foreach ($o['subtasks'] as $st) {
                            if (!empty(trim($st['achievement'] ?? ''))) {
                                $hasSubtaskAchievement = true;
                                break;
                            }
                        }
                    }
                    if (!$hasSubtaskAchievement) {
                        return response()->json(['message' => "Please describe your achievement for \"{$obj->title}\"."], 422);
                    }
                }
            }
        }

        DB::transaction(function () use ($sheet, $validated, $objectives, $submit) {
            foreach ($validated['objectives'] as $o) {
                if (!$objectives->has($o['id'])) continue;
                $updateData = [
                    'achievement' => $o['achievement'] ?? null,
                    'status'      => $o['status'],
                ];
                if (isset($o['subtasks'])) {
                    $updateData['subtasks'] = $o['subtasks'];
                }
                HrAppraisalObjective::where('id', $o['id'])->update($updateData);
            }

            $sheet->employee_comments = $validated['employee_comments'] ?? $sheet->employee_comments;
            if ($submit) {
                $sheet->status = HrAppraisal::STATUS_SUBMITTED;
                $sheet->submitted_at = Carbon::now();
            }
            $sheet->save();
        });

        if ($submit) {
            $monthLabel = Carbon::parse($sheet->period_month . '-01')->format('F Y');
            $this->notifyAppraisersForEmployee($sheet->employee, 'Appraisal Submitted',
                "{$sheet->employee->full_name} submitted achievements for {$monthLabel}. Ready for marks.",
                $sheet->id);
        }

        return $this->sheetResponse($request, $sheet->employee, $sheet->fresh(),
            $submit ? 'Submitted to your Appraiser.' : 'Progress saved.');
    }

    // ═════════════════════════════════════════════════════════════════════════
    //  Appraiser: Actual Marks & Comments
    // ═════════════════════════════════════════════════════════════════════════

    /** PUT appraisals/{id}/marks — body: objectives[{id, actual_marks, final_marks}], manager_comments, director_comments */
    public function saveMarks(Request $request, $id)
    {
        $this->ensureFinalMarksColumnExists();
        $sheet = HrAppraisal::with(['objectives', 'employee'])->findOrFail($id);
        $perms = $this->permissionsFor($request, $sheet, $sheet->employee);
        if (!$perms['can_edit_marks']) {
            if ($sheet->status === HrAppraisal::STATUS_FINALIZED) {
                return response()->json(['message' => 'This appraisal is finalized. Reopen it to change marks.'], 422);
            }
            if ($sheet->status === HrAppraisal::STATUS_MANAGER_REVIEWED && $perms['is_reporting_manager'] && !$perms['is_final_appraiser']) {
                return response()->json(['message' => 'This appraisal has already been submitted to the GM for finalization.'], 422);
            }
            return response()->json(['message' => 'Only the employee\'s Reporting Manager or Final Appraiser can enter marks.'], 403);
        }

        $validated = $request->validate([
            'objectives'                => 'required|array',
            'objectives.*.id'           => 'required|integer',
            'objectives.*.actual_marks' => 'nullable|numeric|min:0',
            'objectives.*.final_marks'  => 'nullable|numeric|min:0',
            'manager_comments'          => 'nullable|string|max:5000',
            'director_comments'         => 'nullable|string|max:5000',
            'appraiser_comments'        => 'nullable|string|max:5000',
        ]);

        $objectives = $sheet->objectives->keyBy('id');
        foreach ($validated['objectives'] as $o) {
            $obj = $objectives->get($o['id']);
            if (!$obj) continue;
            if ($perms['can_edit_actual_marks'] && array_key_exists('actual_marks', $o) && $o['actual_marks'] !== null && (float) $o['actual_marks'] > (float) $obj->weight) {
                return response()->json([
                    'message' => "Actual Marks for \"{$obj->title}\" cannot exceed its weight (" . (float) $obj->weight . ").",
                ], 422);
            }
            if ($perms['can_edit_final_marks'] && array_key_exists('final_marks', $o) && $o['final_marks'] !== null && (float) $o['final_marks'] > (float) $obj->weight) {
                return response()->json([
                    'message' => "Final Marks for \"{$obj->title}\" cannot exceed its weight (" . (float) $obj->weight . ").",
                ], 422);
            }
        }

        $appraiserEmp = $this->resolveEmployee($request);

        DB::transaction(function () use ($sheet, $validated, $objectives, $appraiserEmp, $perms) {
            foreach ($validated['objectives'] as $o) {
                if (!$objectives->has($o['id'])) continue;
                $updateFields = [];
                if ($perms['can_edit_actual_marks'] && array_key_exists('actual_marks', $o)) {
                    $updateFields['actual_marks'] = $o['actual_marks'] !== null ? round((float) $o['actual_marks'], 2) : null;
                }
                if ($perms['can_edit_final_marks'] && array_key_exists('final_marks', $o)) {
                    $updateFields['final_marks'] = $o['final_marks'] !== null ? round((float) $o['final_marks'], 2) : null;
                }
                if (!empty($updateFields)) {
                    HrAppraisalObjective::where('id', $o['id'])->update($updateFields);
                }
            }

            if ($perms['can_edit_actual_marks'] && array_key_exists('manager_comments', $validated)) {
                $sheet->manager_comments = $validated['manager_comments'];
            }
            if ($perms['can_edit_final_marks']) {
                if (array_key_exists('director_comments', $validated)) {
                    $sheet->director_comments = $validated['director_comments'];
                } elseif (array_key_exists('appraiser_comments', $validated)) {
                    $sheet->director_comments = $validated['appraiser_comments'];
                }
            }

            if ($perms['is_reporting_manager'] && !$perms['is_final_appraiser']) {
                $sheet->manager_evaluated_at = Carbon::now();
                if ($appraiserEmp) {
                    $sheet->evaluator_id = $appraiserEmp->id;
                }
            } elseif (!$sheet->evaluator_id) {
                if ($appraiserEmp) {
                    $sheet->evaluator_id = $appraiserEmp->id;
                } elseif ($sheet->employee?->manager_id) {
                    $sheet->evaluator_id = $sheet->employee->manager_id;
                }
            }
            $sheet->recalculateScores();
        });

        return $this->sheetResponse($request, $sheet->employee, $sheet->fresh(), 'Marks saved.');
    }

    // ═════════════════════════════════════════════════════════════════════════
    //  HR: Attendance & Misconduct
    // ═════════════════════════════════════════════════════════════════════════

    /** PUT appraisals/{id}/deductions */
    public function saveDeductions(Request $request, $id)
    {
        $user = $request->user();
        $sheet = HrAppraisal::with(['objectives', 'employee'])->findOrFail($id);
        $perms = $this->permissionsFor($request, $sheet, $sheet->employee);

        if (!$perms['is_hr']) {
            return response()->json(['message' => 'Only HR can enter attendance & misconduct.'], 403);
        }
        if (!$perms['can_edit_deductions']) {
            return response()->json(['message' => 'Deductions cannot be changed on this appraisal.'], 422);
        }

        $validated = $request->validate([
            'attendance_deduction'       => 'required|numeric|min:0|max:10',
            'attendance_deduction_notes' => 'nullable|string|max:2000',
            'misconduct_deduction'       => 'required|numeric|min:0|max:30',
            'misconduct_deduction_notes' => 'nullable|string|max:2000',
        ]);

        $sheet->fill($validated);
        $sheet->misconduct_severity = match (true) {
            (float) $validated['misconduct_deduction'] <= 0  => 'none',
            (float) $validated['misconduct_deduction'] <= 10 => 'minor',
            (float) $validated['misconduct_deduction'] < 20  => 'moderate',
            default                                         => 'serious',
        };
        $sheet->hr_reviewed_by = $user->id;
        $sheet->hr_reviewed_at = Carbon::now();
        $sheet->recalculateScores();

        return $this->sheetResponse($request, $sheet->employee, $sheet->fresh(), 'Attendance & misconduct saved.');
    }

    /** GET appraisals/{id}/suggest-attendance — HR helper based on clock records */
    public function suggestAttendanceDeduction(Request $request, $id)
    {
        $user = $request->user();
        if (!self::isHr($user)) {
            return response()->json(['message' => 'Unauthorized'], 403);
        }

        $appraisal = HrAppraisal::findOrFail($id);
        $month = $appraisal->period_month;
        $empId = $appraisal->employee_id;

        $attendances = HrAttendance::where('employee_id', $empId)
            ->where('date', 'like', "{$month}%")
            ->get();

        $lateCount = $attendances->where('status', 'late')->count();
        $absentCount = $attendances->where('status', 'absent')->count();
        $unclosedCount = $attendances->where('is_auto_clock_out', true)->count();

        $shortLeaveHours = HrLeave::where('employee_id', $empId)
            ->where('status', 'approved')
            ->where('leave_type', 'short')
            ->where('start_date', 'like', "{$month}%")
            ->sum('hours_count');

        // 0.5 per late, 2.0 per absence, 0.5 per auto clock-out, 0.5 per short-leave hour above 4h. Cap 10.
        $calc = ($lateCount * 0.5) + ($absentCount * 2.0) + ($unclosedCount * 0.5) + (max(0, $shortLeaveHours - 4) * 0.5);
        $suggested = round(min(10.0, max(0.0, $calc)), 1);

        $parts = [];
        if ($lateCount > 0) $parts[] = "{$lateCount} late arrival(s)";
        if ($absentCount > 0) $parts[] = "{$absentCount} absent day(s)";
        if ($unclosedCount > 0) $parts[] = "{$unclosedCount} missed clock-out(s)";
        if ($shortLeaveHours > 4) $parts[] = 'Excess short leave (' . ($shortLeaveHours - 4) . 'h over limit)';

        return response()->json([
            'suggested_deduction' => $suggested,
            'suggested_notes'     => empty($parts) ? "Clean attendance record for {$month}." : implode(', ', $parts),
        ]);
    }

    // ═════════════════════════════════════════════════════════════════════════
    //  Reporting Manager -> GM Submission & Final Appraiser Actions
    // ═════════════════════════════════════════════════════════════════════════

    /**
     * POST appraisals/{id}/submit-to-gm
     * Reporting Manager saves marks/comments (if provided) and submits the appraisal to the Final Appraiser (GM).
     * Line Managers can NEVER finalize an appraisal directly.
     */
    public function submitToGm(Request $request, $id)
    {
        $this->ensureFinalMarksColumnExists();
        $sheet = HrAppraisal::with(['objectives', 'employee.manager'])->findOrFail($id);
        $perms = $this->permissionsFor($request, $sheet, $sheet->employee);

        if (!$perms['can_submit_to_gm']) {
            return response()->json([
                'message' => 'Only the employee\'s Reporting Manager can submit this appraisal to the GM before it is finalized.',
            ], 403);
        }

        // Persist Line Manager's actual_marks & manager_comments if sent with submission
        if ($request->has('objectives')) {
            $validated = $request->validate([
                'objectives'                => 'required|array',
                'objectives.*.id'           => 'required|integer',
                'objectives.*.actual_marks' => 'nullable|numeric|min:0',
                'manager_comments'          => 'nullable|string|max:5000',
            ]);

            $objectives = $sheet->objectives->keyBy('id');
            foreach ($validated['objectives'] as $o) {
                $obj = $objectives->get($o['id']);
                if (!$obj) continue;
                if ($o['actual_marks'] !== null && (float) $o['actual_marks'] > (float) $obj->weight) {
                    return response()->json([
                        'message' => "Actual Marks for \"{$obj->title}\" cannot exceed its weight (" . (float) $obj->weight . ").",
                    ], 422);
                }
            }

            DB::transaction(function () use ($sheet, $validated, $objectives) {
                foreach ($validated['objectives'] as $o) {
                    if (!$objectives->has($o['id'])) continue;
                    HrAppraisalObjective::where('id', $o['id'])->update([
                        'actual_marks' => $o['actual_marks'] !== null ? round((float) $o['actual_marks'], 2) : null,
                    ]);
                }
                if (array_key_exists('manager_comments', $validated)) {
                    $sheet->manager_comments = $validated['manager_comments'];
                }
                $sheet->save();
            });

            $sheet->load('objectives');
        }

        $allMarked = $sheet->objectives->isNotEmpty()
            && $sheet->objectives->every(fn($o) => $o->actual_marks !== null);

        if (!$allMarked) {
            return response()->json([
                'message' => 'Please enter Actual Marks for every objective before submitting to the GM.',
            ], 422);
        }

        $managerEmp = $this->resolveEmployee($request);
        $lineManagerTotal = round($sheet->objectives->sum(fn($o) => (float) ($o->actual_marks ?? 0)), 2);

        $sheet->status = HrAppraisal::STATUS_MANAGER_REVIEWED;
        $sheet->manager_evaluated_at = Carbon::now();
        if ($managerEmp) {
            $sheet->evaluator_id = $managerEmp->id;
        }
        $sheet->recalculateScores();

        // Notify the Final Appraiser (GM Hasintha / CEO Eranda)
        $finalAppraiser = $this->resolveFinalAppraiserFor($sheet->employee);
        $finalUser = $this->userForEmployee($finalAppraiser);
        $monthLabel = Carbon::parse($sheet->period_month . '-01')->format('F Y');
        $mgrName = $managerEmp?->full_name ?? 'Reporting Manager';

        if ($finalUser && (int) $finalUser->id !== (int) $sheet->employee?->user_id) {
            $this->notify(
                $finalUser,
                "Appraisal Ready for Finalization: {$sheet->employee->full_name}",
                "{$mgrName} has reviewed {$sheet->employee->full_name}'s {$monthLabel} appraisal (Line Manager Marks: {$lineManagerTotal}/100). Please enter Final Marks and finalize.",
                "/solar/hr/portal/appraisals?tab=team",
                $sheet->id,
                'info'
            );
        }

        $appraiserLabel = $finalAppraiser?->full_name ?? 'GM';
        return $this->sheetResponse(
            $request,
            $sheet->employee,
            $sheet->fresh(),
            "Submitted to {$appraiserLabel} for final review and finalization."
        );
    }

    public function finalize(Request $request, $id)
    {
        $this->ensureFinalMarksColumnExists();
        $user = $request->user();
        $sheet = HrAppraisal::with(['objectives', 'employee'])->findOrFail($id);
        $perms = $this->permissionsFor($request, $sheet, $sheet->employee);

        if (!$perms['is_final_appraiser']) {
            return response()->json(['message' => 'Only the designated Final Appraiser (GM) can finalize appraisals.'], 403);
        }

        // Persist GM's final_marks & director_comments sent along with finalization
        if ($request->has('objectives')) {
            $validated = $request->validate([
                'objectives'               => 'required|array',
                'objectives.*.id'          => 'required|integer',
                'objectives.*.final_marks' => 'nullable|numeric|min:0',
                'director_comments'        => 'nullable|string|max:5000',
            ]);

            $objectives = $sheet->objectives->keyBy('id');
            foreach ($validated['objectives'] as $o) {
                $obj = $objectives->get($o['id']);
                if (!$obj) continue;
                if (array_key_exists('final_marks', $o) && $o['final_marks'] !== null && (float) $o['final_marks'] > (float) $obj->weight) {
                    return response()->json([
                        'message' => "Final Marks for \"{$obj->title}\" cannot exceed its weight (" . (float) $obj->weight . ").",
                    ], 422);
                }
            }

            DB::transaction(function () use ($sheet, $validated, $objectives) {
                foreach ($validated['objectives'] as $o) {
                    if (!$objectives->has($o['id'])) continue;
                    if (array_key_exists('final_marks', $o)) {
                        HrAppraisalObjective::where('id', $o['id'])->update([
                            'final_marks' => $o['final_marks'] !== null ? round((float) $o['final_marks'], 2) : null,
                        ]);
                    }
                }
                if (array_key_exists('director_comments', $validated)) {
                    $sheet->director_comments = $validated['director_comments'];
                }
                $sheet->save();
            });

            $sheet->load('objectives');
            $perms = $this->permissionsFor($request, $sheet, $sheet->employee);
        }

        if (!$perms['can_finalize']) {
            return response()->json(['message' => 'Enter Final Marks (GM) for every objective before finalizing.'], 422);
        }

        $appraiserEmp = $this->resolveEmployee($request);
        if (!$sheet->evaluator_id && $appraiserEmp) {
            $sheet->evaluator_id = $appraiserEmp->id;
        }

        $sheet->status = HrAppraisal::STATUS_FINALIZED;
        $sheet->director_approved_by = $user->id;
        $sheet->director_approved_at = Carbon::now();
        $sheet->finalized_by = $user->id;
        $sheet->finalized_at = Carbon::now();
        $sheet->recalculateScores();

        $monthLabel = Carbon::parse($sheet->period_month . '-01')->format('F Y');
        $this->notify($this->userForEmployee($sheet->employee),
            "Monthly Performance Grade: {$sheet->grade}",
            "Your appraisal for {$monthLabel} is finalized. Total: " . (float) $sheet->final_score . " ({$sheet->performance_level}).",
            '/solar/hr/portal/appraisals', $sheet->id,
            in_array($sheet->grade, ['S1', 'S2']) ? 'success' : 'info');

        return $this->sheetResponse($request, $sheet->employee, $sheet->fresh(), "Appraisal finalized — Grade {$sheet->grade}.");
    }

    public function returnToEmployee(Request $request, $id)
    {
        $sheet = HrAppraisal::with(['objectives', 'employee.manager.user'])->findOrFail($id);
        $perms = $this->permissionsFor($request, $sheet, $sheet->employee);
        if (!$perms['can_return']) {
            return response()->json(['message' => 'This appraisal cannot be returned.'], 422);
        }

        $note = trim((string) $request->input('note', ''));
        $target = (string) $request->input('target', 'employee');
        $monthLabel = Carbon::parse($sheet->period_month . '-01')->format('F Y');

        // Final Appraiser returning a manager_reviewed sheet back to the Reporting Manager for revision
        if (
            $perms['is_final_appraiser']
            && $sheet->status === HrAppraisal::STATUS_MANAGER_REVIEWED
            && $target === 'manager'
            && $this->hasDistinctReportingManager($sheet->employee)
        ) {
            $sheet->update([
                'status'               => HrAppraisal::STATUS_SUBMITTED,
                'manager_evaluated_at' => null,
            ]);

            $managerUser = $this->userForEmployee($sheet->employee->manager);
            $this->notify(
                $managerUser,
                "Appraisal Returned by GM: {$sheet->employee->full_name}",
                "GM returned {$sheet->employee->full_name}'s {$monthLabel} appraisal for revision." . ($note ? " Note: {$note}" : ''),
                '/solar/hr/portal/appraisals?tab=team',
                $sheet->id,
                'warning'
            );

            return $this->sheetResponse($request, $sheet->employee, $sheet->fresh(), 'Returned to Reporting Manager for revision.');
        }

        $sheet->update([
            'status'               => HrAppraisal::STATUS_OPEN,
            'submitted_at'         => null,
            'manager_evaluated_at' => null,
        ]);

        $this->notify($this->userForEmployee($sheet->employee), 'Appraisal Returned',
            "Your {$monthLabel} appraisal was returned for updates." . ($note ? " Note: {$note}" : ''),
            '/solar/hr/portal/appraisals', $sheet->id, 'warning');

        return $this->sheetResponse($request, $sheet->employee, $sheet->fresh(), 'Returned to employee.');
    }

    public function reopen(Request $request, $id)
    {
        $sheet = HrAppraisal::with(['objectives', 'employee'])->findOrFail($id);
        $perms = $this->permissionsFor($request, $sheet, $sheet->employee);
        if (!$perms['can_reopen']) {
            return response()->json(['message' => 'Only the designated Final Appraiser can reopen a finalized appraisal.'], 403);
        }

        $reopenStatus = ($this->hasDistinctReportingManager($sheet->employee) && $sheet->manager_evaluated_at)
            ? HrAppraisal::STATUS_MANAGER_REVIEWED
            : HrAppraisal::STATUS_SUBMITTED;

        $sheet->update([
            'status'               => $reopenStatus,
            'director_approved_by' => null,
            'director_approved_at' => null,
            'finalized_by'         => null,
            'finalized_at'         => null,
        ]);

        return $this->sheetResponse($request, $sheet->employee, $sheet->fresh(), 'Appraisal reopened for changes.');
    }

    // ═════════════════════════════════════════════════════════════════════════
    //  Trend & Reminders
    // ═════════════════════════════════════════════════════════════════════════

    /** GET appraisals/employee/{employeeId}/trend — last 6 finalized months */
    public function employeeTrend(Request $request, $employeeId)
    {
        $targetEmp = HrEmployee::with(['department', 'designation'])->findOrFail($employeeId);
        if (!$this->canView($request, $targetEmp->id)) {
            return response()->json(['message' => 'Unauthorized'], 403);
        }

        $appraisals = HrAppraisal::with(['objectives', 'evaluator.designation'])
            ->where('employee_id', $employeeId)
            ->where('status', HrAppraisal::STATUS_FINALIZED)
            ->orderBy('period_month', 'desc')
            ->limit(6)
            ->get()
            ->reverse()
            ->values();

        $scores = $appraisals->pluck('final_score')->map(fn($s) => (float) $s)->all();
        $avgScore = count($scores) > 0 ? round(array_sum($scores) / count($scores), 1) : null;

        $trajectory = 'neutral';
        $delta = 0;
        if (count($scores) >= 2) {
            $delta = round(end($scores) - $scores[0], 1);
            $trajectory = $delta >= 2.0 ? 'improving' : ($delta <= -2.0 ? 'declining' : 'stable');
        }

        return response()->json([
            'employee'   => [
                'id'          => $targetEmp->id,
                'name'        => $targetEmp->full_name,
                'employee_id' => $targetEmp->employee_id,
                'department'  => $targetEmp->department?->name,
                'designation' => $targetEmp->designation?->title,
            ],
            'trend'      => $appraisals,
            'scores'     => $scores,
            'average'    => $avgScore,
            'delta'      => $delta,
            'trajectory' => $trajectory,
        ]);
    }

    /** POST appraisals/send-reminder — type: employee | manager | appraiser | objectives */
    public function triggerReminders(Request $request)
    {
        $user = $request->user();
        $me = $this->resolveEmployee($request);
        $isApprovalManager = self::isApprovalManager($user);
        if (!self::isHr($user) && !$isApprovalManager && !$this->isReportingManager($me)) {
            return response()->json(['message' => 'Unauthorized'], 403);
        }

        $type = $request->input('type', 'employee');
        $month = $request->input('month');

        $params = ['--type' => $type];
        if ($month) {
            $params['--month'] = $month;
        }

        Artisan::call('hr:remind-mbo-appraisal', $params);

        return response()->json([
            'message' => 'Reminder notifications dispatched successfully.',
            'output'  => trim(Artisan::output()),
        ]);
    }

    /** POST appraisals/{id}/remind-appraiser — HR sends targeted reminder to the active stage owner (Reporting Manager or Final Appraiser) */
    public function remindAppraiserForSheet(Request $request, int $id)
    {
        $user = $request->user();
        if (!self::isHr($user)) {
            return response()->json(['message' => 'Only HR administrators can send this reminder.'], 403);
        }

        $sheet = HrAppraisal::with(['employee.manager.user', 'evaluator.user'])->findOrFail($id);
        $employee = $sheet->employee;
        $empName = $employee?->full_name ?? 'Employee';
        $month = $sheet->period_month;
        $monthName = Carbon::parse($month . '-01')->format('F Y');

        $finalAppraiser = $employee ? $this->resolveFinalAppraiserFor($employee) : null;
        $isPendingGm = $sheet->status === HrAppraisal::STATUS_MANAGER_REVIEWED;

        $targetEmp = null;
        $roleLabel = 'Appraiser';
        if ($isPendingGm) {
            $targetEmp = $finalAppraiser;
            $roleLabel = $finalAppraiser?->full_name ?? 'Final Appraiser (GM)';
        } elseif ($employee && $this->hasDistinctReportingManager($employee)) {
            $targetEmp = $employee->manager;
            $roleLabel = $employee->manager?->full_name ?? 'Reporting Manager';
        } else {
            $targetEmp = $finalAppraiser;
            $roleLabel = $finalAppraiser?->full_name ?? 'Final Appraiser (GM)';
        }

        $targetUser = $this->userForEmployee($targetEmp);
        if ($targetUser && (int) $targetUser->id !== (int) $employee?->user_id) {
            $title = $isPendingGm
                ? "🎯 HR Reminder: GM Finalization Pending for {$empName}"
                : "🎯 HR Reminder: Evaluation Pending for {$empName}";
            $body = $isPendingGm
                ? "HR Reminder: {$empName}'s MBO sheet for {$monthName} has been reviewed by their Reporting Manager and is awaiting your finalization."
                : "HR Reminder: {$empName} has submitted their MBO sheet for {$monthName}. Please review achievements, enter marks, and submit to GM.";

            $this->notify(
                $targetUser,
                $title,
                $body,
                "/solar/hr/portal/appraisals?tab=team&employee_id={$sheet->employee_id}",
                "mbo-nudge-{$sheet->id}-" . time(),
                'warning'
            );

            return response()->json([
                'message' => "Reminder notification sent to {$roleLabel} for {$empName}.",
            ]);
        }

        return response()->json([
            'message' => "No active Appraiser account found for {$empName}.",
        ], 422);
    }
}
