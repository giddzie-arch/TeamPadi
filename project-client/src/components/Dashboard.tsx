import React, { useEffect, useState } from 'react';
import api from '../api/client';
import type { Project, User, Organization, OverdueReminder } from '../types/index';
import { TeamModal } from './TeamModal';
import { Sidebar, type ViewKey } from './Sidebar';
import { CreateProjectModal } from './CreateProjectModal';
import { ChatDropdown } from './ChatDropdown';
import { ReminderAlerts } from './ReminderAlerts';
import { MePaddi } from './MePaddi';
import { CallCenter } from './CallCenter';
import { ScheduleMeeting } from './ScheduleMeeting';
import { UserSettings } from './UserSettings';
import { ProjectsView, type ProjectFilter } from './ProjectsView';
import { ProjectDetail } from './ProjectDetail';
import { MyTasks } from './MyTasks';
import { Methodologies } from './Methodologies';
import { Milestones, type MilestoneMember } from './Milestones';
import { SummaryCards, StatusDonut, PriorityBars } from './ActivityCharts';
import { ActivityLogView } from './ActivityLogView';
import { CommandPalette, type CommandItem } from './CommandPalette';
import { levelFromXp, xpFromStats, levelTitle } from '../lib/gamification';
import {
  ArrowLeft,
  Calendar,
  FolderKanban,
  FolderPlus,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Route,
  Search,
  Settings,
  Trophy,
  Users,
} from 'lucide-react';

interface DashboardProps {
  onLogout: () => void;
}

const VIEW_TITLES: Record<ViewKey, string> = {
  overview: 'Dashboard Overview',
  projects: 'Projects',
  create: 'Create Project',
  team: 'Team Management',
  schedule: 'Schedule Meeting',
  settings: 'User Settings',
  methodologies: 'Methodologies',
  milestones: 'Milestones & XP',
  activity: 'Activity Log',
};

/** Position in the app history — a screen view, or an opened project detail */
type HistoryEntry = ViewKey | { type: 'project'; projectId: number };

const COLLAPSE_KEY = 'sidebar_collapsed';

