<?php

namespace App\Services\Solar\OM;

use App\Models\OmPmSchedule;
use App\Models\OmWorkOrder;
use App\Models\OmWorkOrderActivity;
use App\Models\OmWorkOrderChecklist;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class OmPmSchedulerService
{
    /**
     * Generate a Preventive Maintenance Work Order from a schedule, copying all checklist items.
     */
    public function generateForSchedule(OmPmSchedule $schedule, string $actorName = 'PM Scheduler', ?int $actorId = null): OmWorkOrder
    {
        $schedule->load(['plant', 'template.items']);
        $plant = $schedule->plant;
        $template = $schedule->template;

        return DB::transaction(function () use ($schedule, $plant, $template, $actorName, $actorId) {
            $dueDate = Carbon::parse($schedule->next_due_date);
            $sla = $plant->getSlaForSeverity('P3');
            $now = now();

            $initialStatus = $schedule->assigned_technician_link_id ? 'assigned' : 'open';

            $wo = OmWorkOrder::create([
                'wo_number'                   => OmWorkOrder::generateWoNumber(),
                'om_plant_id'                 => $schedule->om_plant_id,
                'om_asset_id'                 => $schedule->om_asset_id,
                'om_pm_schedule_id'           => $schedule->id,
                'type'                        => 'preventive',
                'severity'                    => 'P3',
                'status'                      => $initialStatus,
                'title'                       => $schedule->title ?: ($template?->name ?? 'Preventive Maintenance'),
                'description'                 => $template?->description ?? $schedule->notes,
                'fault_category'              => $template?->component_type ?? 'other',
                'affected_capacity_kwp'       => 0,
                'requires_loto'               => in_array($template?->component_type, ['inverter', 'combiner_box', 'transformer'], true),
                'assigned_technician_link_id' => $schedule->assigned_technician_link_id,
                'reported_by_user_id'         => $actorId,
                'reported_by_name'            => $actorName,
                'reported_at'                 => $now,
                'due_date'                    => $dueDate->toDateString(),
                'acknowledged_at'             => $initialStatus === 'assigned' ? $now : null,
                'assigned_at'                 => $initialStatus === 'assigned' ? $now : null,
                'sla_response_hours'          => $sla['response_hours'],
                'sla_resolution_hours'        => $sla['resolution_hours'],
                'sla_response_due_at'         => $dueDate->copy()->endOfDay(),
                'sla_resolution_due_at'       => $dueDate->copy()->endOfDay(),
            ]);

            if ($template && $template->items) {
                foreach ($template->items as $item) {
                    OmWorkOrderChecklist::create([
                        'om_work_order_id'       => $wo->id,
                        'om_pm_template_item_id' => $item->id,
                        'sort_order'             => $item->sort_order,
                        'title'                  => $item->title,
                        'input_type'             => $item->input_type,
                        'unit'                   => $item->unit,
                        'min_value'              => $item->min_value,
                        'max_value'              => $item->max_value,
                        'is_photo_required'      => $item->is_photo_required,
                        'result'                 => 'pending',
                    ]);
                }
            }

            OmWorkOrderActivity::create([
                'om_work_order_id' => $wo->id,
                'actor_name'       => $actorName,
                'actor_type'       => $actorId ? 'user' : 'system',
                'actor_id'         => $actorId,
                'action'           => 'created',
                'to_status'        => $initialStatus,
                'note'             => "Preventive Maintenance WO generated from schedule '{$schedule->title}' (Due: {$dueDate->toDateString()}).",
            ]);

            // Advance schedule to next cycle
            $schedule->update([
                'last_generated_date' => now()->toDateString(),
                'next_due_date'       => $schedule->calculateNextDate($dueDate)->toDateString(),
            ]);

            return $wo->load(['plant', 'checklist', 'assignedTechnicianLink']);
        });
    }

    /**
     * Auto-generate PM Work Orders for all active schedules due within their lead_days window.
     */
    public function generateDueWorkOrders(string $actorName = 'PM Scheduler', ?int $actorId = null): array
    {
        $schedules = OmPmSchedule::where('is_active', true)->get();
        $generated = [];

        foreach ($schedules as $schedule) {
            $triggerDate = Carbon::parse($schedule->next_due_date)->subDays((int) ($schedule->lead_days ?? 7));
            if (now()->startOfDay()->gte($triggerDate->startOfDay())) {
                $generated[] = $this->generateForSchedule($schedule, $actorName, $actorId);
            }
        }

        return $generated;
    }
}
