<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Task;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ReminderController extends Controller
{
    /**
     * GET /api/reminders/overdue
     *
     * Open tasks assigned to the authenticated user whose due date has passed.
     * The reminder lasts until the task is completed or deleted. Non-sprint
     * methodologies are surfaced first because nothing will roll them over.
     */
    public function overdue(Request $request): JsonResponse
    {
        $today = now()->startOfDay();

        $reminders = Task::overdue()
            ->where('assigned_to', $request->user()->id)
            ->with([
                'project:id,name,methodology,organization_id',
                'assignee:id,name,email',
            ])
            ->get()
            ->map(function (Task $task) use ($today) {
                $daysOverdue = (int) abs($task->due_date->startOfDay()->diffInDays($today));
                $methodology = $task->project?->methodology ?? 'kanban';

                return [
                    'id' => $task->id,
                    'project_id' => $task->project_id,
                    'title' => $task->title,
                    'status' => $task->status,
                    'priority' => $task->priority,
                    'due_date' => $task->due_date?->toDateString(),
                    'assigned_to' => $task->assigned_to,
                    'assignee' => $task->assignee,
                    'days_overdue' => $daysOverdue,
                    'is_sprint' => $methodology === 'scrum',
                    'methodology' => $methodology,
                    'project' => [
                        'id' => $task->project?->id,
                        'name' => $task->project?->name,
                        'methodology' => $methodology,
                    ],
                ];
            })
            ->sortBy([
                ['is_sprint', 'asc'],
                ['days_overdue', 'desc'],
            ])
            ->values();

        return response()->json($reminders, 200);
    }
}
