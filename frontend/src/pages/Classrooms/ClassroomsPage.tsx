import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Download, Plus, Trash2, Upload } from 'lucide-react';
import { DataTable, type Column } from '../../components/common/DataTable';
import { ErrorBanner } from '../../components/common/ErrorBanner';
import { Modal } from '../../components/common/Modal';
import { extractApiError } from '../../services/api';
import {
  createClassroom,
  deleteClassroom,
  exportClassroomsExcel,
  fetchClassrooms,
  importClassroomsExcel,
  updateClassroom,
} from '../../services/masterService';
import type { Classroom } from '../../types/api';

interface ClassroomFormValues {
  name: string;
  building: string;
  room_type: Classroom['room_type'];
  capacity: number;
  computer_count: string | number;
  has_ac: boolean;
  is_active: boolean;
}

export function ClassroomsPage() {
  const [rows, setRows] = useState<Classroom[]>([]);
  const [roomTypeFilter, setRoomTypeFilter] = useState<string>('');
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Classroom | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [importMsg, setImportMsg] = useState<string | null>(null);

  const { register, handleSubmit, reset, watch } = useForm<ClassroomFormValues>({
    defaultValues: {
      name: '',
      building: '',
      room_type: 'classroom',
      capacity: 60,
      computer_count: '',
      has_ac: false,
      is_active: true,
    },
  });
  const selectedRoomType = watch('room_type');

  const loadRooms = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchClassrooms({
        page,
        room_type: roomTypeFilter || undefined,
      });
      setRows(res.results);
      setTotalCount(res.count);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [page, roomTypeFilter]);

  useEffect(() => {
    void loadRooms();
  }, [loadRooms]);

  const openCreate = () => {
    setEditing(null);
    reset({
      name: '',
      building: '',
      room_type: 'classroom',
      capacity: 60,
      computer_count: '',
      has_ac: false,
      is_active: true,
    });
    setModalOpen(true);
  };

  const openEdit = (room: Classroom) => {
    setEditing(room);
    reset({
      name: room.name,
      building: room.building,
      room_type: room.room_type,
      capacity: room.capacity,
      computer_count: room.computer_count ?? '',
      has_ac: room.has_ac,
      is_active: room.is_active,
    });
    setModalOpen(true);
  };

  const onSubmit = async (values: ClassroomFormValues) => {
    setError(null);
    try {
      const payload = {
        ...values,
        capacity: Number(values.capacity),
        computer_count:
          values.room_type === 'laboratory' && values.computer_count !== ''
            ? Number(values.computer_count)
            : null,
        equipment: [],
      };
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

  const handleImportSubmit = async () => {
    if (!importFile) {
      setError('Please select an Excel (.xlsx) or CSV (.csv) file.');
      return;
    }
    setImporting(true);
    setError(null);
    setImportMsg(null);
    try {
      const res = await importClassroomsExcel(importFile);
      const errNote = res.errors.length > 0 ? ` (${res.errors.length} row warning(s))` : '';
      setImportMsg(`Imported classrooms: ${res.created} created, ${res.updated} updated${errNote}.`);
      setImportOpen(false);
      setImportFile(null);
      await loadRooms();
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setImporting(false);
    }
  };

  const downloadSampleCsv = () => {
    const csv = [
      'name,building,room_type,capacity,computer_count,has_ac,is_active',
      'MG-101,Mahatma Gandhi Block,classroom,60,,No,Yes',
      'MGSF-LAB-1,Mahatma Gandhi Block,laboratory,40,35,Yes,Yes',
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'classrooms_template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportExcel = async () => {
    setExporting(true);
    setError(null);
    try {
      const blob = await exportClassroomsExcel({
        room_type: roomTypeFilter || undefined,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = roomTypeFilter ? `classrooms_${roomTypeFilter}.xlsx` : 'classrooms_and_labs.xlsx';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setExporting(false);
    }
  };

  const columns: Column<Classroom>[] = [
    { key: 'name', header: 'Room / Lab', render: (r) => <span className="font-medium text-slate-900">{r.name}</span> },
    { key: 'building', header: 'Building', render: (r) => r.building || '—' },
    { key: 'type', header: 'Type', render: (r) => r.room_type_display },
    {
      key: 'capacity',
      header: 'Capacity',
      render: (r) =>
        r.room_type === 'laboratory' && r.computer_count != null
          ? `${r.capacity} (${r.computer_count} PCs)`
          : r.capacity,
    },
    {
      key: 'ac',
      header: 'AC Status',
      render: (r) => (
        <span
          className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
            r.has_ac ? 'bg-sky-50 text-sky-700' : 'bg-slate-100 text-slate-600'
          }`}
        >
          {r.has_ac ? 'AC' : 'Non-AC'}
        </span>
      ),
    },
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
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={roomTypeFilter}
            onChange={(e) => {
              setRoomTypeFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="">All Types</option>
            <option value="classroom">Classroom</option>
            <option value="laboratory">Laboratory</option>
            <option value="seminar_hall">Seminar Hall</option>
            <option value="auditorium">Auditorium</option>
          </select>
          <button
            type="button"
            onClick={() => void handleExportExcel()}
            disabled={exporting || totalCount === 0}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            {exporting ? 'Exporting...' : 'Export Excel'}
          </button>
          <button
            type="button"
            onClick={() => {
              setImportFile(null);
              setImportOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Upload className="h-4 w-4" />
            Import Excel
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Add Room
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadRooms} />}
      {importMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {importMsg}
        </div>
      )}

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
            {selectedRoomType === 'laboratory' && (
              <div>
                <label className="block text-xs font-medium text-slate-700">No. of Computers</label>
                <input
                  type="number"
                  min={0}
                  {...register('computer_count', { min: 0 })}
                  placeholder="e.g. 30"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            )}
            <div className="flex flex-col gap-2 pt-5">
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" {...register('has_ac')} className="rounded border-slate-300" />
                AC Available (Air Conditioned)
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" {...register('is_active')} className="rounded border-slate-300" />
                Active for scheduling
              </label>
            </div>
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

      <Modal
        open={importOpen}
        title="Import Classrooms & Labs from Excel / CSV"
        onClose={() => setImportOpen(false)}
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-600">
            Upload an <strong>.xlsx</strong> or <strong>.csv</strong> file with columns:{' '}
            <code className="rounded bg-slate-100 px-1 py-0.5">name</code>,{' '}
            <code className="rounded bg-slate-100 px-1 py-0.5">building</code>,{' '}
            <code className="rounded bg-slate-100 px-1 py-0.5">room_type</code> (classroom / laboratory),{' '}
            <code className="rounded bg-slate-100 px-1 py-0.5">capacity</code>,{' '}
            <code className="rounded bg-slate-100 px-1 py-0.5">computer_count</code>,{' '}
            <code className="rounded bg-slate-100 px-1 py-0.5">has_ac</code> (Yes/No),{' '}
            <code className="rounded bg-slate-100 px-1 py-0.5">is_active</code> (Yes/No).
          </p>
          <button
            type="button"
            onClick={downloadSampleCsv}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:underline"
          >
            <Download className="h-3.5 w-3.5" />
            Download Sample Template (.csv)
          </button>
          <input
            type="file"
            accept=".xlsx,.xlsm,.csv"
            onChange={(e) => setImportFile(e.target.files?.[0] || null)}
            className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-700"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setImportOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!importFile || importing}
              onClick={() => void handleImportSubmit()}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {importing ? 'Importing...' : 'Upload & Import'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

