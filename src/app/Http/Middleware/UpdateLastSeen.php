<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class UpdateLastSeen
{
    /**
     * Keep a lightweight presence timestamp for authenticated users.
     */
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user && (! $user->last_seen_at || $user->last_seen_at->lt(now()->subSeconds(20)))) {
            $user->newQuery()
                ->whereKey($user->getKey())
                ->update(['last_seen_at' => now()]);
        }

        return $next($request);
    }
}
