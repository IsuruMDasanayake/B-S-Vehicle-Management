<?php

namespace App\Http\Controllers\Api\Solar;

use App\Http\Controllers\Controller;
use App\Models\SolarSection;
use App\Models\SolarSite;
use App\Models\SolarUploadBatch;
use App\Models\SolarUploadLink;
use App\Models\SolarImage;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Intervention\Image\ImageManagerStatic as Image;
use App\Notifications\SupervisorUpdateNotification;
use App\Models\User;
use Illuminate\Support\Facades\Notification;

class SolarUploadController extends Controller
{
    /**
     * Resolve an upload token into either a Site Supervisor (Daily Updates only)
     * or a Sub-Contractor link (Milestones only, strictly scoped to assigned projects & own batches).
     */
    private function resolveTokenContext(string $token): ?array
    {
        $site = SolarSite::where('supervisor_token', $token)
            ->where('is_active', true)
            ->first();

        if ($site) {
            return [
                'mode'                => 'site_supervisor',
                'site'                => $site,
                'upload_link'         => null,
                'allowed_project_ids' => [],
            ];
        }

        $link = SolarUploadLink::where('token', $token)
            ->where('is_active', true)
            ->with(['site', 'projects:id'])
            ->first();

        if ($link && $link->site && $link->site->is_active) {
            return [
                'mode'                => 'subcontractor',
                'site'                => $link->site,
                'upload_link'         => $link,
                'allowed_project_ids' => $link->projects->pluck('id')->map(fn($id) => (int) $id)->all(),
            ];
        }

        return null;
    }

    /**
     * Get site / sub-contractor data for the upload page (public, no auth)
     */
    public function getSiteData(string $token)
    {
        $ctx = $this->resolveTokenContext($token);
        if (!$ctx) {
            return response()->json(['message' => 'Invalid or expired upload link.'], 404);
        }

        $site = $ctx['site'];

        if ($ctx['mode'] === 'site_supervisor') {
            return response()->json([
                'mode'        => 'site_supervisor',
                'site'        => $site->only(['id', 'name', 'location']),
                'upload_link' => null,
                'projects'    => [],
                'permissions' => [
                    'milestones'    => false,
                    'daily_updates' => true,
                ],
            ]);
        }

        $link = $ctx['upload_link'];
        $projects = $link->projects()
            ->where('status', 'active')
            ->with([
                'sections'      => fn($q) => $q->orderBy('sort_order'),
                'projectTables' => fn($q) => $q->orderBy('table_number'),
            ])
            ->orderBy('name')
            ->get();

        return response()->json([
            'mode'        => 'subcontractor',
            'site'        => $site->only(['id', 'name', 'location']),
            'upload_link' => $link->only(['id', 'name', 'contact_name', 'contact_phone']),
            'projects'    => $projects,
            'permissions' => [
                'milestones'    => true,
                'daily_updates' => false,
            ],
        ]);
    }

