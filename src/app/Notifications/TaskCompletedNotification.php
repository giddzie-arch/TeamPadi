<?php

namespace App\Notifications;

use App\Models\Task;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class TaskCompletedNotification extends Notification
{
    use Queueable;

    /**
     * Create a new notification instance.
     */
    public function __construct(
        public Task $task,
        public string $completedBy,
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
            ->subject("Task completed: {$this->task->title}")
            ->greeting("Hello {$notifiable->name},")
            ->line("Great news! {$this->completedBy} just completed a task.")
            ->line("**Task:** {$this->task->title}")
            ->line("**Project:** {$this->task->project->name}")
            ->line('Keep it up — the team is getting closer to its milestones!');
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
            'completed_by' => $this->completedBy,
        ];
    }
}
