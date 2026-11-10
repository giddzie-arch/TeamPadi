<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Project;
use App\Models\Task;
use App\Models\User;
use App\Notifications\TaskAssignedNotification;
use App\Notifications\TaskCompletedNotification;
use App\Notifications\TaskReassignedNotification;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class TaskController extends Controller
{
    // GET /api/projects/{project}/tasks
    public function index(Project $project)
    {
        $tasks = $project->tasks()->with('assignee:id,name,email', 'completedBy:id,name,email')->latest()->get();
        return response()->json($tasks, 200);
    }

    // POST /api/projects/{project}/tasks
    public function store(Request $request, Project $project)
    {
        // Only owners/admins can create tasks
        $project->load('organization');
        $org = $project->organization;

        $callerRole = $org
            ? $request->user()->organizations()->where('organizations.id', $org->id)->first()?->pivot->role
            : ($project->user_id === $request->user()->id ? 'owner' : 'member');

        if (! in_array($callerRole, ['owner', 'admin'])) {
            return response()->json([
                'message' => 'Unauthorized. Only the owner or admins can create tasks.',
            ], 403);
        }

        $fields = $request->validate([
            'title'        => 'required|string|max:255',
            'status'       => 'nullable|in:todo,in_progress,done',
            'priority'     => 'nullable|in:low,medium,high',
            'assigned_to'  => 'nullable|exists:users,id',
            'due_date'     => 'nullable|date',
            'story_points' => 'nullable|integer|min:0|max:100',
            'depends_on'   => [
                'nullable',
                Rule::exists('tasks', 'id')->where('project_id', $project->id),
            ],
            'sprint_id'    => [
                'nullable',
                Rule::exists('sprints', 'id')->where('project_id', $project->id),
            ],
        ]);
        $task = $project->tasks()->create([
            'title'        => $fields['title'],
            'status'       => $fields['status'] ?? 'todo',
            'priority'     => $fields['priority'] ?? 'medium',
            'assigned_to'  => $fields['assigned_to'] ?? null,
            'due_date'     => $fields['due_date'] ?? null,
            'story_points' => $fields['story_points'] ?? null,
            'depends_on'   => $fields['depends_on'] ?? null,
            'sprint_id'    => $fields['sprint_id'] ?? null,
            // Created directly in the done column: stamp the creator right away
            'completed_by' => ($fields['status'] ?? null) === 'done' ? $request->user()->id : null,
        ]);

        return response()->json($task->load('assignee:id,name,email', 'completedBy:id,name,email'), 201);
    }

    // PATCH /api/tasks/{task}
    public function update(Request $request, Task $task)
    {
        // Access level: owners/admins manage everything; members may only move
        // the cards assigned to them (status changes only — no editing details)
        $project = $task->project->load('organization');
        $org = $project->organization;

        $callerRole = $org
            ? $request->user()->organizations()->where('organizations.id', $org->id)->first()?->pivot->role
            : ($project->user_id === $request->user()->id ? 'owner' : 'member');

        $isLead = in_array($callerRole, ['owner', 'admin']);

        if (!$isLead) {
            if ($task->assigned_to !== $request->user()->id) {
                return response()->json([
                    'message' => 'You can only move tasks that are assigned to you.',
                ], 403);
            }

            $extraFields = collect(['title', 'priority', 'assigned_to', 'due_date', 'story_points', 'depends_on', 'sprint_id'])
                ->filter(fn ($f) => $request->has($f));

            if ($extraFields->isNotEmpty()) {
                return response()->json([
                    'message' => 'As a member you can only update task status, not its details.',
                ], 403);
            }
        }

        $fields = $request->validate([
            'title'        => 'sometimes|required|string|max:255',
            'status'       => 'sometimes|required|in:todo,in_progress,done',
            'priority'     => 'sometimes|required|in:low,medium,high',
            'assigned_to'  => 'nullable|exists:users,id',
            'due_date'     => 'nullable|date',
            'story_points' => 'nullable|integer|min:0|max:100',
            'depends_on'   => [
                'nullable',
                Rule::exists('tasks', 'id')->where('project_id', $task->project_id),
            ],
            'sprint_id'    => [
                'nullable',
                Rule::exists('sprints', 'id')->where('project_id', $task->project_id),
            ],
        ]);

        // A task can never depend on itself
        if (($fields['depends_on'] ?? null) === $task->id) {
            return response()->json([
                'message' => 'A task cannot depend on itself.',
                'errors'  => ['depends_on' => ['A task cannot depend on itself.']],
            ], 422);
        }

        // Waterfall guardrail: blocks moving the status forward while the prerequisite is unfinished
        $newStatus = $fields['status'] ?? null;
        $movingForward = $newStatus !== null
            && $newStatus !== 'todo'
            && $task->status !== 'done'
            && $newStatus !== $task->status;

        $prerequisite = $task->prerequisite;

        $newDependsOn = $fields['depends_on'] ?? null;
        $prerequisitePending = $newDependsOn === null
            ? ($prerequisite && $prerequisite->status !== 'done')
            : (Task::find($newDependsOn)?->status !== 'done');

        if ($movingForward && $prerequisitePending) {
            $prereqTitle = $newDependsOn !== null
                ? Task::find($newDependsOn)?->title
                : $prerequisite?->title;

            return response()->json([
                'message' => "Waterfall constraint violated: \"{$prereqTitle}\" is not finished yet.",
                'error_code' => 'prerequisite_pending',
                'prerequisite' => ['id' => $newDependsOn ?? $prerequisite?->id, 'title' => $prereqTitle],
            ], 422);
        }

        $previousStatus = $task->status;
        $task->update($fields);

        // A task was just completed: stamp who did it + notify the whole team by mail
        if (($fields['status'] ?? null) === 'done' && $previousStatus !== 'done') {
            $task->update(['completed_by' => $request->user()->id]);
            $task->load('project.organization');

            $project = $task->project;
            $org = $project->organization;
            $completedBy = $request->user()->name;

            $teamMembers = $org
                ? $org->users()->get()
                : User::whereKey($project->user_id)->get();

            $teamMembers
                ->filter(fn ($member) => $member->id !== $request->user()->id)
                ->each(fn ($member) => $member->notify(new TaskCompletedNotification($task, $completedBy)));
        }

        // Reopened work loses its completion attribution
        if (($fields['status'] ?? null) !== 'done' && $previousStatus === 'done') {
            $task->update(['completed_by' => null]);
        }

        return response()->json($task->load('assignee:id,name,email', 'completedBy:id,name,email'), 200);
    }

    // POST /api/tasks/{task}/reassign : Owner/admin reassigns a task to a team member
    public function reassign(Request $request, Task $task)
    {
        $project = $task->project;
        $org = $project->organization;

        if ($org) {
            $callerRole = $request->user()
                ->organizations()
                ->where('organizations.id', $org->id)
                ->first()
                ?->pivot->role;
        } else {
            // Legacy/standalone project: only its creator has owner rights
            $callerRole = $project->user_id === $request->user()->id ? 'owner' : 'member';
        }

        if (! in_array($callerRole, ['owner', 'admin'])) {
            return response()->json([
                'message' => 'Unauthorized. Only the owner or admins can reassign tasks.',
            ], 403);
        }

        // Team members eligible for assignment: org members, or just the creator for standalone projects
        $eligibleIds = $org
            ? $org->users()->pluck('users.id')
            : collect([$project->user_id]);

        $fields = $request->validate([
            'assigned_to' => [
                'nullable',
                Rule::in($eligibleIds),
            ],
            'reason' => 'required|string|max:1000',
        ]);

        $newAssigneeId = $fields['assigned_to'] ?? null;

        // Ignore a pointless change (same assignee already there)
        if ($newAssigneeId === $task->assigned_to) {
            return response()->json([
                'message' => 'Task is already assigned to that member.',
                'task'    => $task->load('assignee:id,name,email'),
            ], 422);
        }

        $previousAssignee = $task->assignee;

        $task->update(['assigned_to' => $newAssigneeId]);

        $task->load('assignee:id,name,email', 'project:id,name');

        $reassignedBy = $request->user()->name;
        $reason = $fields['reason'];

        // Notify the original (outgoing) task owner about the change
        if ($previousAssignee && $previousAssignee->id !== $request->user()->id) {
            $previousAssignee->notify(new TaskReassignedNotification(
                $task,
                $reason,
                $task->assignee?->name ?? 'an unassigned pool',
                $reassignedBy,
            ));
        }

        // Notify the new task owner about the assignment
        if ($task->assignee) {
            $task->assignee->notify(new TaskAssignedNotification($task, $reassignedBy));
        }

        return response()->json([
            'message' => 'Task reassigned successfully.',
            'task'    => $task,
        ], 200);
    }

    // DELETE /api/tasks/{task}
    public function destroy(Task $task)
    {
        $task->delete();
        return response()->json(['message' => 'Task deleted successfully.'], 200);
    }
}