export const Dashboard: React.FC<DashboardProps> = ({ onLogout }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [currentOrg, setCurrentOrg] = useState<Organization | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [reminders, setReminders] = useState<OverdueReminder[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const [isTeamModalOpen, setIsTeamModalOpen] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [activeView, setActiveView] = useState<ViewKey>('overview');
  const [projectFilter, setProjectFilter] = useState<ProjectFilter>('all');
  const [openProject, setOpenProject] = useState<Project | null>(null);
  const [teamMembers, setTeamMembers] = useState<MilestoneMember[]>([]);
  const [collapsed, setCollapsed] = useState<boolean>(() => localStorage.getItem(COLLAPSE_KEY) === '1');
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  const loadDashboardData = async () => {
    try {
      setLoading(true);
      const [profileRes, projectsRes, membersRes, remindersRes] = await Promise.all([
        api.get<User>('/user/profile'),
        api.get('/projects'),
        api.get<MilestoneMember[]>('/organization/members').catch(() => ({ data: [] as MilestoneMember[] })),
        api.get<OverdueReminder[]>('/reminders/overdue').catch(() => ({ data: [] as OverdueReminder[] })),
      ]);

      setCurrentUser(profileRes.data);
      if (profileRes.data.organizations && profileRes.data.organizations.length > 0) {
        setCurrentOrg(profileRes.data.organizations[0]);
      }

      const projectsData = projectsRes.data.data ? projectsRes.data.data : projectsRes.data;
      setProjects(projectsData);
      setTeamMembers(membersRes.data);
      setReminders(remindersRes.data);

      // Keep an open project in sync with fresh data
      setOpenProject((prevOpen) => {
        if (!prevOpen) return prevOpen;
        return projectsData.find((p: Project) => p.id === prevOpen.id) ?? prevOpen;
      });
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to load workspace data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen((open) => !open);
      }
      if (event.key === 'Escape') {
        setCommandOpen(false);
        setMobileMenuOpen(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth >= 1024) setMobileMenuOpen(false);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const handleProjectCreated = (newProject: Project) => {
    setProjects([newProject, ...projects]);
  };

  const handleDeleteProject = async (id: number) => {
    try {
      await api.delete(`/projects/${id}`);
      setProjects(projects.filter((p) => p.id !== id));
      if (openProject?.id === id) {
        setOpenProject(null);
        setActiveView('projects');
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to delete project.');
    }
  };

  const handleLogout = async () => {
    try {
      await api.post('/logout');
    } catch {
      // Proceed even if backend token is already invalid
    } finally {
      localStorage.removeItem('auth_token');
      onLogout();
    }
  };

  const handleToggleCollapse = () => {
    setCollapsed((prev) => {
      localStorage.setItem(COLLAPSE_KEY, prev ? '0' : '1');
      return !prev;
    });
  };

  const userRole = currentOrg?.pivot?.role || 'member';
  const isLeadOrOwner = userRole === 'owner' || userRole === 'admin';
  const isOwner = userRole === 'owner';

  const recordHistory = () => {
    setHistory((h) => [
      ...h,
      openProject ? { type: 'project' as const, projectId: openProject.id } : activeView,
    ]);
  };

  // Every screen keeps a way back — pop the last position off the history stack
  const goBack = () => {
    const prev = history[history.length - 1];
    if (!prev) return;
    setHistory(history.slice(0, -1));
    if (typeof prev === 'object' && 'projectId' in prev) {
      const p = projects.find((x) => x.id === prev.projectId);
      if (p) {
        setOpenProject(p);
        setActiveView('projects');
      } else {
        setOpenProject(null);
        setActiveView('projects');
      }
    } else {
      setOpenProject(null);
      setActiveView(prev);
    }
  };

  const canGoBack = history.length > 0;

  const handleNavigate = (view: ViewKey) => {
    setMobileMenuOpen(false);
    switch (view) {
      case 'create':
        if (isLeadOrOwner) setIsCreateModalOpen(true);
        break;
      case 'team':
        if (isLeadOrOwner) setIsTeamModalOpen(true);
        break;
      case 'activity':
        if (isOwner) {
          if (view !== activeView) recordHistory();
          setOpenProject(null);
          setActiveView('activity');
        }
        break;
      default:
        if (view !== activeView) {
          recordHistory();
        }
        if (view !== 'projects') setOpenProject(null);
        setActiveView(view);
    }
  };

  const handleCardClick = (filter: ProjectFilter) => {
    if (activeView !== 'projects') recordHistory();
    setProjectFilter(filter);
    setOpenProject(null);
    setActiveView('projects');
  };

  const handleOpenProject = (p: Project) => {
    setMobileMenuOpen(false);
    if (openProject?.id !== p.id) {
      recordHistory();
    }
    setOpenProject(p);
    setActiveView('projects');
  };

  const commandItems: CommandItem[] = [
    {
      id: 'nav-overview',
      label: 'Dashboard Overview',
      description: 'Go to your workspace overview',
      keywords: 'home dashboard overview',
      icon: LayoutDashboard,
      action: () => handleNavigate('overview'),
    },
    {
      id: 'nav-projects',
      label: 'Projects',
      description: 'Browse every project',
      keywords: 'projects list',
      icon: FolderKanban,
      action: () => handleNavigate('projects'),
    },
  ];

  if (isLeadOrOwner) {
    commandItems.push(
      {
        id: 'nav-create',
        label: 'Create Project',
        description: 'Start a new project',
        keywords: 'new project create',
        icon: FolderPlus,
        action: () => setIsCreateModalOpen(true),
      },
      {
        id: 'nav-team',
        label: 'Team Management',
        description: 'Invite members and manage roles',
        keywords: 'team members invite roles',
        icon: Users,
        action: () => handleNavigate('team'),
      },
    );
  }

  commandItems.push(
    {
      id: 'nav-schedule',
      label: 'Schedule Meeting',
      description: 'Plan a meeting with your team',
      keywords: 'calendar meeting schedule',
      icon: Calendar,
      action: () => handleNavigate('schedule'),
    },
    {
      id: 'nav-methodologies',
      label: 'Methodologies',
      description: 'Review delivery methodologies',
      keywords: 'kanban scrum waterfall simple',
      icon: Route,
      action: () => handleNavigate('methodologies'),
    },
    {
      id: 'nav-milestones',
      label: 'Milestones & XP',
      description: 'Track achievements and progress',
      keywords: 'milestones xp gamification',
      icon: Trophy,
      action: () => handleNavigate('milestones'),
    },
    {
      id: 'nav-settings',
      label: 'User Settings',
      description: 'Update your profile and preferences',
      keywords: 'settings profile account',
      icon: Settings,
      action: () => handleNavigate('settings'),
    },
  );

  if (isOwner) {
    commandItems.push({
      id: 'nav-activity',
      label: 'Activity Log',
      description: 'Review every change in your organization',
      keywords: 'audit activity history log owner',
      icon: History,
      action: () => handleNavigate('activity'),
    });
  }

  projects.forEach((project) => {
    commandItems.push({
      id: `project-${project.id}`,
      label: project.name,
      description: `Open project · ${project.status.replace('_', ' ')}`,
      keywords: `project ${project.methodology ?? ''}`,
      icon: FolderKanban,
      action: () => handleOpenProject(project),
    });
  });

  commandItems.push({
    id: 'logout',
    label: 'Log Out',
    description: 'Sign out of this workspace',
    keywords: 'logout sign out exit',
    icon: LogOut,
    action: handleLogout,
  });

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Side Menu */}
      <Sidebar
        activeView={openProject ? 'projects' : activeView}
        collapsed={collapsed}
        onToggleCollapse={handleToggleCollapse}
        onNavigate={handleNavigate}
        onLogout={handleLogout}
        orgInitial={currentOrg ? currentOrg.name.charAt(0).toUpperCase() : 'P'}
        orgName={currentOrg ? currentOrg.name : 'Project Management'}
        userName={currentUser?.name ?? ''}
        userRole={userRole}
        canCreate={isLeadOrOwner}
        canManageTeam={isLeadOrOwner}
        canViewActivity={isOwner}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Main Column */}
      <div
        className={`min-h-screen flex flex-col transition-all duration-200 ${
          collapsed ? 'lg:ml-[68px]' : 'lg:ml-64'
        }`}
      >
        {/* Top Workspace Header */}
        <header className="bg-white border-b border-gray-200 sticky top-0 z-30">
          <div className="px-4 sm:px-6 py-3 flex justify-between items-center gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <button
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden h-9 w-9 flex items-center justify-center rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-100 shrink-0"
                aria-label="Open menu"
              >
                <Menu size={18} />
              </button>
              <div className="min-w-0">
              <h1 className="text-base font-semibold text-gray-900 leading-tight flex items-center gap-2 truncate">
                {canGoBack && (
                  <button
                    onClick={goBack}
                    className="h-7 w-7 -mt-0.5 flex items-center justify-center rounded-lg border border-gray-200 text-gray-500 hover:text-gray-900 hover:border-gray-400 transition-colors"
                    title="Back to previous screen"
                  >
                    <ArrowLeft size={14} />
                  </button>
                )}
                {openProject ? openProject.name : VIEW_TITLES[activeView]}
              </h1>
              <p className="text-xs text-gray-500 capitalize hidden sm:block truncate">
                {openProject ? (
                  <>Project methodology: <span className="font-medium text-gray-700">{openProject.methodology || 'kanban'}</span></>
                ) : (
                  <>Default methodology: <span className="font-medium text-gray-700 capitalize">{currentOrg?.default_methodology || 'kanban'}</span></>
                )}
              </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
              <button
                onClick={() => setCommandOpen(true)}
                className="hidden sm:flex h-9 items-center gap-2 px-3 rounded-lg border border-gray-300 text-gray-500 hover:bg-gray-100 transition-colors"
                title="Search menus and projects (Ctrl/Cmd + K)"
              >
                <Search size={15} />
                <span className="text-[11px] font-medium">Search</span>
                <kbd className="text-[10px] border border-gray-200 rounded px-1">⌘K</kbd>
              </button>
              <button
                onClick={() => setCommandOpen(true)}
                className="sm:hidden h-9 w-9 flex items-center justify-center rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-100"
                aria-label="Open command palette"
              >
                <Search size={17} />
              </button>
              <ChatDropdown
                projects={projects}
                currentUserId={currentUser?.id}
                members={teamMembers}
              />

              {isLeadOrOwner && (
                <button
                  onClick={() => setIsCreateModalOpen(true)}
                  className="h-9 px-2 sm:px-3 flex items-center gap-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition-colors shadow-sm"
                  title="Create a new project"
                >
                  <Plus size={16} strokeWidth={2.5} />
                  <span className="hidden sm:inline">New</span>
                </button>
              )}

              <span
                className={`hidden sm:inline-flex text-xs px-2.5 py-1 rounded-full font-medium tracking-wide uppercase ${
                  userRole === 'owner'
                    ? 'bg-purple-100 text-purple-800 border border-purple-200'
                    : userRole === 'admin'
                    ? 'bg-blue-100 text-blue-800 border border-blue-200'
                    : 'bg-gray-100 text-gray-700'
                }`}
              >
                {userRole}
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 py-4 sm:py-6">
          {error && (
            <div className="mb-6 bg-red-50 text-red-700 p-3 rounded-md text-sm border border-red-200">
              {error}
            </div>
          )}

          {/* Project detail (opened from any project list) */}
          {openProject && (
            <ProjectDetail
              project={openProject}
              onBack={() => {
                setOpenProject(null);
                setActiveView('projects');
              }}
              onProjectUpdated={loadDashboardData}
              canManage={isLeadOrOwner}
              userRole={userRole}
              currentUserId={currentUser?.id}
            />
          )}

          {/* Projects listing (reached via summary cards or side menu) */}
          {!openProject && activeView === 'projects' && (
            <ProjectsView
              projects={projects}
              loading={loading}
              filter={projectFilter}
              onFilterChange={setProjectFilter}
              onOpenProject={handleOpenProject}
              onDeleteProject={handleDeleteProject}
              canManage={isLeadOrOwner}
              userId={currentUser?.id}
            />
          )}

          {/* Overdue reminders stay on the task owner's dashboard until cleared */}
          {!openProject && activeView === 'overview' && reminders.length > 0 && (
            <div className="mb-6">
              <ReminderAlerts
                reminders={reminders}
                onOpenProject={(projectId) => {
                  const target = projects.find((p) => p.id === projectId);
                  if (target) handleOpenProject(target);
                }}
                onChanged={loadDashboardData}
              />
            </div>
          )}

          {!openProject && activeView === 'overview' && !isLeadOrOwner && (
            <div className="space-y-6">
              {/* Members: their tasks & completions at a spot */}
              <MyTasks
                projects={projects}
                userId={currentUser?.id}
                loading={loading}
                onOpenProject={handleOpenProject}
                emptyLabel="Nothing on your plate right now — when work is assigned to you, it shows up here."
              />

              {/* Members: only projects they are currently on, with an overview link on each card */}
              <section>
                <div className="flex justify-between items-center mb-4">
                  <h2 className="text-base font-semibold text-gray-900">My Projects</h2>
                </div>
                <ProjectsView
                  projects={projects}
                  loading={loading}
                  filter="all"
                  showFilters={false}
                  onFilterChange={setProjectFilter}
                  onOpenProject={handleOpenProject}
                  onDeleteProject={handleDeleteProject}
                  canManage={isLeadOrOwner}
                  userId={currentUser?.id}
                />
              </section>
            </div>
          )}

          {!openProject && activeView === 'overview' && isLeadOrOwner && (
            <div className="space-y-6">
              {/* Organization-wide summary cards — clickable, route to the Projects screen */}
              <SummaryCards projects={projects} onCardClick={handleCardClick} />

              {/* Analytics */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <StatusDonut projects={projects} />
                <PriorityBars projects={projects} />
              </div>

              {/* Owner's personal progress fills the left column; milestone highlight on the right */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
                <div className="min-w-0 flex flex-col">
                  <MyTasks
                    projects={projects}
                    userId={currentUser?.id}
                    fill
                    title="Personal Progress"
                    emptyLabel="You have no personal tasks assigned across projects."
                  />
                </div>
                <div className="space-y-4">
                  <MilestoneNudge projects={projects} onOpen={() => handleNavigate('milestones')} />
                </div>
              </div>
            </div>
          )}

          {!openProject && activeView === 'schedule' && (
            <ScheduleMeeting currentUser={currentUser} />
          )}
          {!openProject && activeView === 'activity' && isOwner && (
            <ActivityLogView />
          )}
          {!openProject && activeView === 'settings' && (
            <UserSettings currentUser={currentUser} currentOrg={currentOrg} />
          )}
          {!openProject && activeView === 'methodologies' && (
            <Methodologies currentOrg={currentOrg} />
          )}
          {!openProject && activeView === 'milestones' && (
            <Milestones
              projects={projects}
              currentUserId={currentUser?.id ?? null}
              teamMembers={isLeadOrOwner ? teamMembers : []}
            />
          )}
        </main>
      </div>

      {/* Team Management Modal */}
      <TeamModal
        isOpen={isTeamModalOpen && isLeadOrOwner}
        onClose={() => setIsTeamModalOpen(false)}
        userRole={userRole}
        currentOrgName={currentOrg?.name}
        onOrganizationUpdated={(name) =>
          setCurrentOrg((prev) => (prev ? { ...prev, name } : prev))
        }
      />

              {/* Create Project Modal (via sidebar / header + button) */}
              <CreateProjectModal
                isOpen={isCreateModalOpen}
                onClose={() => setIsCreateModalOpen(false)}
                onCreated={handleProjectCreated}
                defaultMethodology={currentOrg?.default_methodology ?? 'kanban'}
              />

      {/* MePaddi — project information & completion coach */}
      <MePaddi projects={projects} />

      {/* WebRTC audio / video calls (group + direct) */}
      <CallCenter currentUserId={currentUser?.id} />

      {/* Command palette */}
      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        items={commandItems}
      />
    </div>
  );
};

/* Lightweight gamification hook shown on the overview to drive engagement */
const MilestoneNudge: React.FC<{ projects: Project[]; onOpen: () => void }> = ({ projects, onOpen }) => {
  const xp = xpFromStats(projects);
  const lvl = levelFromXp(xp);

  return (
    <button
      onClick={onOpen}
      className="w-full bg-slate-900 rounded-xl p-4 flex items-center justify-between hover:bg-slate-800 transition-colors text-left"
    >
      <div className="flex items-center gap-4">
        <div className="h-10 w-10 rounded-lg bg-blue-600 flex items-center justify-center">
          <Trophy size={20} className="text-white" />
        </div>
        <div>
          <p className="text-sm font-semibold text-white">
            Level {lvl.level} · {levelTitle(lvl.level)}
          </p>
          <div className="w-48 h-1.5 bg-slate-700 rounded-full overflow-hidden mt-1">
            <div className="h-full bg-blue-500 rounded-full" style={{ width: `${lvl.pct}%` }} />
          </div>
        </div>
      </div>
      <div className="text-right">
        <p className="text-sm font-bold text-white">{xp.toLocaleString()} XP</p>
        <p className="text-[11px] text-slate-400">
          {lvl.toNext} XP to Level {lvl.level + 1} →
        </p>
      </div>
    </button>
  );
};

export default Dashboard;