    /**
     * Submit a batch of images with field report (Sub-Contractor link only)
     */
    public function submit(Request $request, string $token)
    {
        $ctx = $this->resolveTokenContext($token);
        if (!$ctx) {
            return response()->json(['message' => 'Invalid or expired upload link.'], 404);
        }

        if ($ctx['mode'] !== 'subcontractor') {
            return response()->json(['message' => 'Milestone uploads are only available via Sub-Contractor links.'], 403);
        }

        $site = $ctx['site'];
        $link = $ctx['upload_link'];

        $request->validate([
            'solar_section_id'  => 'required|exists:solar_sections,id',
            'work_date'         => 'required|date',
            'work_time'         => 'nullable|date_format:H:i',
            'participants'      => 'nullable|string|max:500',
            'programme'         => 'nullable|string|max:1000',
            'weather'           => 'nullable|string|max:100',
            'has_issue'         => 'nullable|boolean',
            'issue_description' => 'nullable|string|max:1000',
            'sub_section'       => 'nullable|string|max:255',
            'checklist_rule'    => 'nullable|string|max:500',
            'phase'             => 'nullable|in:before,after,general',
            'table_number'      => 'nullable|integer|min:1',
            'quantity_done'     => 'nullable|numeric|min:0',
            'images'            => 'required|array|min:1|max:50',
            'images.*'          => 'required|image|mimes:jpeg,jpg,png,heic|max:20480', // 20MB max per image
            'image_rules'       => 'nullable|array',
            'image_rules.*'     => 'nullable|string|max:500',
            'uploaded_by'       => 'nullable|string|max:255',
        ]);

        // Strictly verify the section belongs to one of this sub-contractor's assigned projects
        $section = SolarSection::with('project')->findOrFail($request->solar_section_id);
        if (!in_array((int) $section->solar_project_id, $ctx['allowed_project_ids'], true)) {
            return response()->json(['message' => 'Unauthorized: this project is not assigned to your upload link.'], 403);
        }

        // Create the batch record scoped to this upload link
        $batch = SolarUploadBatch::create([
            'solar_section_id'     => $request->solar_section_id,
            'solar_upload_link_id' => $link->id,
            'sub_section'          => $request->sub_section,
            'checklist_rule'       => $request->checklist_rule,
            'phase'                => $request->phase ?? 'general',
            'table_number'         => $request->table_number,
            'quantity_done'        => $request->quantity_done,
            'work_date'            => $request->work_date,
            'work_time'            => $request->work_time,
            'participants'         => $request->participants,
            'programme'            => $request->programme,
            'weather'              => $request->weather,
            'has_issue'            => $request->has_issue ?? false,
            'issue_description'    => $request->issue_description,
            'uploaded_by'          => $request->uploaded_by ?: $link->name,
        ]);

        $savedImages = [];
        $imageRules = $request->input('image_rules', []);

        foreach ($request->file('images') as $index => $file) {
            // Build a clean directory path: solar-images/{site_id}/{YYYY-MM-DD}/
            $dateFolder = now()->format('Y-m-d');
            $folder     = "solar-images/site-{$site->id}/{$dateFolder}";
            $filename   = uniqid('img_', true) . '.jpg';
            $relativePath = "{$folder}/{$filename}";
            $fullPath     = storage_path("app/public/{$relativePath}");

            // Ensure directory exists
            if (!is_dir(dirname($fullPath))) {
                mkdir(dirname($fullPath), 0755, true);
            }

            // Compress: scale down to max 1920px wide, convert to JPEG at 80% quality
            Image::make($file->getRealPath())
                ->resize(1920, null, function ($constraint) {
                    $constraint->aspectRatio();
                    $constraint->upsize();
                })
                ->encode('jpg', 80)
                ->save($fullPath);

            $fileSize = filesize($fullPath);
            $publicUrl = url("storage/{$relativePath}");
            $ruleForImage = $imageRules[$index] ?? $request->checklist_rule ?? null;

            $image = SolarImage::create([
                'solar_upload_batch_id' => $batch->id,
                'checklist_rule'        => $ruleForImage,
                'image_path'            => $relativePath,
                'image_url'             => $publicUrl,
                'original_name'         => $file->getClientOriginalName(),
                'file_size'             => $fileSize,
            ]);

            $savedImages[] = $image;
        }

        // Notify admins
        $admins = User::role(['super_admin', 'solar_admin'])->get();
        if ($admins->isNotEmpty()) {
            $submitter = $batch->uploaded_by ? "{$batch->uploaded_by} ({$link->name})" : $link->name;
            Notification::send($admins, new SupervisorUpdateNotification(
                "New Milestone Update ({$link->name})",
                "A new milestone report for {$section->project?->name} - {$section->name} was uploaded by {$submitter} at {$site->name}.",
                $site->id,
                $section->solar_project_id ?? null,
                'info',
                'batch',
                $batch->id
            ));
        }

        return response()->json([
            'message'       => 'Upload successful! ' . count($savedImages) . ' image(s) saved.',
            'batch_id'      => $batch->id,
            'images_saved'  => count($savedImages),
        ], 201);
    }

