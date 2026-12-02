<?php

namespace Tests\Feature;

use App\Models\Organization;
use App\Models\Project;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ProjectCallAndMentionTest extends TestCase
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

    public function test_messages_can_mention_a_teammate(): void
    {
        $owner = User::factory()->create(['name' => 'Ada Owner']);
        $member = User::factory()->create();

        $project = $this->projectFor($owner);
        $project->organization->users()->attach($member->id, ['role' => 'member']);

        Sanctum::actingAs($member);

        $response = $this->postJson("/api/projects/{$project->id}/messages", [
            'body' => '@Ada Owner please review this',
            'mentioned_user_ids' => [$owner->id],
        ]);

        $response->assertCreated()
            ->assertJsonPath('mentioned_users.0.id', $owner->id)
            ->assertJsonPath('mentioned_users.0.name', 'Ada Owner');

        $this->getJson("/api/projects/{$project->id}/messages")
            ->assertOk()
            ->assertJsonPath('0.mentioned_users.0.id', $owner->id);
    }

    public function test_mentioned_member_sees_the_project_in_their_project_list(): void
    {
        $owner = User::factory()->create();
        $member = User::factory()->create();

        $project = $this->projectFor($owner);
        $project->organization->users()->attach($member->id, ['role' => 'member']);

        $other = Project::create([
            'organization_id' => $project->organization_id,
            'user_id' => $owner->id,
            'name' => 'Unrelated Project',
            'status' => 'in_progress',
            'methodology' => 'kanban',
        ]);

        Sanctum::actingAs($owner);
        $this->postJson("/api/projects/{$project->id}/messages", [
            'body' => '@'.$member->name.' please take a look',
            'mentioned_user_ids' => [$member->id],
        ])->assertCreated();

        Sanctum::actingAs($member);

        $response = $this->getJson('/api/projects')->assertOk();

        $ids = collect($response->json('data'))->pluck('id')->all();

        $this->assertContains($project->id, $ids);
        $this->assertNotContains($other->id, $ids);
    }

    public function test_latest_messages_endpoint_returns_visible_project_latest_only(): void
    {
        $owner = User::factory()->create();
        $member = User::factory()->create();

        $project = $this->projectFor($owner);
        $project->organization->users()->attach($member->id, ['role' => 'member']);

        $other = Project::create([
            'organization_id' => $project->organization_id,
            'user_id' => $owner->id,
            'name' => 'Private Project',
            'status' => 'in_progress',
            'methodology' => 'kanban',
        ]);

        Sanctum::actingAs($owner);

        $this->postJson("/api/projects/{$project->id}/messages", [
            'body' => '@'.$member->name.' first',
            'mentioned_user_ids' => [$member->id],
        ])->assertCreated();

        $latest = $this->postJson("/api/projects/{$project->id}/messages", [
            'body' => 'latest update',
        ])->assertCreated()->json();

        $this->postJson("/api/projects/{$other->id}/messages", [
            'body' => 'hidden update',
        ])->assertCreated();

        Sanctum::actingAs($member);

        $response = $this->getJson('/api/messages/latest')
            ->assertOk()
            ->assertJsonCount(1);

        $this->assertSame($latest['id'], $response->json('0.id'));
        $this->assertSame($project->id, $response->json('0.project_id'));
    }

    public function test_authenticated_requests_update_last_seen(): void
    {
        $user = User::factory()->create();

        $this->assertNull($user->last_seen_at);

        Sanctum::actingAs($user);
        $this->getJson('/api/user/profile')->assertOk();

        $this->assertNotNull($user->fresh()->last_seen_at);
    }

    public function test_direct_call_can_be_started_joined_and_signalled(): void
    {
        $owner = User::factory()->create();
        $member = User::factory()->create();

        $project = $this->projectFor($owner);
        $project->organization->users()->attach($member->id, ['role' => 'member']);

        Sanctum::actingAs($owner);

        $response = $this->postJson("/api/projects/{$project->id}/calls", [
            'type' => 'audio',
            'scope' => 'direct',
            'target_user_id' => $member->id,
        ]);

        $response->assertCreated()->assertJsonPath('status', 'ringing');
        $callId = $response->json('id');

        $this->getJson('/api/calls/active')->assertOk()->assertJsonFragment(['id' => $callId]);

        Sanctum::actingAs($member);

        $this->getJson('/api/calls/active')->assertOk()->assertJsonFragment(['id' => $callId]);
        $this->postJson("/api/calls/{$callId}/join")
            ->assertOk()
            ->assertJsonPath('status', 'active');

        Sanctum::actingAs($owner);

        $this->postJson("/api/calls/{$callId}/signals", [
            'to_user_id' => $member->id,
            'type' => 'offer',
            'payload' => ['type' => 'offer', 'sdp' => 'v=0'],
        ])->assertCreated();

        Sanctum::actingAs($member);

        $signals = $this->getJson("/api/calls/{$callId}/signals")
            ->assertOk()
            ->assertJsonCount(1);

        $this->assertSame($owner->id, $signals->json('0.from_user_id'));
        $this->getJson("/api/calls/{$callId}/signals")->assertOk()->assertJsonCount(0);

        $this->postJson("/api/calls/{$callId}/leave")
            ->assertOk()
            ->assertJsonPath('status', 'ended');
    }

    public function test_group_calls_are_scoped_to_project_members(): void
    {
        $owner = User::factory()->create();
        $member = User::factory()->create();
        $outsider = User::factory()->create();

        $project = $this->projectFor($owner);
        $project->organization->users()->attach($member->id, ['role' => 'member']);

        Sanctum::actingAs($owner);

        $response = $this->postJson("/api/projects/{$project->id}/calls", [
            'type' => 'video',
            'scope' => 'group',
        ]);

        $response->assertCreated()->assertJsonPath('status', 'active');
        $callId = $response->json('id');

        Sanctum::actingAs($member);
        $this->postJson("/api/calls/{$callId}/join")
            ->assertOk()
            ->assertJsonPath('status', 'active');

        Sanctum::actingAs($outsider);
        $this->postJson("/api/calls/{$callId}/join")->assertForbidden();
        $this->getJson('/api/calls/active')->assertOk();

        Sanctum::actingAs($member);
        $this->postJson("/api/calls/{$callId}/leave")->assertOk();

        Sanctum::actingAs($owner);
        $this->postJson("/api/calls/{$callId}/end")
            ->assertOk()
            ->assertJsonPath('status', 'ended');
    }
}
