<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Project;
use App\Models\Sprint;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class SprintController extends Controller
{
    private function authorize(Request $request, Project $project): ?JsonResponse
    {
        $user = $request->user();
        $org = $project->organization;

        $callerRole = $org
            ? $user->organizations()->where('organizations.id', $org->id)->first()?->pivot->role
            : ($project->user_id === $user->id ? 'owner' : 'member');

        if (! in_array($callerRole, ['owner', 'admin'])) {
            return response()->json([
                'message' => 'Unauthorized. Only the owner or admins can manage sprints.',
            ], Response::HTTP_FORBIDDEN);
        }

        return null;
    }

    // GET /api/projects/{project}/sprints
    public function index(Project $project): JsonResponse
    {
        $sprints = $project->sprints()
            ->orderByDesc('created_at')
            ->get();

        return response()->json($sprints, Response::HTTP_OK);
    }

    // POST /api/projects/{project}/sprints - start a new sprint
    public function store(Request $request, Project $project): JsonResponse
    {
        if ($response = $this->authorize($request, $project)) {
            return $response;
        }

        if ($project->sprints()->whereNull('completed_at')->exists()) {
            return response()->json([
                'message' => 'A sprint is already running for this project. Complete it before starting a new one.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $fields = $request->validate([
            'name'   => 'nullable|string|max:255',
            'ends_at'=> 'nullable|date|after:today',
        ]);

        $sprint = $project->sprints()->create([
            'name'      => $fields['name'] ?? ('Sprint ' . ($project->sprints()->count() + 1)),
            'starts_at' => now(),
            'ends_at'   => $fields['ends_at'] ?? null,
        ]);

        return response()->json([
            'message' => 'Sprint started successfully.',
            'sprint'  => $sprint,
        ], Response::HTTP_CREATED);
    }

    // POST /api/sprints/{sprint}/complete - finish a sprint, return unfinished work to the backlog
    public function complete(Request $request, Sprint $sprint): JsonResponse
    {
        if ($response = $this->authorize($request, $sprint->project)) {
            return $response;
        }

        if ($sprint->completed_at) {
            return response()->json(['message' => 'This sprint is already completed.'], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $sprint->update(['completed_at' => now()]);

        // Scrum rule: unfinished work goes back to the backlog for re-planning
        $sprint->tasks()
            ->where('status', '!=', 'done')
            ->update(['status' => 'todo', 'sprint_id' => null]);

        return response()->json([
            'message' => 'Sprint completed. Unfinished tasks were returned to the backlog.',
            'sprint'  => $sprint,
        ], Response::HTTP_OK);
    }
}
