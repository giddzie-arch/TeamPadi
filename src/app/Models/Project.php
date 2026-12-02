<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Collection;

class Project extends Model
{
    use HasFactory;

    protected $fillable = [
        'organization_id',
        'user_id',
        'name',
        'description',
        'status',
        'methodology',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function tasks(): HasMany
    {
        return $this->hasMany(Task::class);
    }

    public function sprints(): HasMany
    {
        return $this->hasMany(Sprint::class)->latest();
    }

    public function messages(): HasMany
    {
        return $this->hasMany(ProjectMessage::class)->latest();
    }

    public function assistantMessages(): HasMany
    {
        return $this->hasMany(AssistantMessage::class)->latest();
    }

    public function calls(): HasMany
    {
        return $this->hasMany(CallSession::class)->latest();
    }

    /**
     * Everyone who can take part in this project's chat and calls.
     *
     * @return Collection<int, int>
     */
    public function memberIds(): Collection
    {
        $ids = $this->organization
            ? $this->organization->users()->pluck('users.id')
            : collect();

        return $ids->push($this->user_id)->unique()->values();
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }

    /**
     * Projects the user may see in their workspace.
     *
     * Owners/admins see their whole organization. Members see projects they
     * own, have tasks on, or were @mentioned in.
     */
    public function scopeVisibleTo(Builder $query, User $user): Builder
    {
        $orgIds = $user->organizations()->pluck('organizations.id');
        $orgRole = $orgIds->isNotEmpty()
            ? $user->organizations()->whereIn('organizations.id', $orgIds)->first()?->pivot->role
            : null;

        return $query->where(function (Builder $query) use ($user, $orgIds, $orgRole) {
            $query->where('user_id', $user->id);

            if ($orgIds->isNotEmpty()) {
                if ($orgRole === 'member') {
                    $query->orWhereHas('tasks', fn ($t) => $t->where('assigned_to', $user->id))
                        ->orWhereHas('messages', fn ($m) => $m->whereJsonContains('mentioned_user_ids', $user->id));
                } else {
                    $query->orWhereIn('organization_id', $orgIds);
                }
            }
        });
    }

    /**
     * A project is visible to its creator and to every member of its organization.
     */
    public function isAccessibleBy(User $user): bool
    {
        if ($this->user_id === $user->id) {
            return true;
        }

        if (! $this->organization_id) {
            return false;
        }

        return $this->organization()
            ->whereHas('users', fn ($query) => $query->where('users.id', $user->id))
            ->exists();
    }
}
