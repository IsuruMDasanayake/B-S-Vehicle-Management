<?php

namespace App\Http\Controllers\Api\Solar\OM;

use App\Http\Controllers\Controller;
use App\Models\OmPmSchedule;
use App\Models\OmPmTemplate;
use App\Models\OmWorkOrder;
use App\Services\Solar\OM\OmPmSchedulerService;
use Carbon\Carbon;
use Illuminate\Http\Request;

class OmPmScheduleController extends Controller
{
    public function index(Request $request)
    {
        $query = OmPmSchedule::with([
            'plant:id,plant_code,name',
            'template:id,code,name,component_type,default_frequency',
            'asset:id,asset_code,name',
            'assignedTechnicianLink:id,name,assignee_type',
        ]);

        if ($request->filled('om_plant_id')) {
            $query->where('om_plant_id', $request->om_plant_id);
        }

        return response()->json($query->orderBy('next_due_date')->get());
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'om_plant_id'                 => 'required|exists:om_plants,id',
            'om_pm_template_id'           => 'required|exists:om_pm_templates,id',
            'om_asset_id'                 => 'nullable|exists:om_assets,id',
            'title'                       => 'nullable|string|max:255',
            'frequency'                   => 'nullable|in:weekly,monthly,quarterly,semi_annual,annual',
            'next_due_date'               => 'required|date',
            'lead_days'                   => 'nullable|integer|min:0|max:60',
            'assigned_technician_link_id' => 'nullable|exists:om_technician_links,id',
            'is_active'                   => 'nullable|boolean',
            'notes'                       => 'nullable|string',
        ]);

        $template = OmPmTemplate::findOrFail($data['om_pm_template_id']);
        $schedule = OmPmSchedule::create([
            'om_plant_id'                 => $data['om_plant_id'],
            'om_pm_template_id'           => $template->id,
            'om_asset_id'                 => $data['om_asset_id'] ?? null,
            'title'                       => $data['title'] ?: $template->name,
            'frequency'                   => $data['frequency'] ?? $template->default_frequency,
            'next_due_date'               => $data['next_due_date'],
            'lead_days'                   => $data['lead_days'] ?? 7,
            'assigned_technician_link_id' => $data['assigned_technician_link_id'] ?? null,
            'is_active'                   => $data['is_active'] ?? true,
            'notes'                       => $data['notes'] ?? null,
        ]);

        return response()->json($schedule->load(['plant:id,plant_code,name', 'template:id,code,name', 'assignedTechnicianLink:id,name']), 201);
    }

    public function update(Request $request, OmPmSchedule $omPmSchedule)
    {
        $data = $request->validate([
            'title'                       => 'sometimes|required|string|max:255',
            'frequency'                   => 'sometimes|in:weekly,monthly,quarterly,semi_annual,annual',
            'next_due_date'               => 'sometimes|date',
            'lead_days'                   => 'nullable|integer|min:0|max:60',
            'assigned_technician_link_id' => 'nullable|exists:om_technician_links,id',
            'is_active'                   => 'nullable|boolean',
            'notes'                       => 'nullable|string',
        ]);

        $omPmSchedule->update($data);

        return response()->json($omPmSchedule->fresh(['plant:id,plant_code,name', 'template:id,code,name', 'assignedTechnicianLink:id,name']));
    }

    public function destroy(OmPmSchedule $omPmSchedule)
    {
        $omPmSchedule->delete();
        return response()->json(['message' => 'PM schedule deleted']);
    }

    /**
     * Manually generate a PM Work Order immediately from a schedule.
     */
    public function generateNow(Request $request, OmPmSchedule $omPmSchedule, OmPmSchedulerService $scheduler)
    {
        $user = $request->user();
        $wo = $scheduler->generateForSchedule($omPmSchedule, $user?->name ?? 'O&M Admin', $user?->id);
        return response()->json($wo, 201);
    }

    /**
     * Run the PM auto-scheduler for all active schedules within lead_days.
     */
    public function runScheduler(Request $request, OmPmSchedulerService $scheduler)
    {
        $user = $request->user();
        $generated = $scheduler->generateDueWorkOrders($user?->name ?? 'PM Scheduler', $user?->id);
        return response()->json([
            'message'   => count($generated) . ' preventive maintenance work order(s) generated.',
            'count'     => count($generated),
            'generated' => $generated,
        ]);
    }

    /**
     * Calendar feed for a given month (YYYY-MM) combining scheduled PMs and generated PM Work Orders.
     */
    public function calendar(Request $request)
    {
        $monthStr = $request->query('month', now()->format('Y-m'));
        $start = Carbon::parse($monthStr . '-01')->startOfMonth();
        $end = $start->copy()->endOfMonth();
        $plantId = $request->query('om_plant_id');

        $woQuery = OmWorkOrder::with(['plant:id,plant_code,name', 'assignedTechnicianLink:id,name'])
            ->where('type', 'preventive')
            ->where(function ($q) use ($start, $end) {
                $q->whereBetween('due_date', [$start->toDateString(), $end->toDateString()])
                  ->orWhereBetween('reported_at', [$start, $end]);
            });

        $schedQuery = OmPmSchedule::with(['plant:id,plant_code,name', 'template:id,code,name'])
            ->where('is_active', true)
            ->whereBetween('next_due_date', [$start->toDateString(), $end->toDateString()]);

        if ($plantId) {
            $woQuery->where('om_plant_id', $plantId);
            $schedQuery->where('om_plant_id', $plantId);
        }

        $pmWorkOrders = $woQuery->get();
        $upcomingSchedules = $schedQuery->get();

        // PM Compliance % (for PM WOs due up to today in last 90 days)
        $complianceBase = OmWorkOrder::where('type', 'preventive')
            ->when($plantId, fn ($q) => $q->where('om_plant_id', $plantId))
            ->whereNotNull('due_date')
            ->whereBetween('due_date', [now()->subDays(90)->toDateString(), now()->toDateString()])
            ->get();

        $totalDue = $complianceBase->count();
        $completedOnTime = $complianceBase->filter(function (OmWorkOrder $w) {
            if (!in_array($w->status, ['resolved', 'closed'], true)) {
                return false;
            }
            $doneAt = $w->resolved_at ?: $w->closed_at;
            return $doneAt && $doneAt->lte(Carbon::parse($w->due_date)->endOfDay());
        })->count();

        $overduePms = OmWorkOrder::with(['plant:id,plant_code,name'])
            ->where('type', 'preventive')
            ->when($plantId, fn ($q) => $q->where('om_plant_id', $plantId))
            ->whereNotIn('status', ['resolved', 'closed'])
            ->whereNotNull('due_date')
            ->where('due_date', '<', now()->toDateString())
            ->orderBy('due_date')
            ->get();

        return response()->json([
            'month'              => $monthStr,
            'pm_compliance_pct'  => $totalDue > 0 ? round(($completedOnTime / $totalDue) * 100, 1) : 100.0,
            'total_due_90d'      => $totalDue,
            'completed_on_time'  => $completedOnTime,
            'overdue_pms'        => $overduePms,
            'work_orders'        => $pmWorkOrders,
            'upcoming_schedules' => $upcomingSchedules,
        ]);
    }
}
