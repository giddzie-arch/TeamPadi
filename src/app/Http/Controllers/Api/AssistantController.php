<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AssistantMessage;
use App\Models\Project;
use App\Services\MePaddiService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AssistantController extends Controller
{
    public function __construct(private readonly MePaddiService $assistant) {}

    /**
     * GET /api/projects/{project}/assistant/messages
     */
    public function index(Request $request, Project $project): JsonResponse
    {
        if (! $project->isAccessibleBy($request->user())) {
            return response()->json(['message' => 'You do not have access to this project.'], 403);
        }

        $messages = $project->assistantMessages()
            ->where('user_id', $request->user()->id)
            ->limit(200)
            ->get()
            ->reverse()
            ->values();

        return response()->json($messages, 200);
    }

    /**
     * POST /api/projects/{project}/assistant/messages
     */
    public function store(Request $request, Project $project): JsonResponse
    {
        if (! $project->isAccessibleBy($request->user())) {
            return response()->json(['message' => 'You do not have access to this project.'], 403);
        }

        $fields = $request->validate([
            'message' => 'required|string|max:1000',
        ]);

        $userMessage = $project->assistantMessages()->create([
            'user_id' => $request->user()->id,
            'role' => 'user',
            'body' => $fields['message'],
        ]);

        $answer = $this->assistant->respond($project, $request->user(), $fields['message']);

        $assistantMessage = $project->assistantMessages()->create([
            'user_id' => $request->user()->id,
            'role' => 'assistant',
            'body' => $answer['reply'],
        ]);

        return response()->json([
            'user_message' => $userMessage,
            'assistant_message' => $assistantMessage,
            'recommendations' => $answer['recommendations'],
        ], 201);
    }

    /**
     * DELETE /api/projects/{project}/assistant/messages
     *
     * Clear the current user's MePaddi conversation for this project.
     */
    public function destroy(Request $request, Project $project): JsonResponse
    {
        if (! $project->isAccessibleBy($request->user())) {
            return response()->json(['message' => 'You do not have access to this project.'], 403);
        }

        AssistantMessage::where('project_id', $project->id)
            ->where('user_id', $request->user()->id)
            ->delete();

        return response()->json(['message' => 'Conversation cleared.'], 200);
    }
}
