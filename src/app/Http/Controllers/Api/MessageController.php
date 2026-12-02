<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Project;
use App\Models\ProjectMessage;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Validation\Rule;

class MessageController extends Controller
{
    /**
     * GET /api/messages/latest
     *
     * Latest message per visible project, used to show an unread badge on chat.
     */
    public function latest(Request $request): JsonResponse
    {
        $projectIds = Project::query()->visibleTo($request->user())->pluck('id');

        if ($projectIds->isEmpty()) {
            return response()->json([], 200);
        }

        $latestIds = ProjectMessage::query()
            ->whereIn('project_id', $projectIds)
            ->selectRaw('MAX(id) as id')
            ->groupBy('project_id')
            ->pluck('id');

        $messages = ProjectMessage::query()
            ->whereIn('id', $latestIds)
            ->with('user:id,name,email')
            ->get();

        return response()->json($messages, 200);
    }

    /**
     * GET /api/projects/{project}/messages
     */
    public function index(Request $request, Project $project): JsonResponse
    {
        if (! $project->isAccessibleBy($request->user())) {
            return response()->json(['message' => 'You do not have access to this project.'], 403);
        }

        // Latest 200, returned oldest-first so the thread reads naturally.
        $messages = $project->messages()
            ->with('user:id,name,email')
            ->limit(200)
            ->get()
            ->reverse()
            ->values();

        return response()->json($this->attachMentionedUsers($messages), 200);
    }

    /**
     * POST /api/projects/{project}/messages
     */
    public function store(Request $request, Project $project): JsonResponse
    {
        if (! $project->isAccessibleBy($request->user())) {
            return response()->json(['message' => 'You do not have access to this project.'], 403);
        }

        $memberIds = $project->memberIds()->map(fn ($id) => (int) $id)->values();

        $fields = $request->validate([
            'body' => 'required|string|max:2000',
            'mentioned_user_ids' => 'nullable|array',
            'mentioned_user_ids.*' => ['integer', Rule::in($memberIds->all())],
        ]);

        $mentioned = collect($fields['mentioned_user_ids'] ?? []);

        // Also honour @Full Name typed by hand, so mentions work without the picker.
        $members = User::whereIn('id', $memberIds)->select('id', 'name')->get();
        foreach ($members as $member) {
            if (str_contains($fields['body'], '@'.$member->name)) {
                $mentioned->push($member->id);
            }
        }

        $mentionedIds = $mentioned->unique()->values()->all();

        $message = $project->messages()->create([
            'user_id' => $request->user()->id,
            'body' => $fields['body'],
            'mentioned_user_ids' => $mentionedIds !== [] ? $mentionedIds : null,
        ]);

        $message->load('user:id,name,email');

        return response()->json(
            $this->attachMentionedUsers(collect([$message]))->first(),
            201,
        );
    }

    /**
     * Attach the mentioned users to each message in a single query.
     *
     * @param  Collection<int, ProjectMessage>  $messages
     * @return Collection<int, ProjectMessage>
     */
    private function attachMentionedUsers(Collection $messages): Collection
    {
        $allIds = $messages
            ->flatMap(fn (ProjectMessage $message) => $message->mentioned_user_ids ?? [])
            ->unique()
            ->values();

        $users = $allIds->isEmpty()
            ? collect()
            : User::whereIn('id', $allIds)->select('id', 'name', 'email')->get()->keyBy('id');

        return $messages->each(function (ProjectMessage $message) use ($users) {
            $message->setAttribute(
                'mentioned_users',
                collect($message->mentioned_user_ids ?? [])
                    ->map(fn ($id) => $users->get($id))
                    ->filter()
                    ->values(),
            );
        });
    }
}