    /**
     * Get recent upload history strictly isolated by token mode & link
     */
    public function history(Request $request, string $token)
    {
        $ctx = $this->resolveTokenContext($token);
        if (!$ctx) {
            return response()->json(['message' => 'Invalid or expired upload link.'], 404);
        }

        if ($ctx['mode'] === 'site_supervisor') {
            $site = $ctx['site'];
            $dailyUpdates = \App\Models\SolarDailyUpdate::where('solar_site_id', $site->id)
                ->with('images', 'site')
                ->orderByDesc('created_at')
                ->take(50)
                ->get();

            return response()->json([
                'batches'       => [],
                'daily_updates' => $dailyUpdates,
            ]);
        }

        // Sub-Contractor mode: ONLY batches uploaded via this specific link
        $link = $ctx['upload_link'];
        $batches = SolarUploadBatch::where('solar_upload_link_id', $link->id)
            ->with(['section.project', 'images'])
            ->withCount('images')
            ->orderByDesc('created_at')
            ->take(50)
            ->get();

        return response()->json([
            'batches'       => $batches,
            'daily_updates' => [],
        ]);
    }

    /**
     * Submit a daily update (Site Supervisor link only)
     */
    public function submitDailyUpdate(Request $request, string $token)
    {
        $ctx = $this->resolveTokenContext($token);
        if (!$ctx) {
            return response()->json(['message' => 'Invalid or expired upload link.'], 404);
        }
        if ($ctx['mode'] !== 'site_supervisor') {
            return response()->json(['message' => 'Daily updates are only available for Site Supervisors.'], 403);
        }
        $site = $ctx['site'];

        $validator = \Illuminate\Support\Facades\Validator::make($request->all(), [
            'report_date'  => 'required|date',
            'start_time'   => 'nullable',
            'manpower'     => 'nullable|string',
            'machines'     => 'nullable|string',
            'weather'      => 'nullable|string',
            'planned_tasks' => 'nullable|string',
            'notes'        => 'nullable|string',
            'images.*'     => 'image|max:10240',
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 422);
        }

        $update = \App\Models\SolarDailyUpdate::create([
            'solar_site_id' => $site->id,
            'report_date'   => $request->report_date,
            'start_time'    => $request->start_time,
            'manpower'      => $request->manpower,
            'machines'      => $request->machines,
            'weather'       => $request->weather,
            'planned_tasks' => $request->planned_tasks,
            'notes'         => $request->notes,
        ]);

        if ($request->hasFile('images')) {
            foreach ($request->file('images') as $file) {
                $dirPath = "solar-images/sites/{$site->id}/daily_updates/" . $update->report_date->format('Y-m-d');
                $filename = \Illuminate\Support\Str::random(20) . '.' . $file->getClientOriginalExtension();
                $path = $file->storeAs($dirPath, $filename, 'public');
                
                \App\Models\SolarDailyUpdateImage::create([
                    'solar_daily_update_id' => $update->id,
                    'image_path' => $path,
                    'image_url' => url('storage/' . $path),
                    'original_name' => $file->getClientOriginalName(),
                    'file_size' => $file->getSize(),
                ]);
            }
        }

        // Notify admins
        $admins = User::role(['super_admin', 'solar_admin'])->get();
        if ($admins->isNotEmpty()) {
            Notification::send($admins, new SupervisorUpdateNotification(
                "New Daily Update",
                "A new daily update has been submitted for {$site->name}.",
                $site->id,
                null,
                'info',
                'daily_update',
                $update->id
            ));
        }

        return response()->json([
            'message' => 'Daily update submitted successfully',
            'data' => $update->load('images')
        ], 201);
    }

