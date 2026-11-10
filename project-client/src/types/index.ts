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

export interface AuthResponse {
  user: User;
  token: string;
}

export const API_VERSION = 'v1';