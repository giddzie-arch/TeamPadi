<?php

namespace App\Services;

use App\Models\Project;
use App\Models\Task;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;

class MePaddiService
{
    private const METHODOLOGY_LABELS = [
        'kanban' => 'Kanban',
        'scrum' => 'Scrum',
        'waterfall' => 'Waterfall',
        'simple' => 'Simple checklist',
    ];

    /**
     * Build a contextual answer about the project for the MePaddi assistant.
     *
     * @return array{reply: string, recommendations: array<int, string>}
     */
    public function respond(Project $project, User $user, string $message): array
    {
        $project->load([
            'tasks.assignee:id,name',
            'sprints',
        ]);

        /** @var Collection<int, Task> $tasks */
        $tasks = $project->tasks;
        $today = now()->startOfDay();
        $methodology = $project->methodology ?? 'kanban';
        $methodologyLabel = self::METHODOLOGY_LABELS[$methodology] ?? ucfirst($methodology);
        $isSprint = $methodology === 'scrum';

        $total = $tasks->count();
        $done = $tasks->where('status', 'done')->count();
        $inProgress = $tasks->where('status', 'in_progress')->count();
        $todo = $tasks->where('status', 'todo')->count();
        $pct = $total > 0 ? (int) round(($done / $total) * 100) : 0;

        $overdue = $tasks->filter(
            fn (Task $task) => $task->status !== 'done'
                && $task->due_date !== null
                && $task->due_date->lt($today)
        );

        $unassigned = $tasks->filter(
            fn (Task $task) => $task->status !== 'done' && $task->assigned_to === null
        );

        $blocked = $tasks->filter(function (Task $task) use ($tasks) {
            if ($task->status === 'done' || $task->depends_on === null) {
                return false;
            }

            $prerequisite = $tasks->firstWhere('id', $task->depends_on);

            return $prerequisite !== null && $prerequisite->status !== 'done';
        });

        $highPriority = $tasks->filter(
            fn (Task $task) => $task->status !== 'done' && $task->priority === 'high'
        );

        $activeSprint = $project->sprints->firstWhere('completed_at', null);

        $recommendations = $this->buildRecommendations(
            $tasks,
            $overdue,
            $unassigned,
            $blocked,
            $highPriority,
            $inProgress,
            $isSprint,
            $activeSprint,
            $methodologyLabel,
            $total,
            $done,
        );

        $intent = $this->detectIntent($message);
        $lines = [];

        switch ($intent) {
            case 'greeting':
                $lines[] = "Hi {$user->name}, I'm MePaddi — your project assistant for {$project->name}.";
                $lines[] = 'Ask me about progress, overdue work, blockers, owners, or what to do next.';
                $lines[] = $this->summaryLine($done, $total, $inProgress, $todo, $overdue->count(), $pct);
                break;

            case 'overdue':
                if ($overdue->isEmpty()) {
                    $lines[] = "Good news — nothing is overdue on {$project->name} right now.";
                } else {
                    $lines[] = "{$overdue->count()} task(s) are overdue on {$project->name}:";
                    $overdue->sortBy('due_date')->take(5)->each(
                        fn (Task $task) => $lines[] = $this->overdueLine($task, $today)
                    );
                }
                break;

            case 'blocked':
                if ($blocked->isEmpty()) {
                    $lines[] = 'No tasks are currently blocked by an unfinished prerequisite.';
                } else {
                    $lines[] = 'These tasks are waiting on another task to finish:';
                    $blocked->take(5)->each(
                        fn (Task $task) => $lines[] = '• '.$task->title
                            .($task->prerequisite ? ' — waiting on "'.$task->prerequisite->title.'"' : '')
                    );
                }
                break;

            case 'owners':
                if ($unassigned->isEmpty()) {
                    $lines[] = 'Every open task has an owner assigned. Nice and accountable.';
                } else {
                    $lines[] = "{$unassigned->count()} open task(s) still need an owner:";
                    $unassigned->take(5)->each(
                        fn (Task $task) => $lines[] = '• '.$task->title
                            .' ('.ucfirst($task->priority).' priority)'
                    );
                }
                break;

            case 'sprint':
                if (! $isSprint) {
                    $lines[] = "{$project->name} uses {$methodologyLabel}, not sprints, so work flows continuously instead of in fixed iterations.";
                    $lines[] = 'Keep the board current and clear overdue items before pulling new work.';
                } elseif ($activeSprint) {
                    $sprintTasks = $tasks->where('sprint_id', $activeSprint->id);
                    $sprintDone = $sprintTasks->where('status', 'done')->count();
                    $lines[] = "Active sprint: {$activeSprint->name}.";
                    $lines[] = $sprintDone.'/'.$sprintTasks->count().' committed stories are complete.';
                    if ($activeSprint->ends_at) {
                        $lines[] = 'Sprint ends '.$activeSprint->ends_at->format('d M Y').'.';
                    }
                } else {
                    $lines[] = 'No sprint is currently running.';
                    $lines[] = 'Start one, then pull the highest-value backlog items into it.';
                }
                break;

            case 'recommend':
                $lines[] = "Here is how I'd move {$project->name} forward:";
                foreach (array_slice($recommendations, 0, 4) as $index => $recommendation) {
                    $lines[] = ($index + 1).'. '.$recommendation;
                }
                break;

            case 'summary':
            default:
                $lines[] = "Here is where {$project->name} stands:";
                $lines[] = $this->summaryLine($done, $total, $inProgress, $todo, $overdue->count(), $pct);
                if ($highPriority->isNotEmpty()) {
                    $lines[] = "{$highPriority->count()} high-priority task(s) are still open.";
                }
                if (! empty($recommendations)) {
                    $lines[] = 'Next best step: '.$recommendations[0];
                }
                break;
        }

        if ($intent !== 'recommend' && ! empty($recommendations)) {
            $lines[] = '';
            $lines[] = 'Recommended focus:';
            foreach (array_slice($recommendations, 0, 3) as $recommendation) {
                $lines[] = '• '.$recommendation;
            }
        }

        return [
            'reply' => implode("\n", $lines),
            'recommendations' => array_values($recommendations),
        ];
    }

