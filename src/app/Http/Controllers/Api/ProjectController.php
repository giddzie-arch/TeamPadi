<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreProjectRequest;
use App\Models\Project;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class ProjectController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $orgIds = $user->organizations()->pluck('organizations.id');

        // Members only see projects they currently work on (tasks assigned to them);
        // owners/admins see everything in the organization plus their own projects.
        $orgRole = $orgIds->isNotEmpty()
            ? $user->organizations()->whereIn('organizations.id', $orgIds)->first()?->pivot->role
            : null;

        $projects = Project::query()
            ->with(['user:id,name,email', 'tasks.assignee:id,name,email'])
            ->where(function ($query) use ($user, $orgIds, $orgRole) {
                $query->where('user_id', $user->id);

                if ($orgIds->isNotEmpty()) {
                    if ($orgRole === 'member') {
                        $query->orWhereHas('tasks', fn ($t) => $t->where('assigned_to', $user->id));
                    } else {
                        $query->orWhereIn('organization_id', $orgIds);
                    }
                }
            })
            ->latest()
            ->paginate(10);

        return response()->json($projects, Response::HTTP_OK);
    }

    public function store(StoreProjectRequest $request): JsonResponse
    {
        $data = $request->validated();

        // Attach the project to the creator's active organization
        $org = $request->user()->organizations()->first();
        $data['organization_id'] = $org?->pivot?->organization_id ?? $org?->id;

        // No methodology picked? Fall back to the organization default chosen at registration
        if (empty($data['methodology'])) {
            $data['methodology'] = $org?->default_methodology ?? 'kanban';
        }

        $project = $request->user()->projects()->create($data);

        return response()->json([
            'message' => 'Project created successfully.',
            'data'    => $project,
        ], Response::HTTP_CREATED);
    }

    public function show(Project $project): JsonResponse
    {
        $user = auth()->user();
        $inSameOrg = $project->organization_id
            && $user->organizations()->where('organizations.id', $project->organization_id)->exists();

        if ($project->user_id !== $user->id && !$inSameOrg) {
            return response()->json(['message' => 'Forbidden.'], Response::HTTP_FORBIDDEN);
        }

        return response()->json($project->load('tasks'), Response::HTTP_OK);
    }

    // PUT/PATCH /api/projects/{project} - Owner/admin edits project name & description
    public function update(Request $request, Project $project): JsonResponse
    {
        $user = $request->user();
        $project->load('organization');
        $org = $project->organization;

        $callerRole = $org
            ? $user->organizations()->where('organizations.id', $org->id)->first()?->pivot->role
            : ($project->user_id === $user->id ? 'owner' : 'member');

        if (! in_array($callerRole, ['owner', 'admin'])) {
            return response()->json(['message' => 'Unauthorized. Only the owner or admins can edit projects.'], 403);
        }

        $fields = $request->validate([
            'name'        => 'required|string|min:3|max:100',
            'description' => 'nullable|string|max:1000',
            'status'      => 'nullable|in:draft,in_progress,completed',
            'methodology' => 'nullable|in:kanban,scrum,waterfall,simple',
        ]);

        $project->update([
            'name'        => $fields['name'],
            'description' => $fields['description'] ?? null,
            'status'      => $fields['status'] ?? $project->status,
            'methodology' => $fields['methodology'] ?? $project->methodology,
        ]);

        return response()->json([
            'message' => 'Project updated successfully.',
            'data'    => $project,
        ], 200);
    }

    public function destroy(Project $project): JsonResponse
    {
        if ($project->user_id !== auth()->id()) {
            return response()->json(['message' => 'Forbidden.'], Response::HTTP_FORBIDDEN);
        }

        $project->delete();

        return response()->json(['message' => 'Project deleted.'], Response::HTTP_OK);
    }
}