    /**
     * Update a daily update (public, token auth)
     */
    public function updateDailyUpdate(Request $request, string $token, $updateId)
    {
        $ctx = $this->resolveTokenContext($token);
        if (!$ctx) {
            return response()->json(['message' => 'Invalid or expired upload link.'], 404);
        }
        if ($ctx['mode'] !== 'site_supervisor') {
            return response()->json(['message' => 'Daily updates are only available for Site Supervisors.'], 403);
        }
        $site = $ctx['site'];

        $update = \App\Models\SolarDailyUpdate::where('solar_site_id', $site->id)->find($updateId);

        if (!$update) {
            return response()->json(['message' => 'Update not found.'], 404);
        }

        $validated = $request->validate([
            'report_date' => 'required|date',
            'start_time' => 'nullable',
            'manpower' => 'nullable|string',
            'machines' => 'nullable|string',
            'weather' => 'nullable|string',
            'planned_tasks' => 'nullable|string',
            'notes' => 'nullable|string',
        ]);

        $update->update($validated);

        // Notify admins
        $admins = User::role(['super_admin', 'solar_admin'])->get();
        if ($admins->isNotEmpty()) {
            Notification::send($admins, new SupervisorUpdateNotification(
                "Daily Update Edited",
                "A daily update has been modified for {$site->name}.",
                $site->id,
                null,
                'info',
                'daily_update',
                $update->id
            ));
        }

        return response()->json(['message' => 'Daily update updated successfully', 'data' => $update]);
    }

    /**
     * Update an existing batch (public, no auth)
     */
    public function updateBatch(Request $request, string $token, $batchId)
    {
        $ctx = $this->resolveTokenContext($token);
        if (!$ctx) {
            return response()->json(['message' => 'Invalid or expired upload link.'], 404);
        }
        if ($ctx['mode'] !== 'subcontractor') {
            return response()->json(['message' => 'Milestone edits are only available via Sub-Contractor links.'], 403);
        }
        $site = $ctx['site'];
        $link = $ctx['upload_link'];

        $batch = SolarUploadBatch::where('solar_upload_link_id', $link->id)->find($batchId);

        if (!$batch) {
            return response()->json(['message' => 'Batch not found.'], 404);
        }

        $validated = $request->validate([
            'work_date'         => 'required|date',
            'work_time'         => 'nullable|date_format:H:i',
            'participants'      => 'nullable|string|max:500',
            'uploaded_by'       => 'nullable|string|max:255',
            'programme'         => 'nullable|string|max:1000',
            'weather'           => 'nullable|string|max:100',
            'has_issue'         => 'nullable|boolean',
            'issue_description' => 'nullable|string|max:1000',
            'sub_section'       => 'nullable|string|max:255',
            'phase'             => 'nullable|in:before,after,general',
            'table_number'      => 'nullable|integer|min:1',
            'quantity_done'     => 'nullable|numeric|min:0',
        ]);

        $batch->update($validated);

        // Notify admins
        $admins = User::role(['super_admin', 'solar_admin'])->get();
        if ($admins->isNotEmpty()) {
            Notification::send($admins, new SupervisorUpdateNotification(
                "Site Update Edited (Batch)",
                "A field report batch has been modified at {$site->name}.",
                $site->id,
                $batch->section->solar_project_id ?? null,
                'info',
                'batch',
                $batch->id
            ));
        }

        return response()->json(['message' => 'Batch updated successfully', 'data' => $batch]);
    }

