<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ActivityLogController extends Controller
{
    /**
     * GET /api/activity-logs
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user()->load('organizations');
        $organization = $user->organizations->first();

        if (! $organization) {
            return response()->json(['data' => []]);
        }

        if (($organization->pivot->role ?? 'member') !== 'owner') {
            return response()->json(['message' => 'Only the owner can view the activity log.'], 403);
        }

        $search = trim((string) $request->query('search', ''));

        $logs = ActivityLog::query()
            ->where('organization_id', $organization->id)
            ->with('user:id,name,email')
            ->when($search !== '', function ($query) use ($search) {
                $query->where(function ($query) use ($search) {
                    $query->where('description', 'like', "%{$search}%")
                        ->orWhere('action', 'like', "%{$search}%")
                        ->orWhere('path', 'like', "%{$search}%");
                });
            })
            ->latest()
            ->paginate(50);

        return response()->json($logs);
    }
}
