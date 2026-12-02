export interface User {
  id: number;
  name: string;
  email: string;
  created_at: string;
  organizations?: Organization[];
  updated_at: string;
}

export type Methodology = 'kanban' | 'scrum' | 'waterfall' | 'simple';

export interface Sprint {
  id: number;
  project_id: number;
  name: string;
  starts_at: string | null;
  ends_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Project {
  id: number;
  user_id: number;
  name: string;
  description: string | null;
  status: 'draft' | 'in_progress' | 'completed';
  methodology: Methodology | null;
  tasks?: Task[];
  sprints?: Sprint[];
  user?: {
    id: number;
    name: string;
    email: string;
  };
  created_at: string;
  updated_at: string;
}

export interface Organization {
  id: number;
  name: string;
  industry: string | null;
  team_size: string | null;
  default_methodology: 'kanban' | 'scrum' | 'waterfall' | 'simple';
  pivot?: {
    role: 'owner' | 'admin' | 'member';
  };
}

export interface Task {
  id: number;
  project_id: number;
  assigned_to: number | null;
  assignee?: {
    id: number;
    name: string;
    email: string;
  } | null;
  title: string;
  status: 'todo' | 'in_progress' | 'done';
  priority: 'low' | 'medium' | 'high';
  story_points: number | null;
  depends_on: number | null;
  prerequisite?: Task | null;
  sprint_id: number | null;
  completed_by?: {
    /** the user who marked this task done — present on completed tasks */
    id: number;
    name: string;
    email: string;
  } | null;
  due_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProjectMessage {
  id: number;
  project_id: number;
  user_id: number;
  body: string;
  mentioned_user_ids?: number[] | null;
  mentioned_users?: {
    id: number;
    name: string;
    email: string;
  }[];
  user?: {
    id: number;
    name: string;
    email: string;
  };
  created_at: string;
  updated_at: string;
}

export type CallType = 'audio' | 'video';
export type CallScope = 'group' | 'direct';
export type CallStatus = 'ringing' | 'active' | 'ended';
export type CallParticipantStatus = 'invited' | 'joined' | 'left' | 'declined';

export interface CallParticipant {
  id: number;
  call_session_id: number;
  user_id: number;
  status: CallParticipantStatus;
  joined_at: string | null;
  left_at: string | null;
  user?: {
    id: number;
    name: string;
    email: string;
  };
}

export interface CallSession {
  id: number;
  project_id: number;
  initiated_by: number;
  type: CallType;
  scope: CallScope;
  target_user_id: number | null;
  status: CallStatus;
  started_at: string | null;
  ended_at: string | null;
  project?: {
    id: number;
    name: string;
  };
  initiator?: {
    id: number;
    name: string;
    email: string;
  };
  target?: {
    id: number;
    name: string;
    email: string;
  } | null;
  participants: CallParticipant[];
  created_at: string;
  updated_at: string;
}

export interface AssistantMessage {
  id: number;
  project_id: number;
  user_id: number;
  role: 'user' | 'assistant';
  body: string;
  created_at: string;
  updated_at: string;
}

export interface OverdueReminder {
  id: number;
  project_id: number;
  title: string;
  status: Task['status'];
  priority: Task['priority'];
  due_date: string;
  assigned_to: number | null;
  assignee?: {
    id: number;
    name: string;
    email: string;
  } | null;
  days_overdue: number;
  is_sprint: boolean;
  methodology: Methodology;
  project: {
    id: number;
    name: string;
    methodology: Methodology | null;
  };
}

export interface AuthResponse {
  user: User;
  token: string;
}

export interface ActivityLog {
  id: number;
  organization_id: number | null;
  user_id: number | null;
  action: string;
  description: string;
  subject_type: string | null;
  subject_id: number | null;
  method: string;
  path: string;
  ip_address: string | null;
  meta: Record<string, unknown> | null;
  user?: {
    id: number;
    name: string;
    email: string;
  } | null;
  created_at: string;
  updated_at: string;
}

export const API_VERSION = 'v1';