    /**
     * Add images to an existing batch (public, no auth)
     */
    public function addImages(Request $request, string $token, $batchId)
    {
        $ctx = $this->resolveTokenContext($token);
        if (!$ctx) {
            return response()->json(['message' => 'Invalid or expired upload link.'], 404);
        }
        if ($ctx['mode'] !== 'subcontractor') {
            return response()->json(['message' => 'Milestone image uploads are only available via Sub-Contractor links.'], 403);
        }
        $site = $ctx['site'];
        $link = $ctx['upload_link'];

        $batch = SolarUploadBatch::where('solar_upload_link_id', $link->id)->find($batchId);

        if (!$batch) {
            return response()->json(['message' => 'Batch not found.'], 404);
        }

        $request->validate([
            'images'            => 'required|array|min:1|max:30',
            'images.*'          => 'required|image|mimes:jpeg,jpg,png,heic|max:20480',
            'checklist_rule'    => 'nullable|string|max:500',
            'image_rules'       => 'nullable|array',
            'image_rules.*'     => 'nullable|string|max:500',
        ]);

        $savedImages = [];
        $imageRules = $request->input('image_rules', []);

        foreach ($request->file('images') as $index => $file) {
            $dateFolder = now()->format('Y-m-d');
            $folder     = "solar-images/site-{$site->id}/{$dateFolder}";
            $filename   = uniqid('img_', true) . '.jpg';
            $relativePath = "{$folder}/{$filename}";
            $fullPath     = storage_path("app/public/{$relativePath}");

            if (!is_dir(dirname($fullPath))) {
                mkdir(dirname($fullPath), 0755, true);
            }

            Image::make($file->getRealPath())
                ->resize(1920, null, function ($constraint) {
                    $constraint->aspectRatio();
                    $constraint->upsize();
                })
                ->encode('jpg', 80)
                ->save($fullPath);

            $fileSize = filesize($fullPath);
            $publicUrl = url("storage/{$relativePath}");
            $ruleForImage = $imageRules[$index] ?? $request->input('checklist_rule') ?? null;

            $image = SolarImage::create([
                'solar_upload_batch_id' => $batch->id,
                'checklist_rule'        => $ruleForImage ?: null,
                'image_path'            => $relativePath,
                'image_url'             => $publicUrl,
                'original_name'         => $file->getClientOriginalName(),
                'file_size'             => $fileSize,
            ]);

            $savedImages[] = $image;
        }

        return response()->json([
            'message'       => 'Images added successfully! ' . count($savedImages) . ' image(s) saved.',
            'images'        => $savedImages,
        ], 201);
    }

    /**
     * Move / reassign an existing image to a specific checklist rule (Sub-Contractor link only)
     */
    public function updateImageRule(Request $request, string $token, $imageId)
    {
        $ctx = $this->resolveTokenContext($token);
        if (!$ctx) {
            return response()->json(['message' => 'Invalid or expired upload link.'], 404);
        }
        if ($ctx['mode'] !== 'subcontractor') {
            return response()->json(['message' => 'Milestone image edits are only available via Sub-Contractor links.'], 403);
        }
        $link = $ctx['upload_link'];

        $image = SolarImage::whereHas('batch', function ($q) use ($link) {
            $q->where('solar_upload_link_id', $link->id);
        })->find($imageId);

        if (!$image) {
            return response()->json(['message' => 'Image not found.'], 404);
        }

        $validated = $request->validate([
            'checklist_rule' => 'nullable|string|max:500',
        ]);

        $image->update([
            'checklist_rule' => $validated['checklist_rule'] ?: null,
        ]);

        return response()->json([
            'message' => 'Image moved to rule successfully.',
            'image'   => $image->fresh(),
        ]);
    }

    /**
     * Delete an image from an existing batch (public, no auth)
     */
    public function deleteImage(Request $request, string $token, $imageId)
    {
        $ctx = $this->resolveTokenContext($token);
        if (!$ctx) {
            return response()->json(['message' => 'Invalid or expired upload link.'], 404);
        }
        if ($ctx['mode'] !== 'subcontractor') {
            return response()->json(['message' => 'Milestone image edits are only available via Sub-Contractor links.'], 403);
        }
        $link = $ctx['upload_link'];

        $image = SolarImage::whereHas('batch', function($q) use ($link) {
            $q->where('solar_upload_link_id', $link->id);
        })->find($imageId);

        if (!$image) {
            return response()->json(['message' => 'Image not found.'], 404);
        }

        $path = storage_path('app/public/' . $image->image_path);
        if (file_exists($path)) {
            unlink($path);
        }
        $image->delete();

        return response()->json(['message' => 'Image deleted successfully.']);
    }

