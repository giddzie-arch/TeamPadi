<?php

namespace Tests\Feature;

use App\Models\Organization;
use App\Models\Project;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ReminderChatAssistantTest extends TestCase
{
    use RefreshDatabase;

    private function projectFor(User $owner, string $methodology = 'kanban'): Project
    {
        $organization = Organization::create([
            'name' => 'Acme',
            'default_methodology' => $methodology,
        ]);

        $organization->users()->attach($owner->id, ['role' => 'owner']);

        return Project::create([
            'organization_id' => $organization->id,
            'user_id' => $owner->id,
            'name' => 'Acme Project',
            'status' => 'in_progress',
            'methodology' => $methodology,
        ]);
    }

    private function task(Project $project, array $attributes = []): Task
    {
        return Task::create(array_merge([
            'project_id' => $project->id,
            'title' => 'Some task',
            'status' => 'todo',
            'priority' => 'medium',
            'due_date' => now()->subDays(3)->toDateString(),
        ], $attributes));
    }

    public function test_overdue_reminders_are_scoped_to_the_owner_and_prioritise_non_sprints(): void
    {
        $owner = User::factory()->create();
        $someoneElse = User::factory()->create();

        $kanban = $this->projectFor($owner, 'kanban');
        $scrum = $this->projectFor($owner, 'scrum');
        $foreign = $this->projectFor($someoneElse, 'kanban');

        $kanbanTask = $this->task($kanban, ['assigned_to' => $owner->id]);
        $this->task($scrum, ['assigned_to' => $owner->id]);
        $this->task($kanban, ['assigned_to' => $owner->id, 'status' => 'done']);
        $this->task($foreign, ['assigned_to' => $someoneElse->id]);

        Sanctum::actingAs($owner);

        $response = $this->getJson('/api/reminders/overdue');

        $response->assertOk()->assertJsonCount(2);
        $this->assertSame($kanbanTask->id, $response->json()[0]['id']);
        $this->assertFalse($response->json()[0]['is_sprint']);
        $this->assertTrue($response->json()[1]['is_sprint']);
    }

    public function test_project_members_can_chat_but_outsiders_cannot(): void
    {
        $owner = User::factory()->create();
        $member = User::factory()->create();
        $outsider = User::factory()->create();

        $project = $this->projectFor($owner);
        $project->organization->users()->attach($member->id, ['role' => 'member']);

        Sanctum::actingAs($member);

        $this->postJson("/api/projects/{$project->id}/messages", ['body' => 'Hello team'])
            ->assertCreated()
            ->assertJsonPath('body', 'Hello team');

        $this->getJson("/api/projects/{$project->id}/messages")
            ->assertOk()
            ->assertJsonCount(1)
            ->assertJsonPath('0.user.name', $member->name);

        Sanctum::actingAs($outsider);

        $this->getJson("/api/projects/{$project->id}/messages")->assertForbidden();
        $this->postJson("/api/projects/{$project->id}/messages", ['body' => 'Nope'])->assertForbidden();
    }

    public function test_mepaddi_answers_questions_and_keeps_a_conversation(): void
    {
        $owner = User::factory()->create();
        $project = $this->projectFor($owner);
        $this->task($project, ['assigned_to' => $owner->id, 'title' => 'Fix the login bug']);

        Sanctum::actingAs($owner);

        $response = $this->postJson("/api/projects/{$project->id}/assistant/messages", [
            'message' => 'What is overdue?',
        ]);

        $response->assertCreated()
            ->assertJsonPath('assistant_message.role', 'assistant');

        $this->assertStringContainsString(
            'overdue',
            strtolower($response->json('assistant_message.body')),
        );

        $this->getJson("/api/projects/{$project->id}/assistant/messages")
            ->assertOk()
            ->assertJsonCount(2);

        $this->deleteJson("/api/projects/{$project->id}/assistant/messages")->assertOk();

        $this->getJson("/api/projects/{$project->id}/assistant/messages")
            ->assertOk()
            ->assertJsonCount(0);
    }
}
