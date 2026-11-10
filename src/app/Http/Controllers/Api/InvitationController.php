<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Invitation;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use App\Mail\OrganizationInvitationMail;
use Illuminate\Support\Facades\Mail;

class InvitationController extends Controller
{
    public function members(Request $request)
    {
        $user = $request->user()->load('organizations');
        $org = $user->organizations->first();

        if (!$org) {
            return response()->json([], 200);
        }

        $members = $org->users()
            ->select('users.id', 'users.name', 'users.email', 'organization_user.role')
            ->get();

        return response()->json($members, 200);
    }

    // PATCH /api/organization/members/{member}/role - Owner updates a member's team role
    public function updateMemberRole(Request $request, User $member)
    {
        $fields = $request->validate([
            'role' => 'required|in:admin,member',
        ]);

        $user = $request->user()->load('organizations');
        $org = $user->organizations->first();

        if (!$org) {
            return response()->json(['message' => 'No active organization.'], 422);
        }

        $callerRole = $org->pivot->role ?? 'member';
        if ($callerRole !== 'owner') {
            return response()->json(['message' => 'Unauthorized. Only the owner can change team roles.'], 403);
        }

        $memberPivot = $member->organizations()->where('organizations.id', $org->id)->first()?->pivot;
        if (!$memberPivot) {
            return response()->json(['message' => 'The selected user is not a member of this organization.'], 422);
        }

        if (in_array($memberPivot->role, ['owner'])) {
            return response()->json(['message' => 'The owner role cannot be changed.'], 422);
        }

        $org->users()->updateExistingPivot($member->id, ['role' => $fields['role']]);

        return response()->json([
            'message' => "Role updated successfully.",
            'member'  => ['id' => $member->id, 'name' => $member->name, 'email' => $member->email, 'role' => $fields['role']],
        ], 200);
    }

    // PATCH /api/organization - Owner/admin renames the organization/team
    public function updateOrganization(Request $request)
    {
        $fields = $request->validate([
            'name' => 'required|string|min:2|max:255',
        ]);

        $user = $request->user()->load('organizations');
        $org = $user->organizations->first();

        if (!$org) {
            return response()->json(['message' => 'No active organization.'], 422);
        }

        $callerRole = $org->pivot->role ?? 'member';
        if (!in_array($callerRole, ['owner', 'admin'])) {
            return response()->json(['message' => 'Unauthorized. Only the owner or admins can rename the team.'], 403);
        }

        $org->update(['name' => $fields['name']]);

        return response()->json([
            'message'      => 'Team renamed successfully.',
            'organization' => $org,
        ], 200);
    }

    // PATCH /api/organization/members/{member}/name - Owner/admin renames a team member
    public function updateMemberName(Request $request, User $member)
    {
        $fields = $request->validate([
            'name' => 'required|string|min:2|max:255',
        ]);

        $user = $request->user()->load('organizations');
        $org = $user->organizations->first();

        if (!$org) {
            return response()->json(['message' => 'No active organization.'], 422);
        }

        $callerRole = $org->pivot->role ?? 'member';
        if (!in_array($callerRole, ['owner', 'admin'])) {
            return response()->json(['message' => 'Unauthorized. Only the owner or admins can edit member names.'], 403);
        }

        if (!$org->users()->where('users.id', $member->id)->exists()) {
            return response()->json(['message' => 'The selected user is not a member of this organization.'], 422);
        }

        $member->update(['name' => $fields['name']]);

        return response()->json([
            'message' => 'Member name updated successfully.',
            'member'  => ['id' => $member->id, 'name' => $member->name, 'email' => $member->email],
        ], 200);
    }

    // GET /api/organization/invitations/{token} - Public: invitation preview for the accept page
    public function preview(string $token)
    {
        $invitation = Invitation::with('organization')->where('token', $token)->first();

        if (!$invitation) {
            return response()->json(['message' => 'Invalid or expired invitation.'], 404);
        }

        return response()->json([
            'email'            => $invitation->email,
            'role'             => $invitation->role,
            'organization_name'=> $invitation->organization->name,
            'registered'       => User::where('email', $invitation->email)->exists(),
        ], 200);
    }

    // POST /api/organization/invitations/accept - Authenticated user accepts an invitation
    public function accept(Request $request)
    {
        $fields = $request->validate([
            'token' => 'required|string',
        ]);

        $invitation = Invitation::where('token', $fields['token'])->first();

        if (!$invitation) {
            return response()->json(['message' => 'Invalid or expired invitation.'], 404);
        }

        $user = $request->user();

        if (strcasecmp($user->email, $invitation->email) !== 0) {
            return response()->json([
                'message' => 'This invitation was sent to another email address.',
            ], 403);
        }

        $org = $invitation->organization;

        $org->users()->syncWithoutDetaching([$user->id => ['role' => $invitation->role]]);
        $invitation->update(['accepted_at' => now()]);

        return response()->json([
            'message'          => "Welcome to {$org->name}!",
            'organization'     => $org,
            'organization_role'=> $invitation->role,
        ], 200);
    }

    public function invite(Request $request)
    {
        $fields = $request->validate([
            'email' => 'required|email',
            'role'  => 'nullable|in:admin,member',
        ]);

        $user = $request->user()->load('organizations');
        $org = $user->organizations->first();

        if (!$org) {
            return response()->json(['message' => 'No active organization.'], 422);
        }

        $callerRole = $org->pivot->role ?? 'member';
        if (!in_array($callerRole, ['owner', 'admin'])) {
            return response()->json(['message' => 'Unauthorized. Only admins can invite members.'], 403);
        }

        if ($org->users()->where('email', $fields['email'])->exists()) {
            return response()->json(['message' => 'User is already a member of this organization.'], 422);
        }

$token = Str::random(40);

        $invitation = Invitation::updateOrCreate(
            ['organization_id' => $org->id, 'email' => $fields['email']],
            ['role' => $fields['role'] ?? 'member', 'token' => $token, 'accepted_at' => null]
        );

        // If the user already has an account, attach them immediately
        $existingUser = User::where('email', $fields['email'])->first();
        if ($existingUser) {
            $org->users()->syncWithoutDetaching([$existingUser->id => ['role' => $invitation->role]]);
            $invitation->update(['accepted_at' => now()]);
            return response()->json(['message' => "User {$existingUser->name} added to team directly."], 201);
        }

        // Send the invitation email
        Mail::to($fields['email'])->send(new OrganizationInvitationMail($invitation, $org));

        return response()->json([
            'message' => 'Invitation sent successfully.',
            'invitation_token' => $token,
        ], 201);
    }
}