    private function detectIntent(string $message): string
    {
        $text = Str::lower($message);

        if (preg_match('/\b(hi|hello|hey|hiya|greetings|good (morning|afternoon|evening))\b/', $text)) {
            return 'greeting';
        }

        if (preg_match('/\b(overdue|late|behind|past due|deadline|expired)\b/', $text)) {
            return 'overdue';
        }

        if (preg_match('/\b(blocked|blocker|blocking|depend|dependency|prerequisite|stuck|waiting)\b/', $text)) {
            return 'blocked';
        }

        if (preg_match('/\b(who|owner|assign|assignee|unassigned|responsible)\b/', $text)) {
            return 'owners';
        }

        if (preg_match('/\b(sprint|scrum|iteration|backlog)\b/', $text)) {
            return 'sprint';
        }

        if (preg_match('/\b(next|recommend|suggest|should|focus|finish|complete|how do|what can|priority)\b/', $text)) {
            return 'recommend';
        }

        if (preg_match('/\b(status|progress|summary|overview|how is|how are|doing|update)\b/', $text)) {
            return 'summary';
        }

        return 'summary';
    }

    private function summaryLine(int $done, int $total, int $inProgress, int $todo, int $overdue, int $pct): string
    {
        if ($total === 0) {
            return 'There are no tasks yet, so the project has no measurable progress.';
        }

        $line = "{$done}/{$total} tasks complete ({$pct}%) — {$inProgress} in progress, {$todo} to do";

        if ($overdue > 0) {
            $line .= ", {$overdue} overdue.";
        } else {
            $line .= ', nothing overdue.';
        }

        return $line;
    }

    private function overdueLine(Task $task, $today): string
    {
        $days = (int) abs($task->due_date->startOfDay()->diffInDays($today));
        $owner = $task->assignee?->name ?? 'unassigned';

        return "• {$task->title} — {$days} day(s) overdue (owner: {$owner}, due {$task->due_date->format('d M')})";
    }

    /**
     * @return array<int, string>
     */
    private function buildRecommendations(
        Collection $tasks,
        Collection $overdue,
        Collection $unassigned,
        Collection $blocked,
        Collection $highPriority,
        int $inProgress,
        bool $isSprint,
        ?object $activeSprint,
        string $methodologyLabel,
        int $total,
        int $done,
    ): array {
        $recommendations = [];

        if ($total === 0) {
            $recommendations[] = 'Add the first tasks with owners and due dates so progress becomes visible.';
        }

        if ($overdue->isNotEmpty()) {
            $titles = $overdue->sortBy('due_date')->take(3)->pluck('title')->implode(', ');
            $recommendations[] = "Clear the {$overdue->count()} overdue task(s) first: {$titles}.";
        }

        if ($blocked->isNotEmpty()) {
            $recommendations[] = 'Unblock dependent work by finishing the prerequisite tasks behind: '
                .$blocked->take(3)->pluck('title')->implode(', ').'.';
        }

        if ($unassigned->isNotEmpty()) {
            $recommendations[] = "Assign an owner to {$unassigned->count()} open task(s) so nothing sits ownerless.";
        }

        if ($highPriority->isNotEmpty() && $overdue->isEmpty()) {
            $recommendations[] = 'Protect time for high-priority work: '
                .$highPriority->take(3)->pluck('title')->implode(', ').'.';
        }

        if ($inProgress > 3) {
            $recommendations[] = "Limit work in progress — {$inProgress} tasks are active at once; finish some before starting more.";
        }

        if ($isSprint) {
            if ($activeSprint === null) {
                $recommendations[] = 'No sprint is running yet. Start a sprint and pull the most valuable backlog items into it.';
            } else {
                $recommendations[] = 'Keep the sprint scope stable and defer new requests to the backlog until the review.';
            }
        } else {
            $recommendations[] = "This project uses {$methodologyLabel} rather than sprints — keep due dates current and finish the oldest overdue item before pulling new work.";
        }

        if ($total > 0 && $done === $total) {
            $recommendations[] = 'Everything is complete — close the project out and capture what worked for next time.';
        }

        if (empty($recommendations)) {
            $recommendations[] = 'Keep the board current and review due dates so the project keeps moving.';
        }

        return $recommendations;
    }
}
