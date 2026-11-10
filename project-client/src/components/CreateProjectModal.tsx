import React, { useState, useEffect } from 'react';
import api from '../api/client';
import type { Methodology, Project } from '../types';
import { MethodologyPicker } from './MethodologyPicker';

interface CreateProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (project: Project) => void;
  /** Organization default picked by the owner at registration */
  defaultMethodology?: Methodology | null;
}

export const CreateProjectModal: React.FC<CreateProjectModalProps> = ({
  isOpen,
  onClose,
  onCreated,
  defaultMethodology = 'kanban',
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<'draft' | 'in_progress' | 'completed'>('in_progress');
  const [methodology, setMethodology] = useState<Methodology | null>(
    (defaultMethodology as Methodology) ?? 'kanban',
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Follow the org default whenever the modal is (re)opened
  useEffect(() => {
    if (isOpen) setMethodology((defaultMethodology as Methodology) ?? 'kanban');
  }, [isOpen, defaultMethodology]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/projects', {
        name,
        description,
        status,
        methodology,
      });
      const newProject = data.data ? data.data : data;
      onCreated(newProject);
      setName('');
      setDescription('');
      setStatus('in_progress');
      setMethodology(defaultMethodology ?? 'kanban');
      onClose();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to create project.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3 border-b border-gray-200 flex justify-between items-center shrink-0">
          <h2 className="text-base font-bold text-gray-900">Create New Project</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-lg font-semibold px-2">
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {error && (
            <div className="bg-red-50 text-red-700 p-2.5 rounded border border-red-200 text-xs">{error}</div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Project Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-1 focus:ring-blue-500 focus:outline-none"
                placeholder="e.g. Portfolio Redesign"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Initial Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as any)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-1 focus:ring-blue-500 focus:outline-none bg-white"
              >
                <option value="draft">Draft</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1.5">
              Methodology <span className="text-gray-400">(defaults to your organization's pick at registration)</span>
            </label>
            <MethodologyPicker value={methodology} onChange={setMethodology} compact />
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Description</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-1 focus:ring-blue-500 focus:outline-none"
              placeholder="Outline key objectives and scope..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-gray-300 rounded-md text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 bg-blue-600 text-white rounded-md text-xs font-semibold hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? 'Creating...' : 'Launch Project'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreateProjectModal;
