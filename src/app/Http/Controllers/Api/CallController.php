<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CallSession;
use App\Models\Project;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CallController extends Controller
{
    /**
     * GET /api/calls/active
     *
     * Direct calls involving the user, plus group calls for projects the user can access.
     */
    public function active(Request $request): JsonResponse
    {
        $this->expireStaleRings();

        $user = $request->user();
        $orgIds = $user->organizations()->pluck('organizations.id');

        $calls = CallSession::query()
            ->with($this->relations())
            ->where('status', '!=', 'ended')
            ->where('created_at', '>=', now()->subHours(2))
            ->where(function ($query) use ($user, $orgIds) {
                $query->whereHas('participants', fn ($participant) => $participant->where('user_id', $user->id))
                    ->orWhere('target_user_id', $user->id)
                    ->orWhere(function ($group) use ($user, $orgIds) {
                        $group->where('scope', 'group')
                            ->whereHas('project', function ($project) use ($user, $orgIds) {
                                $project->where('user_id', $user->id);

                                if ($orgIds->isNotEmpty()) {
                                    $project->orWhereIn('organization_id', $orgIds);
                                }
                            });
                    });
            })
            ->latest()
            ->get();

        return response()->json($calls, 200);
    }

    /**
     * POST /api/projects/{project}/calls
     */
    public function store(Request $request, Project $project): JsonResponse
    {
        if (! $project->isAccessibleBy($request->user())) {
            return response()->json(['message' => 'You do not have access to this project.'], 403);
        }

        $fields = $request->validate([
            'type' => 'required|in:audio,video',
            'scope' => 'required|in:group,direct',
            'target_user_id' => 'nullable|integer',
        ]);

        $user = $request->user();
        $memberIds = $project->memberIds()->map(fn ($id) => (int) $id);
        $targetId = null;

        if ($fields['scope'] === 'direct') {
            $targetId = (int) ($fields['target_user_id'] ?? 0);

            if (! $targetId) {
                return response()->json(['message' => 'Choose a team member to call.'], 422);
            }

            if ($targetId === $user->id) {
                return response()->json(['message' => 'You cannot call yourself.'], 422);
            }

            if (! $memberIds->contains($targetId)) {
                return response()->json(['message' => 'That user is not a member of this project.'], 422);
            }
        }

        $call = $project->calls()->create([
            'initiated_by' => $user->id,
            'type' => $fields['type'],
            'scope' => $fields['scope'],
            'target_user_id' => $targetId,
            'status' => $fields['scope'] === 'group' ? 'active' : 'ringing',
            'started_at' => $fields['scope'] === 'group' ? now() : null,
        ]);

        $call->participants()->create([
            'user_id' => $user->id,
            'status' => 'joined',
            'joined_at' => now(),
        ]);

        if ($targetId) {
            $call->participants()->create([
                'user_id' => $targetId,
                'status' => 'invited',
            ]);
        }

        return response()->json($this->loadCall($call), 201);
    }

    /**
     * GET /api/calls/{call}
     */
    public function show(Request $request, CallSession $call): JsonResponse
    {
        if ($response = $this->authorizeCall($request, $call)) {
            return $response;
        }

        return response()->json($this->loadCall($call), 200);
    }

    /**
     * POST /api/calls/{call}/join
     */
    public function join(Request $request, CallSession $call): JsonResponse
    {
        if ($response = $this->authorizeCall($request, $call)) {
            return $response;
        }

        if ($call->status === 'ended') {
            return response()->json(['message' => 'This call has already ended.'], 422);
        }

        $user = $request->user();

        $participant = $call->participants()->firstOrNew(['user_id' => $user->id]);
        $participant->status = 'joined';
        $participant->joined_at = $participant->joined_at ?? now();
        $participant->left_at = null;
        $participant->save();

        if ($call->status === 'ringing') {
            $call->update(['status' => 'active', 'started_at' => now()]);
        }

        return response()->json($this->loadCall($call), 200);
    }

    /**
     * POST /api/calls/{call}/decline
     */
    public function decline(Request $request, CallSession $call): JsonResponse
    {
        if ($response = $this->authorizeCall($request, $call)) {
            return $response;
        }

        $user = $request->user();

        $call->participants()
            ->where('user_id', $user->id)
            ->update(['status' => 'declined', 'left_at' => now()]);

        if ($call->scope === 'direct') {
            $call->update(['status' => 'ended', 'ended_at' => now()]);
        }

        return response()->json(['message' => 'Call declined.'], 200);
    }

    /**
     * POST /api/calls/{call}/leave
     */
    public function leave(Request $request, CallSession $call): JsonResponse
    {
        if ($response = $this->authorizeCall($request, $call)) {
            return $response;
        }

        $user = $request->user();

        $call->participants()
            ->where('user_id', $user->id)
            ->update(['status' => 'left', 'left_at' => now()]);

        if ($call->scope === 'direct') {
            $call->update(['status' => 'ended', 'ended_at' => now()]);
        } elseif ($call->participants()->where('status', 'joined')->doesntExist()) {
            $call->update(['status' => 'ended', 'ended_at' => now()]);
        }

        return response()->json($this->loadCall($call), 200);
    }

    /**
     * POST /api/calls/{call}/end
     */
    public function end(Request $request, CallSession $call): JsonResponse
    {
        if ($response = $this->authorizeCall($request, $call)) {
            return $response;
        }

        $call->update(['status' => 'ended', 'ended_at' => now()]);
        $call->participants()
            ->whereIn('status', ['invited', 'joined'])
            ->update(['status' => 'left', 'left_at' => now()]);

        return response()->json($this->loadCall($call), 200);
    }

    /**
     * POST /api/calls/{call}/signals
     */
    public function sendSignal(Request $request, CallSession $call): JsonResponse
    {
        if ($response = $this->authorizeParticipant($request, $call)) {
            return $response;
        }

        if ($call->status === 'ended') {
            return response()->json(['message' => 'This call has already ended.'], 422);
        }

        $fields = $request->validate([
            'to_user_id' => 'required|integer',
            'type' => 'required|in:offer,answer,ice',
            'payload' => 'required|array',
        ]);

        $toUserId = (int) $fields['to_user_id'];

        $isParticipant = $call->participants()
            ->where('user_id', $toUserId)
            ->exists();

        if (! $isParticipant || $toUserId === $request->user()->id) {
            return response()->json(['message' => 'Invalid signal target.'], 422);
        }

        $signal = $call->signals()->create([
            'from_user_id' => $request->user()->id,
            'to_user_id' => $toUserId,
            'type' => $fields['type'],
            'payload' => $fields['payload'],
        ]);

        return response()->json($signal, 201);
    }

    /**
     * GET /api/calls/{call}/signals
     *
     * Returns (and consumes) the WebRTC signals waiting for the current user.
     */
    public function fetchSignals(Request $request, CallSession $call): JsonResponse
    {
        if ($response = $this->authorizeParticipant($request, $call)) {
            return $response;
        }

        $signals = $call->signals()
            ->where('to_user_id', $request->user()->id)
            ->orderBy('id')
            ->limit(100)
            ->get();

        $ids = $signals->pluck('id');

        if ($ids->isNotEmpty()) {
            $call->signals()->whereIn('id', $ids)->delete();
        }

        return response()->json($signals, 200);
    }

    private function authorizeCall(Request $request, CallSession $call): ?JsonResponse
    {
        $user = $request->user();
        $call->loadMissing('project');

        if (! $call->project->isAccessibleBy($user)) {
            return response()->json(['message' => 'You do not have access to this project.'], 403);
        }

        if ($call->scope === 'direct' && ! in_array($user->id, [$call->initiated_by, $call->target_user_id], true)) {
            return response()->json(['message' => 'This is a private call.'], 403);
        }

        return null;
    }

    private function authorizeParticipant(Request $request, CallSession $call): ?JsonResponse
    {
        if ($response = $this->authorizeCall($request, $call)) {
            return $response;
        }

        $isJoined = $call->participants()
            ->where('user_id', $request->user()->id)
            ->where('status', 'joined')
            ->exists();

        if (! $isJoined) {
            return response()->json(['message' => 'Join the call before exchanging signals.'], 403);
        }

        return null;
    }

    /**
     * @return array<int, string>
     */
    private function relations(): array
    {
        return [
            'project:id,name',
            'initiator:id,name,email',
            'target:id,name,email',
            'participants.user:id,name,email',
        ];
    }

    private function loadCall(CallSession $call): CallSession
    {
        return $call->load($this->relations());
    }

    private function expireStaleRings(): void
    {
        CallSession::query()
            ->where('scope', 'direct')
            ->where('status', 'ringing')
            ->where('created_at', '<', now()->subSeconds(60))
            ->update(['status' => 'ended', 'ended_at' => now()]);
    }
}