    /**
     * Add more images to a daily update
     */
    public function addDailyUpdateImages(Request $request, string $token, $updateId)
    {
        $ctx = $this->resolveTokenContext($token);
        if (!$ctx) {
            return response()->json(['message' => 'Invalid or expired upload link.'], 404);
        }
        if ($ctx['mode'] !== 'site_supervisor') {
            return response()->json(['message' => 'Daily updates are only available for Site Supervisors.'], 403);
        }
        $site = $ctx['site'];

        $update = \App\Models\SolarDailyUpdate::where('solar_site_id', $site->id)->find($updateId);

        if (!$update) {
            return response()->json(['message' => 'Update not found.'], 404);
        }

        $request->validate([
            'images'   => 'required|array|min:1|max:30',
            'images.*' => 'required|image|max:10240',
        ]);

        $savedImages = [];

        foreach ($request->file('images') as $file) {
            $dirPath = "solar-images/sites/{$site->id}/daily_updates/" . $update->report_date->format('Y-m-d');
            $filename = \Illuminate\Support\Str::random(20) . '.' . $file->getClientOriginalExtension();
            $path = $file->storeAs($dirPath, $filename, 'public');
            
            $image = \App\Models\SolarDailyUpdateImage::create([
                'solar_daily_update_id' => $update->id,
                'image_path' => $path,
                'image_url' => url('storage/' . $path),
                'original_name' => $file->getClientOriginalName(),
                'file_size' => $file->getSize(),
            ]);

            $savedImages[] = $image;
        }

        return response()->json([
            'message' => 'Images added successfully! ' . count($savedImages) . ' image(s) saved.',
            'images'  => $savedImages,
        ], 201);
    }

    /**
     * Delete an image from a daily update
     */
    public function deleteDailyUpdateImage(Request $request, string $token, $imageId)
    {
        $ctx = $this->resolveTokenContext($token);
        if (!$ctx) {
            return response()->json(['message' => 'Invalid or expired upload link.'], 404);
        }
        if ($ctx['mode'] !== 'site_supervisor') {
            return response()->json(['message' => 'Daily updates are only available for Site Supervisors.'], 403);
        }
        $site = $ctx['site'];

        $image = \App\Models\SolarDailyUpdateImage::whereHas('dailyUpdate', function($q) use ($site) {
            $q->where('solar_site_id', $site->id);
        })->find($imageId);

        if (!$image) {
            return response()->json(['message' => 'Image not found.'], 404);
        }

        $path = storage_path('app/public/' . $image->image_path);
        if (file_exists($path)) {
            unlink($path);
        }
        $image->delete();

        return response()->json(['message' => 'Image deleted successfully.']);
    }

    /**
     * Delete a daily update (public, token auth)
     */
    public function deleteDailyUpdate(Request $request, string $token, $updateId)
    {
        $ctx = $this->resolveTokenContext($token);
        if (!$ctx) {
            return response()->json(['message' => 'Invalid or expired upload link.'], 404);
        }
        if ($ctx['mode'] !== 'site_supervisor') {
            return response()->json(['message' => 'Daily updates are only available for Site Supervisors.'], 403);
        }
        $site = $ctx['site'];

        $update = \App\Models\SolarDailyUpdate::where('solar_site_id', $site->id)->find($updateId);

        if (!$update) {
            return response()->json(['message' => 'Update not found.'], 404);
        }

        // Delete images from storage
        foreach ($update->images as $image) {
            $path = storage_path('app/public/' . $image->image_path);
            if (file_exists($path)) {
                unlink($path);
            }
        }

        $updateId = $update->id;
        $update->delete();

        // Notify admins
        $admins = User::role(['super_admin', 'solar_admin'])->get();
        if ($admins->isNotEmpty()) {
            Notification::send($admins, new SupervisorUpdateNotification(
                "Daily Update Deleted",
                "A daily update has been deleted for {$site->name}.",
                $site->id,
                null,
                'warning',
                'daily_update',
                $updateId
            ));
        }

        return response()->json(['message' => 'Daily update deleted successfully.']);
    }
}
