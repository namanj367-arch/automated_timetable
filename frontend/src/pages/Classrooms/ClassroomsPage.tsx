import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Plus, Trash2 } from 'lucide-react';
import { DataTable, type Column } from '../../components/common/DataTable';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { Modal } from '../../components/common/Modal';
import { extractApiError } from '../../services/api';
import {
  createClassroom,
  deleteClassroom,
  fetchClassrooms,
  updateClassroom,
} from '../../services/masterService';
import type { Classroom } from '../../types/api';

interface ClassroomFormValues {
  name: string;
  building: string;
  room_type: Classroom['room_type'];
  capacity: number;
  is_active: boolean;
}

export function ClassroomsPage() {
  const [rows, setRows] = useState<Classroom[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Classroom | null>(null);

  const { register, handleSubmit, reset } = useForm<ClassroomFormValues>({
    defaultValues: {
      name: '',
      building: '',
      room_type: 'classroom',
      capacity: 60,
      is_active: true,
    },
  });

  const loadRooms = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchClassrooms({ page });
      setRows(res.results);
      setTotalCount(res.count);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    void loadRooms();
  }, [loadRooms]);

  const openCreate = () => {
    setEditing(null);
    reset({ name: '', building: '', room_type: 'classroom', capacity: 60, is_active: true });
    setModalOpen(true);
  };

  const openEdit = (room: Classroom) => {
    setEditing(room);
    reset({
      name: room.name,
      building: room.building,
      room_type: room.room_type,
      capacity: room.capacity,
      is_active: room.is_active,
    });
    setModalOpen(true);
  };

  const onSubmit = async (values: ClassroomFormValues) => {
    setError(null);
    try {
      const payload = { ...values, capacity: Number(values.capacity), equipment: [] };
      if (editing) {
        await updateClassroom(editing.id, payload);
      } else {
        await createClassroom(payload);
      }
      setModalOpen(false);
      await loadRooms();
    } catch (err) {
      setError(extractApiError(err).message);
    }
  };

  const handleDelete = async (room: Classroom) => {
    if (!window.confirm(`Delete room "${room.name}"?`)) return;
    try {
      await deleteClassroom(room.id);
      await loadRooms();
    } catch (err) {
      setError(extractApiError(err).message);
    }
  };

  const columns: Column<Classroom>[] = [
    { key: 'name', header: 'Room / Lab', render: (r) => <span className="font-medium text-slate-900">{r.name}</span> },
    { key: 'building', header: 'Building', render: (r) => r.building || '—' },
    { key: 'type', header: 'Type', render: (r) => r.room_type_display },
    { key: 'capacity', header: 'Capacity', render: (r) => r.capacity },
    { key: 'active', header: 'Status', render: (r) => (r.is_active ? 'Active' : 'Inactive') },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => (
        <div className="flex items-center gap-3 text-xs">
          <button type="button" onClick={() => openEdit(r)} className="font-medium text-indigo-600 hover:underline">
            Edit
          </button>
          <button type="button" onClick={() => void handleDelete(r)} className="text-red-600 hover:text-red-800">
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Classrooms & Laboratories</h2>
          <p className="text-sm text-slate-500">
            Manage internal classrooms and laboratories used by the timetable scheduler.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Add Room
        </button>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadRooms} />}

      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        loading={loading}
        emptyTitle="No classrooms configured yet"
        emptyDescription="Add classrooms and laboratories so the scheduling engine can assign rooms."
        page={page}
        totalCount={totalCount}
        onPageChange={setPage}
      />

      <Modal
        open={modalOpen}
        title={editing ? `Edit ${editing.name}` : 'Add Classroom / Laboratory'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700">Room Name / Code</label>
            <input
              {...register('name', { required: true })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Building</label>
              <input
                {...register('building')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Room Type</label>
              <select
                {...register('room_type')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="classroom">Classroom</option>
                <option value="laboratory">Laboratory</option>
                <option value="seminar_hall">Seminar Hall</option>
                <option value="auditorium">Auditorium</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Capacity</label>
              <input
                type="number"
                min={1}
                {...register('capacity', { required: true, min: 1 })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <label className="flex items-center gap-2 pt-6 text-sm text-slate-700">
              <input type="checkbox" {...register('is_active')} className="rounded border-slate-300" />
              Active for scheduling
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Save
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

