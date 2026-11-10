<?php

namespace App\Notifications;

use App\Models\Task;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class TaskReassignedNotification extends Notification
{
    use Queueable;

    /**
     * Create a new notification instance.
     */
    public function __construct(
        public Task $task,
        public string $reason,
        public string $newAssigneeName,
        public string $reassignedBy,
    ) {
    }

    /**
     * Get the notification's delivery channels.
     *
     * @return array<int, string>
     */
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    /**
     * Get the mail representation of the notification.
     */
    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject("Task reassigned away from you: {$this->task->title}")
            ->greeting("Hello {$notifiable->name},")
            ->line("A task previously assigned to you has been reassigned to {$this->newAssigneeName} by {$this->reassignedBy}.")
            ->line("**Task:** {$this->task->title}")
            ->line("**Project:** {$this->task->project->name}")
            ->line("**Reason for reassignment:** {$this->reason}")
            ->line('If you believe this was a mistake, please contact your team owner.');
    }

    /**
     * Get the array representation of the notification.
     *
     * @return array<string, mixed>
     */
    public function toArray(object $notifiable): array
    {
        return [
            'task_id'      => $this->task->id,
            'title'        => $this->task->title,
            'reason'       => $this->reason,
            'new_assignee' => $this->newAssigneeName,
        ];
    }
}
