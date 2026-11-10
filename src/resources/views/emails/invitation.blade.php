<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>Organization Invitation</title>
</head>
<body style="font-family: Arial, sans-serif; background-color: #f9fafb; padding: 30px; margin: 0;">
    <div style="max-width: 560px; background-color: #ffffff; padding: 24px; border-radius: 8px; border: 1px solid #e5e7eb; margin: 0 auto;">
        <h2 style="color: #111827; margin-top: 0;">You're invited!</h2>
        <p style="color: #4b5563; font-size: 15px; line-height: 1.5;">
            You have been invited to join <strong>{{ $organization->name }}</strong> as a <strong>{{ ucfirst($invitation->role) }}</strong> on our project management platform.
        </p>
        <div style="margin: 30px 0; text-align: center;">
            <a href="http://localhost:5173/accept-invite?token={{ $invitation->token }}" 
               style="background-color: #2563eb; color: #ffffff; padding: 12px 24px; border-radius: 6px; text-decoration: none; font-weight: bold; font-size: 14px; display: inline-block;">
                Accept Invitation
            </a>
        </div>
        <p style="color: #9ca3af; font-size: 12px; margin-bottom: 0;">
            If you did not expect this invitation, you can safely ignore this email.
        </p>
    </div>
</body>
</html>