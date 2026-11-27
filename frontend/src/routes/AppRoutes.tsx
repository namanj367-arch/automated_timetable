import { Route, Routes } from 'react-router-dom';
import { MainLayout } from '../layouts/MainLayout';
import { ClassroomsPage } from '../pages/Classrooms/ClassroomsPage';
import { ConfigurationPage } from '../pages/Configuration/ConfigurationPage';
import { DashboardPage } from '../pages/Dashboard/DashboardPage';
import { FacultyPage } from '../pages/Faculty/FacultyPage';
import { GenerationPage } from '../pages/Generation/GenerationPage';
import { MasterDataPage } from '../pages/MasterData/MasterDataPage';
import { SectionsPage } from '../pages/Sections/SectionsPage';
import { SettingsPage } from '../pages/Settings/SettingsPage';
import { SubjectsPage } from '../pages/Subjects/SubjectsPage';
import { SynchronizationPage } from '../pages/Synchronization/SynchronizationPage';
import { TimeSlotsPage } from '../pages/TimeSlots/TimeSlotsPage';
import { TimetableViewerPage } from '../pages/Timetable/TimetableViewerPage';

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<MainLayout />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/master-data" element={<MasterDataPage />} />
        <Route path="/faculty" element={<FacultyPage />} />
        <Route path="/sections" element={<SectionsPage />} />
        <Route path="/subjects" element={<SubjectsPage />} />
        <Route path="/classrooms" element={<ClassroomsPage />} />
        <Route path="/configuration" element={<ConfigurationPage />} />
        <Route path="/time-slots" element={<TimeSlotsPage />} />
        <Route path="/generate" element={<GenerationPage />} />
        <Route path="/timetables" element={<TimetableViewerPage />} />
        <Route path="/synchronization" element={<SynchronizationPage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>
    </Routes>
  );
}
