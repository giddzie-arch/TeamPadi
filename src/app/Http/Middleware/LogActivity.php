<?php

namespace App\Http\Middleware;

use App\Models\ActivityLog;
use App\Models\Project;
use Closure;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class LogActivity
{
    private const MUTATING_METHODS = ['POST', 'PUT', 'PATCH', 'DELETE'];

    /**
     * Record successful write operations for the organization activity feed.
     */
    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);

        try {
            $this->record($request, $response);
        } catch (\Throwable $exception) {
            report($exception);
        }

        return $response;
    }

    private function record(Request $request, Response $response): void
    {
        if (! in_array($request->method(), self::MUTATING_METHODS, true)) {
            return;
        }

        if ($response->getStatusCode() >= 400 || $request->user() === null) {
            return;
        }

        // Signalling happens many times per call; it would flood the feed.
        if ($request->is('api/calls/*/signals') || $request->is('api/activity-logs*')) {
            return;
        }

        $user = $request->user();
        $route = $request->route();
        $actionName = $route?->getActionName() ?? '';
        $key = $this->actionKey($actionName);
        [$action, $description] = $this->describe($key, $request);

        $subject = $this->subject($route?->parameters() ?? []);
        $organizationId = $user->organizations()->value('organizations.id');

        if ($subject instanceof Project && $subject->organization_id) {
            $organizationId = $subject->organization_id;
        }

        $meta = collect($request->all())
            ->except(['password', 'password_confirmation', 'token', 'body', '_token'])
            ->all();

        ActivityLog::create([
            'organization_id' => $organizationId,
            'user_id' => $user->id,
            'action' => $action,
            'description' => $description,
            'subject_type' => $subject ? $subject::class : null,
            'subject_id' => $subject?->getKey(),
            'method' => $request->method(),
            'path' => '/'.$request->path(),
            'ip_address' => $request->ip(),
            'meta' => $meta !== [] ? $meta : null,
        ]);
    }

    private function actionKey(string $actionName): string
    {
        $controller = class_basename($actionName);

        return str_contains($controller, '@') ? $controller : $controller.'@unknown';
    }

    /**
     * @return array{0: string, 1: string}
     */
    private function describe(string $key, Request $request): array
    {
        $known = [
            'ProjectController@store' => ['project.created', 'Created a project'],
            'ProjectController@update' => ['project.updated', 'Updated a project'],
            'ProjectController@destroy' => ['project.deleted', 'Deleted a project'],
            'TaskController@store' => ['task.created', 'Created a task'],
            'TaskController@update' => ['task.updated', 'Updated a task'],
            'TaskController@reassign' => ['task.reassigned', 'Reassigned a task'],
            'TaskController@destroy' => ['task.deleted', 'Deleted a task'],
            'SprintController@store' => ['sprint.created', 'Created a sprint'],
            'SprintController@complete' => ['sprint.completed', 'Completed a sprint'],
            'MessageController@store' => ['message.sent', 'Sent a project message'],
            'AssistantController@store' => ['assistant.asked', 'Asked MePaddi a question'],
            'AssistantController@destroy' => ['assistant.cleared', 'Cleared the MePaddi conversation'],
            'CallController@store' => ['call.started', 'Started a call'],
            'CallController@join' => ['call.joined', 'Joined a call'],
            'CallController@decline' => ['call.declined', 'Declined a call'],
            'CallController@leave' => ['call.left', 'Left a call'],
            'CallController@end' => ['call.ended', 'Ended a call'],
            'InvitationController@invite' => ['member.invited', 'Invited a teammate'],
            'InvitationController@accept' => ['invitation.accepted', 'Accepted a team invitation'],
            'InvitationController@updateMemberRole' => ['member.role_updated', 'Updated a team role'],
            'InvitationController@updateMemberName' => ['member.name_updated', 'Updated a teammate name'],
            'InvitationController@updateOrganization' => ['organization.updated', 'Updated the team settings'],
            'AuthController@logout' => ['auth.logout', 'Logged out'],
        ];

        return $known[$key] ?? [
            strtolower($request->method()).'.'.str_replace('/', '.', trim($request->path(), '/')),
            $request->method().' '.$request->path(),
        ];
    }

    /**
     * @param  array<string, mixed>  $parameters
     */
    private function subject(array $parameters): ?Model
    {
        foreach (array_reverse($parameters) as $parameter) {
            if ($parameter instanceof Model) {
                return $parameter;
            }
        }

        return null;
    }
}
