<?php

namespace Tests\Feature;

use App\Models\Organization;
use App\Models\Project;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ActivityLogTest extends TestCase
{
    use RefreshDatabase;

    private function projectFor(User $owner): Project
    {
        $organization = Organization::create(['name' => 'Acme']);

        $organization->users()->attach($owner->id, ['role' => 'owner']);

        return Project::create([
            'organization_id' => $organization->id,
            'user_id' => $owner->id,
            'name' => 'Acme Project',
            'status' => 'in_progress',
            'methodology' => 'kanban',
        ]);
    }

    public function test_writes_are_logged_and_only_the_owner_can_view_them(): void
    {
        $owner = User::factory()->create();
        $member = User::factory()->create();

        $project = $this->projectFor($owner);
        $project->organization->users()->attach($member->id, ['role' => 'member']);

        Sanctum::actingAs($member);

        $this->postJson("/api/projects/{$project->id}/messages", [
            'body' => 'Working on the release',
        ])->assertCreated();

        Sanctum::actingAs($owner);

        $this->getJson('/api/activity-logs')
            ->assertOk()
            ->assertJsonPath('data.0.action', 'message.sent')
            ->assertJsonPath('data.0.user_id', $member->id);

        Sanctum::actingAs($member);
        $this->getJson('/api/activity-logs')->assertForbidden();
    }
}
