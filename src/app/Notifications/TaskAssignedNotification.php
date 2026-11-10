<?php

namespace App\Notifications;

use App\Models\Task;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class TaskAssignedNotification extends Notification
{
    use Queueable;

    /**
     * Create a new notification instance.
     */
    public function __construct(
        public Task $task,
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
            ->subject("New task assignment: {$this->task->title}")
            ->greeting("Hello {$notifiable->name},")
            ->line("{$this->reassignedBy} has assigned a task to you.")
            ->line("**Task:** {$this->task->title}")
            ->line("**Project:** {$this->task->project->name}")
            ->line('**Priority:** ' . ucfirst($this->task->priority))
            ->line($this->task->due_date
                ? '**Due date:** ' . $this->task->due_date->format('d M Y')
                : '**Due date:** Not set')
            ->action('View task', 'http://localhost:5173/');
    }

    /**
     * Get the array representation of the notification.
     *
     * @return array<string, mixed>
     */
    public function toArray(object $notifiable): array
    {
        return [
            'task_id' => $this->task->id,
            'title'   => $this->task->title,
        ];
    }
}
