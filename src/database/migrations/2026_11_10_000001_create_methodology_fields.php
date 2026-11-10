<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('projects', function (Blueprint $table) {
            $table->enum('methodology', ['kanban', 'scrum', 'waterfall', 'simple'])->nullable()->after('status');
        });

        Schema::table('tasks', function (Blueprint $table) {
            $table->unsignedTinyInteger('story_points')->nullable()->after('priority');
            $table->unsignedBigInteger('depends_on')->nullable()->after('story_points');
            $table->unsignedBigInteger('sprint_id')->nullable()->after('depends_on');
        });

        Schema::create('sprints', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained()->cascadeOnDelete();
            $table->string('name');
            $table->timestamp('starts_at')->nullable();
            $table->timestamp('ends_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();
        });

        Schema::table('tasks', function (Blueprint $table) {
            $table->foreign('sprint_id')->references('id')->on('sprints')->nullOnDelete();
            $table->foreign('depends_on')->references('id')->on('tasks')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('tasks', function (Blueprint $table) {
            $table->dropForeign(['sprint_id']);
            $table->dropForeign(['depends_on']);
            $table->dropColumn(['story_points', 'depends_on', 'sprint_id']);
        });

        Schema::dropIfExists('sprints');

        Schema::table('projects', function (Blueprint $table) {
            $table->dropColumn('methodology');
        });
    }
};
