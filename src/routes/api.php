<?php

use App\Http\Controllers\Api\ActivityLogController;
use App\Http\Controllers\Api\AssistantController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CallController;
use App\Http\Controllers\Api\InvitationController;
use App\Http\Controllers\Api\MessageController;
use App\Http\Controllers\Api\ProjectController;
use App\Http\Controllers\Api\ReminderController;
use App\Http\Controllers\Api\SprintController;
use App\Http\Controllers\Api\TaskController;
use App\Http\Middleware\LogActivity;
use App\Http\Middleware\UpdateLastSeen;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

// Public routes
Route::post('/register', [AuthController::class, 'register']);
Route::post('/login', [AuthController::class, 'login']);
Route::get('/organization/invitations/{token}', [InvitationController::class, 'preview']);
Route::post('/organization/invitations/accept', [InvitationController::class, 'accept'])
    ->middleware(['auth:sanctum', UpdateLastSeen::class, LogActivity::class]);

// Authenticated Sanctum routes
Route::middleware(['auth:sanctum', UpdateLastSeen::class, LogActivity::class])->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);

    Route::get('/user/profile', function (Request $request) {
        return response()->json($request->user()->load('organizations'));
    });

    Route::apiResource('projects', ProjectController::class);

    // Task endpoints
    Route::get('/projects/{project}/tasks', [TaskController::class, 'index']);
    Route::post('/projects/{project}/tasks', [TaskController::class, 'store']);
    Route::patch('/tasks/{task}', [TaskController::class, 'update']);
    Route::post('/tasks/{task}/reassign', [TaskController::class, 'reassign']);
    Route::delete('/tasks/{task}', [TaskController::class, 'destroy']);

    // Sprints (Scrum)
    Route::get('/projects/{project}/sprints', [SprintController::class, 'index']);
    Route::post('/projects/{project}/sprints', [SprintController::class, 'store']);
    Route::post('/sprints/{sprint}/complete', [SprintController::class, 'complete']);

    // Overdue reminders for the task owner
    Route::get('/reminders/overdue', [ReminderController::class, 'overdue']);

    // In-app project chat between members
    Route::get('/messages/latest', [MessageController::class, 'latest']);
    Route::get('/projects/{project}/messages', [MessageController::class, 'index']);
    Route::post('/projects/{project}/messages', [MessageController::class, 'store']);

    // MePaddi project assistant
    Route::get('/projects/{project}/assistant/messages', [AssistantController::class, 'index']);
    Route::post('/projects/{project}/assistant/messages', [AssistantController::class, 'store']);
    Route::delete('/projects/{project}/assistant/messages', [AssistantController::class, 'destroy']);

    // Audio / video calls (WebRTC signaling over HTTP polling)
    Route::get('/calls/active', [CallController::class, 'active']);
    Route::post('/projects/{project}/calls', [CallController::class, 'store']);
    Route::get('/calls/{call}', [CallController::class, 'show']);
    Route::post('/calls/{call}/join', [CallController::class, 'join']);
    Route::post('/calls/{call}/decline', [CallController::class, 'decline']);
    Route::post('/calls/{call}/leave', [CallController::class, 'leave']);
    Route::post('/calls/{call}/end', [CallController::class, 'end']);
    Route::post('/calls/{call}/signals', [CallController::class, 'sendSignal']);
    Route::get('/calls/{call}/signals', [CallController::class, 'fetchSignals']);

    // Team & Invitations
    Route::get('/organization/members', [InvitationController::class, 'members']);
    Route::post('/organization/invitations', [InvitationController::class, 'invite']);
    Route::patch('/organization/members/{member}/role', [InvitationController::class, 'updateMemberRole']);
    Route::patch('/organization/members/{member}/name', [InvitationController::class, 'updateMemberName']);
    Route::patch('/organization', [InvitationController::class, 'updateOrganization']);

    // Owner-only audit trail
    Route::get('/activity-logs', [ActivityLogController::class, 'index']);
});
