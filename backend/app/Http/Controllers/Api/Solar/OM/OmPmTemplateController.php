<?php

namespace App\Http\Controllers\Api\Solar\OM;

use App\Http\Controllers\Controller;
use App\Models\OmPmTemplate;
use App\Models\OmPmTemplateItem;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class OmPmTemplateController extends Controller
{
    public function index()
    {
        return response()->json(
            OmPmTemplate::with('items')
                ->withCount('schedules')
                ->orderBy('code')
                ->get()
        );
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'code'                     => 'required|string|max:40|unique:om_pm_templates,code',
            'name'                     => 'required|string|max:255',
            'component_type'           => 'required|string|max:50',
            'default_frequency'        => 'required|in:weekly,monthly,quarterly,semi_annual,annual',
            'estimated_duration_hours' => 'nullable|numeric|min:0.25',
            'description'              => 'nullable|string',
            'is_active'                => 'nullable|boolean',
            'items'                    => 'nullable|array',
            'items.*.title'            => 'required|string|max:255',
            'items.*.input_type'       => 'nullable|in:pass_fail_na,numeric,text',
            'items.*.unit'             => 'nullable|string|max:30',
            'items.*.min_value'        => 'nullable|numeric',
            'items.*.max_value'        => 'nullable|numeric',
            'items.*.is_photo_required'=> 'nullable|boolean',
        ]);

        $template = DB::transaction(function () use ($data, $request) {
            $tpl = OmPmTemplate::create([
                'code'                     => $data['code'],
                'name'                     => $data['name'],
                'component_type'           => $data['component_type'],
                'default_frequency'        => $data['default_frequency'],
                'estimated_duration_hours' => $data['estimated_duration_hours'] ?? 2.0,
                'description'              => $data['description'] ?? null,
                'is_active'                => $data['is_active'] ?? true,
                'created_by'               => $request->user()?->id,
            ]);

            foreach ($data['items'] ?? [] as $idx => $item) {
                OmPmTemplateItem::create([
                    'om_pm_template_id' => $tpl->id,
                    'sort_order'        => $idx + 1,
                    'title'             => $item['title'],
                    'input_type'        => $item['input_type'] ?? 'pass_fail_na',
                    'unit'              => $item['unit'] ?? null,
                    'min_value'         => $item['min_value'] ?? null,
                    'max_value'         => $item['max_value'] ?? null,
                    'is_photo_required' => (bool) ($item['is_photo_required'] ?? false),
                    'is_mandatory'      => true,
                ]);
            }

            return $tpl;
        });

        return response()->json($template->load('items'), 201);
    }

    public function update(Request $request, OmPmTemplate $omPmTemplate)
    {
        $data = $request->validate([
            'code'                     => 'sometimes|required|string|max:40|unique:om_pm_templates,code,' . $omPmTemplate->id,
            'name'                     => 'sometimes|required|string|max:255',
            'component_type'           => 'sometimes|required|string|max:50',
            'default_frequency'        => 'sometimes|in:weekly,monthly,quarterly,semi_annual,annual',
            'estimated_duration_hours' => 'nullable|numeric|min:0.25',
            'description'              => 'nullable|string',
            'is_active'                => 'nullable|boolean',
            'items'                    => 'nullable|array',
            'items.*.title'            => 'required|string|max:255',
            'items.*.input_type'       => 'nullable|in:pass_fail_na,numeric,text',
            'items.*.unit'             => 'nullable|string|max:30',
            'items.*.min_value'        => 'nullable|numeric',
            'items.*.max_value'        => 'nullable|numeric',
            'items.*.is_photo_required'=> 'nullable|boolean',
        ]);

        DB::transaction(function () use ($omPmTemplate, $data, $request) {
            $omPmTemplate->update(collect($data)->except('items')->toArray());

            if ($request->has('items')) {
                $omPmTemplate->items()->delete();
                foreach ($data['items'] ?? [] as $idx => $item) {
                    OmPmTemplateItem::create([
                        'om_pm_template_id' => $omPmTemplate->id,
                        'sort_order'        => $idx + 1,
                        'title'             => $item['title'],
                        'input_type'        => $item['input_type'] ?? 'pass_fail_na',
                        'unit'              => $item['unit'] ?? null,
                        'min_value'         => $item['min_value'] ?? null,
                        'max_value'         => $item['max_value'] ?? null,
                        'is_photo_required' => (bool) ($item['is_photo_required'] ?? false),
                        'is_mandatory'      => true,
                    ]);
                }
            }
        });

        return response()->json($omPmTemplate->fresh('items'));
    }

    public function destroy(OmPmTemplate $omPmTemplate)
    {
        $omPmTemplate->delete();
        return response()->json(['message' => 'PM template deleted']);
    }
}
