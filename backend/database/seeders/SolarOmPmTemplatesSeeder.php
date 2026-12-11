<?php

namespace Database\Seeders;

use App\Models\OmPmTemplate;
use App\Models\OmPmTemplateItem;
use Illuminate\Database\Seeder;

class SolarOmPmTemplatesSeeder extends Seeder
{
    public function run(): void
    {
        $templates = [
            [
                'code' => 'PM-MOD-Q',
                'name' => 'PV Modules Visual Inspection',
                'component_type' => 'pv_modules',
                'default_frequency' => 'quarterly',
                'estimated_duration_hours' => 4.0,
                'description' => 'IEC 62446-2 visual check for glass cracks, hotspots, delamination, browning, and vegetation shading.',
                'items' => [
                    ['title' => 'Inspect module glass for cracks, shattering, or micro-damage', 'input_type' => 'pass_fail_na', 'is_photo_required' => true],
                    ['title' => 'Check for browning, yellowing, delamination, or snail trails', 'input_type' => 'pass_fail_na'],
                    ['title' => 'Verify junction boxes, backsheets, and MC4 connectors are intact', 'input_type' => 'pass_fail_na'],
                    ['title' => 'Check for new shading from vegetation or nearby structures', 'input_type' => 'pass_fail_na', 'is_photo_required' => true],
                ],
            ],
            [
                'code' => 'PM-CLN-M',
                'name' => 'Module Cleaning & Wash Verification',
                'component_type' => 'cleaning',
                'default_frequency' => 'monthly',
                'estimated_duration_hours' => 6.0,
                'description' => 'Module washing verification with low-TDS water (< 200 ppm) and soiling check.',
                'items' => [
                    ['title' => 'Water TDS measurement (must be < 200 ppm)', 'input_type' => 'numeric', 'unit' => 'ppm', 'min_value' => 0, 'max_value' => 200],
                    ['title' => 'Confirm soft nylon brush / non-abrasive cleaning equipment used', 'input_type' => 'pass_fail_na'],
                    ['title' => 'Cleaning performed during low-irradiance hours (morning/evening)', 'input_type' => 'pass_fail_na'],
                    ['title' => 'Post-wash visual inspection for streaks, bird droppings, or residue', 'input_type' => 'pass_fail_na', 'is_photo_required' => true],
                ],
            ],
            [
                'code' => 'PM-STR-A',
                'name' => 'Mounting Structures & Torque Check',
                'component_type' => 'mounting',
                'default_frequency' => 'annual',
                'estimated_duration_hours' => 6.0,
                'description' => 'Annual torque check on clamps/bolts, foundation stability, corrosion, and soil erosion.',
                'items' => [
                    ['title' => 'Sample bolt & mid/end clamp torque check', 'input_type' => 'numeric', 'unit' => 'Nm', 'min_value' => 14, 'max_value' => 25],
                    ['title' => 'Inspect galvanized steel structures for rust or corrosion', 'input_type' => 'pass_fail_na', 'is_photo_required' => true],
                    ['title' => 'Inspect pile foundations / concrete blocks for cracking or erosion', 'input_type' => 'pass_fail_na'],
                    ['title' => 'Verify cable trays, conduits, and UV-resistant cable ties', 'input_type' => 'pass_fail_na'],
                ],
            ],
            [
                'code' => 'PM-DCB-S',
                'name' => 'DC Combiner / String Boxes Service',
                'component_type' => 'combiner_box',
                'default_frequency' => 'semi_annual',
                'estimated_duration_hours' => 3.5,
                'description' => 'Semi-annual inspection of fuses, SPDs, DC isolators, IP seals, and terminal IR scan.',
                'items' => [
                    ['title' => 'Inspect DC string fuses and fuse holders for discoloration or heat', 'input_type' => 'pass_fail_na'],
                    ['title' => 'Verify DC SPD status indicators (green / healthy)', 'input_type' => 'pass_fail_na'],
                    ['title' => 'Operate and verify DC isolator switch mechanism', 'input_type' => 'pass_fail_na'],
                    ['title' => 'Check enclosure IP65 gaskets, cable glands, and moisture ingress', 'input_type' => 'pass_fail_na'],
                    ['title' => 'Max terminal temperature (IR spot check)', 'input_type' => 'numeric', 'unit' => '°C', 'min_value' => 15, 'max_value' => 65, 'is_photo_required' => true],
                ],
            ],
            [
                'code' => 'PM-INV-Q',
                'name' => 'Inverter Preventive Service',
                'component_type' => 'inverter',
                'default_frequency' => 'quarterly',
                'estimated_duration_hours' => 3.0,
                'description' => 'Quarterly/semi-annual inverter filter cleaning, fan check, error-log review, and terminal torque.',
                'items' => [
                    ['title' => 'Clean or replace intake air filters and cooling heat sinks', 'input_type' => 'pass_fail_na', 'is_photo_required' => true],
                    ['title' => 'Verify all cooling fans operate smoothly with no abnormal noise', 'input_type' => 'pass_fail_na'],
                    ['title' => 'Review inverter alarm / error history & firmware version', 'input_type' => 'pass_fail_na'],
                    ['title' => 'Check DC & AC terminal tightness and insulation resistance (≥ 1 MΩ)', 'input_type' => 'numeric', 'unit' => 'MΩ', 'min_value' => 1, 'max_value' => 1000],
                    ['title' => 'Verify SCADA / monitoring portal communication status', 'input_type' => 'pass_fail_na'],
                ],
            ],
            [
                'code' => 'PM-TRF-A',
                'name' => 'Transformers & MV Switchgear Service',
                'component_type' => 'transformer',
                'default_frequency' => 'annual',
                'estimated_duration_hours' => 5.0,
                'description' => 'Annual oil / DGA check, bushings, silica gel breather, and MV protection relay test.',
                'items' => [
                    ['title' => 'Check transformer oil level and inspect for leaks around gaskets', 'input_type' => 'pass_fail_na', 'is_photo_required' => true],
                    ['title' => 'Oil temperature reading under load', 'input_type' => 'numeric', 'unit' => '°C', 'min_value' => 20, 'max_value' => 85],
                    ['title' => 'Inspect silica gel breather color and replace if saturated', 'input_type' => 'pass_fail_na'],
                    ['title' => 'Inspect HV/LV bushings and arrestors for cracks or tracking', 'input_type' => 'pass_fail_na'],
                    ['title' => 'MV switchgear & protection relay trip test verified', 'input_type' => 'pass_fail_na'],
                ],
            ],
            [
                'code' => 'PM-EAR-A',
                'name' => 'Earthing & Lightning Protection Test',
                'component_type' => 'earthing',
                'default_frequency' => 'annual',
                'estimated_duration_hours' => 4.0,
                'description' => 'Annual pre-monsoon earth pit resistance (< 5 Ω) and array bonding continuity test.',
                'items' => [
                    ['title' => 'Earth pit resistance measurement (target ≤ 5 Ω)', 'input_type' => 'numeric', 'unit' => 'Ω', 'min_value' => 0, 'max_value' => 5, 'is_photo_required' => true],
                    ['title' => 'Verify equipotential bonding continuity across module frames & structures', 'input_type' => 'pass_fail_na'],
                    ['title' => 'Inspect lightning arrestors, down conductors, and earth pit covers', 'input_type' => 'pass_fail_na'],
                ],
            ],
            [
                'code' => 'PM-WST-Q',
                'name' => 'Weather Station & Pyranometer Service',
                'component_type' => 'weather_station',
                'default_frequency' => 'quarterly',
                'estimated_duration_hours' => 1.5,
                'description' => 'Quarterly pyranometer dome cleaning, spirit-level check, and calibration validity.',
                'items' => [
                    ['title' => 'Clean pyranometer glass dome with soft cloth and distilled water', 'input_type' => 'pass_fail_na', 'is_photo_required' => true],
                    ['title' => 'Check pyranometer spirit level & POA tilt alignment', 'input_type' => 'pass_fail_na'],
                    ['title' => 'Verify ambient & module temperature sensor readings against reference', 'input_type' => 'pass_fail_na'],
                    ['title' => 'Confirm calibration certificate is within validity period', 'input_type' => 'pass_fail_na'],
                ],
            ],
            [
                'code' => 'PM-IR-A',
                'name' => 'IR Thermography Array Scan (IEC TS 62446-3)',
                'component_type' => 'thermography',
                'default_frequency' => 'annual',
                'estimated_duration_hours' => 5.0,
                'description' => 'Annual infrared thermography scan at ≥ 600 W/m² to detect hotspots, bypass diodes, and bad connectors.',
                'items' => [
                    ['title' => 'POA Irradiance during scan (IEC requires ≥ 600 W/m²)', 'input_type' => 'numeric', 'unit' => 'W/m²', 'min_value' => 600, 'max_value' => 1400],
                    ['title' => 'Full PV array scanned for cell hotspots / diode faults', 'input_type' => 'pass_fail_na', 'is_photo_required' => true],
                    ['title' => 'Inverter, combiner, and MV terminations thermally scanned', 'input_type' => 'pass_fail_na'],
                ],
            ],
            [
                'code' => 'PM-CIV-M',
                'name' => 'Site Security, Fence & Civil Upkeep',
                'component_type' => 'civil_security',
                'default_frequency' => 'monthly',
                'estimated_duration_hours' => 2.5,
                'description' => 'Monthly check of perimeter fence, gates, CCTV, storm drainage, vegetation, and access roads.',
                'items' => [
                    ['title' => 'Inspect perimeter fence, barbed wire, and main access gates', 'input_type' => 'pass_fail_na'],
                    ['title' => 'Verify CCTV cameras, NVR recording, and perimeter lighting', 'input_type' => 'pass_fail_na'],
                    ['title' => 'Inspect storm-water drains and culverts for blockages', 'input_type' => 'pass_fail_na'],
                    ['title' => 'Check grass/vegetation height under arrays (< 30 cm)', 'input_type' => 'pass_fail_na', 'is_photo_required' => true],
                ],
            ],
        ];

        foreach ($templates as $tplData) {
            $items = $tplData['items'];
            unset($tplData['items']);

            $tpl = OmPmTemplate::firstOrCreate(
                ['code' => $tplData['code']],
                $tplData
            );

            if ($tpl->items()->count() === 0) {
                foreach ($items as $idx => $item) {
                    OmPmTemplateItem::create([
                        'om_pm_template_id' => $tpl->id,
                        'sort_order'        => $idx + 1,
                        'title'             => $item['title'],
                        'input_type'        => $item['input_type'] ?? 'pass_fail_na',
                        'unit'              => $item['unit'] ?? null,
                        'min_value'         => $item['min_value'] ?? null,
                        'max_value'         => $item['max_value'] ?? null,
                        'is_photo_required' => $item['is_photo_required'] ?? false,
                        'is_mandatory'      => true,
                    ]);
                }
            }
        }

        if ($this->command) {
            $this->command->info('Seeded 10 standard Solar O&M PM templates.');
        }
    }
}
